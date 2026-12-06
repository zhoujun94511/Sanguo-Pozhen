// Locomotion poses: idle (breathing loop), run (procedural stance/swing cycle, no foot skating, banked lean),
// dodge (procedural dive roll: pose here + whole-body pitch applied to the rig root by applyRoll), jump/air, land, hurt.
import * as THREE from 'three';
import { P, clip, sampleClip, blendPose, spearAbout, CH, POSE_SIZE, HERO_SCALE } from '../rig.js';
import { LOCO, cadence } from '../locomotion.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const { smoothstep } = THREE.MathUtils;

// Run carry (DW8): upright forward lean; the right hand holds the shaft at the hip, butt end up ahead-left past the
// head, blade trailing low behind-right; left arm free.
const RUN_SPEC = {
  hips: [0, 0.84, 0.03], hipsR: [16, 0, 0], spine: [6, 0, 0], chest: [4, 0, 0], head: [2, 0, 0],
  footL: [0.13, 0.08, 0.2, 0, 5], footR: [-0.13, 0.1, -0.22, 20, -5],
  spear: spearAbout([-0.3, 1.0, 0.05], 222, -22, 0, 0.5), gripR: 0.5, gripL: 0.5, lfree: 1, armL: [10, 0, 14, 85],
};
const RUN_BASE = P(RUN_SPEC);
const AIR_FALL = {
  hips: [0, 0.95, 0], hipsR: [-10, 0, 0], spine: [-6, 0, 0], chest: [-8, 0, 0], head: [16, 0, 0],
  footL: [0.16, 0.36, 0.16, 20, 12], footR: [-0.17, 0.26, -0.12, 30, -15],
  spear: spearAbout([-0.66, 1.36, 0.05], -115, 8, 0, 0), gripR: 0, gripL: 0.3, lfree: 1, armL: [0, 0, 100, 14],
};

export const LOCO_CLIPS = {
  idle: clip([
    [0, P()],
    [0.5, P({ hips: [0, 0.885, 0.005], chest: [6, 8, 0], spine: [7, 6, 0], spear: [-0.24, 0.97, 0.01, 30, 31.5, 0] })],
    [1, P()],
  ], true),
  // dive roll body (upright frame; the roll pitch itself is applied to the rig root, the spear is set in rollPose)
  dodge: clip([
    [0, P({ ...RUN_SPEC, hips: [0, 0.8, 0.08], hipsR: [24, 0, 0], footL: [0.12, 0.08, 0.16, 10, 0], footR: [-0.12, 0.14, -0.3, 40, 0] })],
    [0.1, P({ ...RUN_SPEC, hips: [0, 0.72, 0.12], hipsR: [38, 0, 0], spine: [16, 0, 0], chest: [12, 0, 0], head: [34, 0, 0],
      footL: [0.12, 0.1, 0.02, 45, 0], footR: [-0.12, 0.42, -0.45, 75, 0], armL: [-95, 0, 15, 15] }), 'out'],
    [0.22, P({ ...RUN_SPEC, hips: [0, 0.5, -0.02], hipsR: [62, 0, 0], spine: [32, 0, 0], chest: [28, 0, 0], head: [150, 0, 0],
      footL: [0.14, 0.16, 0.14, 70, 0], footR: [-0.14, 0.2, 0.08, 70, 0], armL: [-55, 0, 10, 115] })],
    [0.44, P({ ...RUN_SPEC, hips: [0, 0.52, -0.02], hipsR: [58, 0, 0], spine: [30, 0, 0], chest: [24, 0, 0], head: [140, 0, 0],
      footL: [0.14, 0.1, 0.14, 40, 0], footR: [-0.15, 0.14, 0.02, 45, 0], armL: [-50, 0, 10, 110] })],
    [0.58, P({ ...RUN_SPEC, hips: [0, 0.56, 0.0], hipsR: [38, 0, 0], spine: [12, 0, 0], chest: [10, 0, 0], head: [14, 0, 0],
      footL: [0.16, 0.08, 0.26, -5, 8], footR: [-0.15, 0.1, -0.2, 40, -8], armL: [-35, 0, 25, 50] }), 'out'],
    [0.76, P({ ...RUN_SPEC, hips: [0, 0.66, 0.04], hipsR: [28, 0, 0], spine: [8, 0, 0], chest: [6, 0, 0], head: [6, 0, 0],
      footL: [0.15, 0.08, 0.24, -5, 6], footR: [-0.14, 0.08, -0.2, 25, -6], armL: [-10, 0, 20, 70] })],
    [1, P(RUN_SPEC)],
  ]),
  // air: t = 0 take-off (vy = +jumpV, stretched), 0.5 apex (tucked), 1 falling (vy = -jumpV, legs reaching down)
  air: clip([
    [0, P({ hips: [0, 0.98, 0], hipsR: [-6, -10, 0], spine: [-4, 0, 0], chest: [-6, 5, 0], head: [-6, 0, 0],
      footL: [0.13, 0.0, 0.02, 55, 10], footR: [-0.14, 0.05, -0.14, 60, -15], spear: [-0.24, 1.12, 0.0, 30, 46, 0] })],
    [0.22, P({ hips: [0, 0.95, 0], hipsR: [8, -15, 0], spine: [8, 0, 0], chest: [4, 5, 0], head: [2, 0, 0],
      footL: [0.15, 0.5, 0.22, 20, 10], footR: [-0.16, 0.36, -0.02, 40, -15], spear: [-0.24, 1.15, -0.02, 30, 38, 0] }), 'out'],
    [0.55, P({ hips: [0, 0.95, 0], hipsR: [6, -18, 0], spine: [6, 0, 0], chest: [4, 5, 0], head: [2, 0, 0],
      footL: [0.15, 0.42, 0.2, 10, 10], footR: [-0.16, 0.3, -0.06, 30, -15], spear: [-0.23, 1.12, -0.01, 30, 32, 0] })],
    [1, P({ hips: [0, 0.95, 0], hipsR: [4, -20, 0], chest: [6, 5, 0], footL: [0.16, 0.12, 0.22, -5, 10], footR: [-0.18, 0.16, -0.2, 15, -20],
      spear: [-0.22, 1.05, 0.0, 30, 22, 0] })],
  ]),
  // descent after an air string (DW8 A→X×n: a ≈0.4 s spread-arm fall): torso back, arms flung wide, spear held out
  // right and trailing back, looking down at the landing; legs gather under the body as the fall speeds up.
  // Same time base as `air` (0.5 = vy 0, 1 = falling at jumpV).
  airFall: clip([
    [0.5, P(AIR_FALL)],
    [1, P({ ...AIR_FALL, hips: [0, 0.97, 0], footL: [0.17, 0.14, 0.16, 5, 12], footR: [-0.18, 0.18, -0.14, 15, -15],
      armL: [0, 0, 110, 8], spear: spearAbout([-0.7, 1.42, 0.02], -112, 16, 0, 0) })],
  ]),
  // landing: deep squash with the spear tip planted ahead, then up into the stance (LOCO.landFrames long)
  land: clip([
    [0, P({ hips: [0, 0.6, 0.06], hipsR: [30, -20, 0], spine: [10, 4, 0], chest: [10, 6, 0], head: [8, 0, 0],
      footL: [0.22, 0.08, 0.3, -5, 15], footR: [-0.22, 0.08, -0.22, 10, -30], spear: [-0.26, 0.78, 0.1, 22, -22, 0], gripL: 0.45 })],
    [0.4, P({ hips: [0, 0.64, 0.05], hipsR: [26, -20, 0], spine: [9, 4, 0], chest: [8, 6, 0], head: [6, 0, 0],
      footL: [0.22, 0.08, 0.3, -5, 15], footR: [-0.22, 0.08, -0.22, 10, -30], spear: [-0.26, 0.8, 0.1, 22, -20, 0], gripL: 0.45 }), 'out'],
    [1, P()],
  ]),
  hurt: clip([
    [0, P()],
    [0.25, P({ hips: [0, 0.86, -0.12], hipsR: [-16, -30, 6], spine: [-12, 0, 0], chest: [-10, 0, 0], head: [-18, 0, 0],
      spear: [-0.22, 1.08, -0.1, 50, 30, 0] }), 'out'],
    [1, P()],
  ]),
};

/**
 * Procedural run cycle. phase in radians (2π = one stride = two steps; left foot plants at 0, right at π),
 * k = speed / LOCO.runSpeed, lean = banked turn lean (rad, + = into a left turn).
 * Planted feet slide back at exactly the ground speed (stance travel = v · stance time), so nothing skates.
 */
export function runPose(phase, k, out, lean = 0) {
  out.set(RUN_BASE);
  const v = k * LOCO.runSpeed, T = 2 / cadence(v);
  const s = 0.5 - 0.2 * k;                      // stance fraction of the cycle per foot (flight phase at speed)
  const Ls = v * s * T, zc = 0.04;
  let zL = 0, zR = 0;
  for (const [b, off, x, side] of [[CH.footL, 0, 0.11, 1], [CH.footR, 0.5, -0.11, -1]]) {
    let p = phase / TAU + off; p -= Math.floor(p);
    let z, y, pitch;
    if (p < s) {                                 // stance: heel strike ahead → toe-off behind
      const u = p / s;
      z = zc + Ls * (0.5 - u); y = 0.08; pitch = -0.15 + 0.75 * u * u;
    } else {                                     // swing: heel kicks up behind, knee drives through, reach
      const u = (p - s) / (1 - s), e = u * u * (3 - 2 * u);
      z = zc + Ls * (e - 0.5) - 0.2 * k * Math.sin(Math.PI * u) * (1 - u);
      y = 0.08 + (0.08 + 0.34 * k) * Math.sin(Math.PI * Math.pow(u, 0.75));
      pitch = 0.9 * (1 - e) - 0.25 * e;
    }
    out[b] = x; out[b + 1] = y; out[b + 2] = z; out[b + 3] = pitch * (0.4 + 0.6 * k); out[b + 4] = side * 5 * D2R;
    if (side > 0) zL = z; else zR = z;
  }
  const q = phase / Math.PI - Math.floor(phase / Math.PI);          // step phase: 0 = a foot plants
  const bob = -Math.cos(TAU * (q - s));                              // low at mid-stance, high in flight
  const al = Math.abs(lean), half = Math.max(0.2, Ls * 0.5);
  // locomotion-dodge r3: the stride has to read from the chase camera behind a cape that hides the legs, so the body
  // shows it: a deeper bounce per step, the pelvis shifting over the stance foot and the shoulders rocking with it
  const sw = Math.cos(phase - Math.PI * s);                          // +1 at left mid-stance, -1 at right mid-stance
  out[CH.hips] = lean * 0.18 + sw * 0.035 * k;
  out[CH.hips + 1] = 0.86 - 0.06 * k + bob * 0.05 * k - al * 0.2;    // snap turns drop into a low bank
  out[CH.hipsR] = (10 + 14 * k + al * 20) * D2R + bob * 0.04 * k;
  const hy = (zR - zL) * 0.3;                                        // hips follow the forward leg...
  out[CH.hipsR + 1] = hy;
  out[CH.hipsR + 2] = -lean - sw * 4 * k * D2R;
  out[CH.spine + 1] = -0.5 * hy; out[CH.chest + 1] = -0.8 * hy;      // ...shoulders counter-rotate
  out[CH.chest] = (4 + 4 * k) * D2R;
  out[CH.chest + 2] = sw * 6 * k * D2R;                              // shoulders rock over the stance leg
  out[CH.head + 2] = lean * 0.5;                                     // keep the eyes nearer level in the bank
  out[CH.armL] = (zL / half) * (30 + 35 * k) * D2R;                  // left arm swings against the left leg
  out[CH.armL + 3] = (80 + 15 * k) * D2R;
  out[CH.spear] += sw * 0.03 * k;
  out[CH.spear + 1] += bob * 0.04 * k;                               // right arm (spear) swings against the right leg
  out[CH.spear + 2] -= (zR / half) * 0.14 * k;
  out[CH.spear + 4] -= bob * 3 * k * D2R;
  return out;
}

// ---------------------------------------------------------------- dive roll
const ROLL_PIVOT = [0, 0.48, 0.1];      // root-space point the body pitches around (centre of the tucked ball)
/** Whole-body forward pitch of the roll (rad, 0 → 2π) at normalised dodge time u; done by frame ROLL_PLANT. */
function rollAngle(u) { return TAU * smoothstep(u, 0.02, 0.54); }

const _S = new Float32Array(POSE_SIZE);
/** Dodge pose at normalised time u. The spear counter-rotates against the root pitch so it stays level, trailing. */
export function rollPose(u, out) {
  sampleClip(LOCO_CLIPS.dodge, u, out);
  const th = rollAngle(u), e = -(th > Math.PI ? th - TAU : th) / D2R;
  const sp = spearAbout([-0.34, ROLL_PIVOT[1], ROLL_PIVOT[2]], 186, e, 0, 0.55);
  _S.set(out);
  for (let i = 0; i < 6; i++) _S[CH.spear + i] = i < 3 ? sp[i] : sp[i] * D2R;
  _S[CH.gripR] = 0;
  blendPose(_S, out, smoothstep(u, 0.5, 0.92), out);
  return out;
}

/**
 * Squash & stretch (render-only, from sim anim state): take-off stretches the body along the jump, a landing or the
 * jump-charge impact squashes it flat and springs back with a small overshoot. Returns the vertical scale (1 = none).
 */
function squash(anim, JC) {
  let s = 0;
  if (anim.id === 'air' && anim.t < 0.22) return 1 + 0.15 * (1 - anim.t / 0.22);          // rise: vy > 0.56 jumpV
  if (anim.id === 'land') s = 0.17 * (1 - anim.t) * (1 - anim.t) - 0.05 * Math.sin(Math.PI * anim.t);
  else if (anim.id === 'jc') {
    const u = (anim.t * JC.frames - JC.landFrame) / 10;
    if (u >= 0 && u < 1) s = 0.22 * (1 - u) * (1 - u) - 0.05 * Math.sin(Math.PI * u);
  }
  return 1 - s;
}

/** View-side (call right after rig.apply, which must see the root at scale 1): squash & stretch about the feet, and
 *  during a dodge the roll pitch of the posed rig root about ROLL_PIVOT. K = the hero's kit (its jc timing, body scale). */
export function applyRoll(rig, anim, K) {
  const R = rig.root, sy = squash(anim, K.moves.jc), S = K.scale || HERO_SCALE;
  if (sy !== 1) { const sx = 1 / Math.sqrt(sy); R.scale.set(sx * S, sy * S, sx * S); R.updateMatrixWorld(true); }
  const th = anim.id === 'dodge' ? rollAngle(anim.t) : 0;
  if (th <= 0 || th >= TAU) return;
  const yaw = R.rotation.y, py = ROLL_PIVOT[1], pz = ROLL_PIVOT[2];
  const c = Math.cos(th), s = Math.sin(th);
  const oy = (py - (py * c - pz * s)) * S, oz = (pz - (py * s + pz * c)) * S;
  R.position.x += Math.sin(yaw) * oz; R.position.y += oy; R.position.z += Math.cos(yaw) * oz;
  R.rotation.x = th;
  R.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- dodge afterimages (render-only)
export const GHOST_COLORS = [0x48d8c8, 0x6fe8dc, 0xc8fff6, 0xa8fff0, 0x52e8d8];

