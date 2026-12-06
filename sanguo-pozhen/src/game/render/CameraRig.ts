// Smooth third-person CameraRig consuming game.cam + boom clearance + crowd pull-out + aim/Musou shots.
// Softened micro-kicks keep armor contours and enemy telegraphs readable (Section 3.1).
import * as THREE from 'three';
import { CAM } from '../sim/camera/camSim.js';
import { clearance } from '../sim/camera/occlusion.js';
import { ground } from '../sim/world/map.js';
import { ST, wrap } from '../sim/crowd/crowd.js';
import { CameraShaker } from '../effects/GameFeel';
import type { SimGameState } from '../types/simContracts';

function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

function spring(s: { x: number; v: number }, to: number, w: number, dt: number): void {
  const d = s.x - to;
  const t = (s.v + w * d) * dt;
  const e = Math.exp(-w * dt);
  s.x = to + (d + t) * e;
  s.v = (s.v - w * t) * e;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;

  private fx = { x: 0, v: 0 };
  private fy = { x: 0, v: 0 };
  private fz = { x: 0, v: 0 };
  private yaw = 0;
  private tiltS = 0;
  private snap = true;
  private exitBlend = 0;
  private readonly exitBlendDur = 0.42;
  private lastShotId: number | null = null;
  private aimK = 0;
  private readonly aimLast = { dist: CAM.dist, pitch: CAM.pitch, fov: CAM.fov, height: CAM.height, side: 0 };
  private clear = 1;
  private pull = 0;
  private pullPitch = 0;
  private tier = 0;
  private tierT = 0;
  private shaker = new CameraShaker();

  private readonly aimPos = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private readonly exitCamPos = new THREE.Vector3();
  private readonly exitAimPos = new THREE.Vector3();
  private exitFov = CAM.fov;
  private readonly finalCamPos = new THREE.Vector3();
  private readonly finalAimPos = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private baseFov = CAM.fov;

  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(CAM.fov, aspect, 0.15, 900);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Vertical FOV comfort compensation on portrait mobile screens so flanking troops stay visible
    this.baseFov = aspect < 1.0 ? Math.min(68, CAM.fov / Math.pow(Math.max(0.45, aspect), 0.28)) : CAM.fov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  reset(x: number, y: number, z: number, yaw: number): void {
    this.fx.x = x;
    this.fx.v = 0;
    this.fy.x = y + CAM.height;
    this.fy.v = 0;
    this.fz.x = z;
    this.fz.v = 0;
    this.yaw = yaw;
    this.tiltS = 0;
    this.snap = true;
    this.exitBlend = 0;
    this.lastShotId = null;
    this.aimK = 0;
    this.aimLast.dist = CAM.dist;
    this.aimLast.pitch = CAM.pitch;
    this.aimLast.fov = this.baseFov;
    this.aimLast.height = CAM.height;
    this.aimLast.side = 0;
    this.clear = 1;
    this.shaker.reset();
  }

  triggerKick(intensity: number): void {
    this.shaker.trigger(Math.min(1.0, intensity * 0.45));
  }

  update(game: SimGameState, dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const h = game.hero;
    const gy = ground(h.x, h.z);
    const heroY = gy + h.y;

    const musouShot = game.musou?.shot?.() ?? null;
    const aimShot = !musouShot ? (game.musou?.aimShot?.() ?? null) : null;

    // Detect Musou shot hard-cuts and smooth Musou -> gameplay exit transition (fixes BOTH common 7-hero pop
    // AND Huang Zhong's 90° flank Shot #5 sideways snap-then-swing-back!)
    let shotCut = false;
    if (musouShot) {
      const sid = musouShot.id ?? 0;
      if (this.lastShotId !== sid) {
        shotCut = true;
        this.lastShotId = sid;
      }
      this.exitBlend = 0;
    } else if (this.lastShotId !== null) {
      // Capture exact exiting world pose of the final Musou frame, then snap logical rig straight onto
      // gameplay follow pose and smoothly interpolate in ONE direct arc (zero sideways jump + swing-back!).
      this.exitCamPos.copy(this.camPos);
      this.exitAimPos.copy(this.aimPos);
      this.exitFov = this.camera.fov;
      this.exitBlend = this.exitBlendDur;
      this.lastShotId = null;
      this.snap = true;
    }

    // Crowd density pull-out tiers
    let nearCrowd = 0;
    const c = game.crowd;
    const r2 = CAM.crowdR * CAM.crowdR;
    for (let i = 0; i < c.N; i++) {
      const s = c.st[i];
      if (s === ST.OFF || s === ST.DEAD) continue;
      const dx = c.x[i] - h.x;
      const dz = c.z[i] - h.z;
      if (dx * dx + dz * dz <= r2) nearCrowd++;
    }
    const wantTier = nearCrowd >= CAM.tiers[2][0] ? 2 : nearCrowd >= CAM.tiers[1][0] ? 1 : 0;
    if (wantTier > this.tier) {
      this.tier = wantTier;
      this.tierT = 0;
    } else if (wantTier < this.tier) {
      this.tierT += clampedDt;
      if (this.tierT >= CAM.tierHold) {
        this.tier = wantTier;
        this.tierT = 0;
      }
    } else {
      this.tierT = 0;
    }

    const tierDef = CAM.tiers[this.tier];
    this.pull += (tierDef[2] - this.pull) * ease(CAM.tierRate, clampedDt);
    this.pullPitch += (tierDef[3] - this.pullPitch) * ease(CAM.tierRate, clampedDt);

    // Cache last aimShot so releasing bow aim eases out smoothly instead of popping on frame 1
    if (aimShot) {
      this.aimLast.dist = aimShot.dist;
      this.aimLast.pitch = aimShot.pitch;
      this.aimLast.fov = aimShot.fov;
      this.aimLast.height = aimShot.height;
      this.aimLast.side = aimShot.side;
    }
    const targetAimK = aimShot ? 1 : 0;
    this.aimK = this.snap ? targetAimK : this.aimK + (targetAimK - this.aimK) * ease(CAM.aimRate, clampedDt);

    const targetYaw = musouShot ? musouShot.yaw ?? h.yaw : game.cam.yaw;
    const targetTilt = game.cam.tilt || 0;

    let dist = CAM.dist * (1 + this.pull);
    let pitch = CAM.pitch + this.tiltS + this.pullPitch;
    let fov = this.baseFov;
    let height = CAM.height;
    let side = 0;

    if (musouShot) {
      dist = musouShot.dist ?? dist;
      pitch = musouShot.pitch ?? pitch;
      fov = musouShot.fov != null ? Math.max(musouShot.fov, this.baseFov - 8) : fov;
      height = musouShot.height ?? CAM.height;
      side = musouShot.side ?? 0;
    } else if (this.aimK > 0.005) {
      dist = THREE.MathUtils.lerp(dist, this.aimLast.dist, this.aimK);
      pitch = THREE.MathUtils.lerp(pitch, this.aimLast.pitch, this.aimK);
      fov = THREE.MathUtils.lerp(fov, Math.max(this.aimLast.fov, this.baseFov - 10), this.aimK);
      height = THREE.MathUtils.lerp(height, this.aimLast.height, this.aimK);
      side = this.aimLast.side * this.aimK;
    }

    const doSnap = this.snap || shotCut;
    const wantY = heroY + height + (musouShot ? h.y * 0.6 : h.y > CAM.hop ? (h.y - CAM.hop) * CAM.airLift : 0);

    if (doSnap) {
      this.yaw = targetYaw;
      this.tiltS = targetTilt;
      // Screen-right in right-handed (+sin(yaw), 0, +cos(yaw)) forward space is (-cos(yaw), 0, +sin(yaw))
      this.rightVec.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      this.fx.x = h.x + this.rightVec.x * side;
      this.fx.v = 0;
      this.fy.x = wantY;
      this.fy.v = 0;
      this.fz.x = h.z + this.rightVec.z * side;
      this.fz.v = 0;
      this.snap = false;
    } else {
      const yawRate = musouShot ? CAM.yawLerpShot : CAM.yawLerp;
      this.yaw = wrap(this.yaw + wrap(targetYaw - this.yaw) * ease(yawRate, clampedDt));
      this.tiltS += (targetTilt - this.tiltS) * ease(14, clampedDt);
      this.rightVec.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const followRate = musouShot ? CAM.followShot : CAM.follow;
      spring(this.fx, h.x + this.rightVec.x * side, followRate, clampedDt);
      spring(this.fz, h.z + this.rightVec.z * side, followRate, clampedDt);
      spring(this.fy, wantY, musouShot ? CAM.followShot : wantY > this.fy.x ? CAM.followUp : CAM.followDown, clampedDt);
    }

    this.aimPos.set(this.fx.x, this.fy.x, this.fz.x);

    const bx = -Math.sin(this.yaw) * Math.cos(pitch) * dist;
    const by = Math.sin(pitch) * dist;
    const bz = -Math.cos(this.yaw) * Math.cos(pitch) * dist;

    // Boom wall/cliff clearance
    const clr = clearance(
      this.aimPos.x,
      this.aimPos.y,
      this.aimPos.z,
      this.aimPos.x + bx,
      this.aimPos.y + by,
      this.aimPos.z + bz
    );
    const minShare = Math.min(1, CAM.minDist / Math.max(0.1, dist));
    const wantClear = Math.max(minShare, clr);
    this.clear = doSnap ? wantClear : this.clear + (wantClear - this.clear) * ease(wantClear < this.clear ? CAM.clearIn : CAM.clearOut, clampedDt);

    this.camPos.set(
      this.aimPos.x + bx * this.clear,
      Math.max(ground(this.aimPos.x + bx * this.clear, this.aimPos.z + bz * this.clear) + 0.55, this.aimPos.y + by * this.clear),
      this.aimPos.z + bz * this.clear
    );

    // Smooth single-arc blend out of Musou cinematic camera directly into player gameplay camera
    let appliedFov = fov;
    if (this.exitBlend > 0) {
      this.exitBlend = Math.max(0, this.exitBlend - clampedDt);
      const u = 1 - this.exitBlend / this.exitBlendDur;
      const smoothU = u * u * (3 - 2 * u);
      this.finalCamPos.lerpVectors(this.exitCamPos, this.camPos, smoothU);
      this.finalAimPos.lerpVectors(this.exitAimPos, this.aimPos, smoothU);
      this.finalCamPos.y = Math.max(ground(this.finalCamPos.x, this.finalCamPos.z) + 0.55, this.finalCamPos.y);
      appliedFov = THREE.MathUtils.lerp(this.exitFov, fov, smoothU);
      this.camera.position.copy(this.finalCamPos);
      this.camera.lookAt(this.finalAimPos);
    } else {
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.aimPos);
    }

    if (Math.abs(this.camera.fov - appliedFov) > 0.05) {
      this.camera.fov = appliedFov;
      this.camera.updateProjectionMatrix();
    }

    // Apply trauma-damped multi-axis combat shake & roll kick after lookAt
    this.shaker.apply(this.camera, clampedDt);
  }
}
