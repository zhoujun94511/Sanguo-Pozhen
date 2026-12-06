// Pure simulation-side camera yaw / pitch / recenter state (Node-runnable, zero WebGL).
import { ST, wrap } from '../crowd/crowd.js';
import { smooth } from '../world/map.js';

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const CAM = {
  dist: 5.8,
  height: 1.35,
  pitch: 17 * DEG,
  fov: 48,
  minDist: 3,
  tiltMin: -9 * DEG,
  tiltMax: 20 * DEG,
  follow: 11,
  followShot: 20,
  deadZone: 0.35,
  lookAhead: 0.2,
  leadRate: 2.5,
  followUp: 4,
  followDown: 12,
  hop: 0.6,
  airLift: 0.6,
  airTilt: 0.02,
  leadYMax: 2,
  leadYRate: 20,
  yawLerp: 20,
  yawLerpShot: 12,
  drift: 0.6,
  driftMax: 0.45,
  driftAfter: 24,
  driftFace: [1.9, 1.3],
  lookHold: 150,
  recenterF: 16,
  targetR: 15,
  lockTol: 0.35,
  crowdR: 10,
  tierHold: 1.5,
  tierRate: 1.4,
  tiers: [
    [0, 0, 0, 0],
    [22, 12, 0.2, 4 * DEG],
    [42, 30, 0.35, 8 * DEG],
  ],
  aimRate: 8,
  clearIn: 14,
  clearOut: 2.5,
  kickMaxPx: 4,
  cutJump: 40,
};

function targetYaw(game) {
  const c = game.crowd;
  const h = game.hero;
  let best = CAM.targetR * CAM.targetR;
  let yaw = h.yaw;
  for (let i = c.grunts; i < c.N; i++) {
    const st = c.st[i];
    if (!c.type[i] || st === ST.OFF || st === ST.DEAD) continue;
    const dx = c.x[i] - h.x;
    const dz = c.z[i] - h.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < best && d2 > 0.25) {
      best = d2;
      yaw = Math.atan2(dx, dz);
    }
  }
  for (const a of game.actors.list) {
    const dx = a.x - h.x;
    const dz = a.z - h.z;
    const d2 = dx * dx + dz * dz;
    if (game.actors.foe(a) && d2 < best && d2 > 0.25) {
      best = d2;
      yaw = Math.atan2(dx, dz);
    }
  }
  return yaw;
}

export function createCamSim() {
  const s = { yaw: 0, tilt: 0, ctrl: 0, manualT: 0, lockAng: null, turn: null };
  s.reset = (yaw = 0) => {
    s.yaw = s.ctrl = yaw;
    s.tilt = 0;
    s.manualT = 0;
    s.lockAng = null;
    s.turn = null;
  };
  s.step = (game, inp) => {
    const h = game.hero;
    const musou = h.state === 'musou';
    const held = Math.hypot(inp.mx, inp.my) >= 0.1;
    const aim = game.musou.aimShot?.() ?? null;
    if (inp.orbit || inp.tilt) {
      s.yaw += inp.orbit;
      s.ctrl += inp.orbit;
      if (!aim) s.tilt = clamp(s.tilt + inp.tilt, CAM.tiltMin, CAM.tiltMax);
      s.manualT = CAM.lookHold;
      s.turn = null;
    } else if (s.manualT > 0) {
      s.manualT--;
    }
    if (inp.pressed.target && !musou && !aim) {
      s.turn = { from: s.yaw, to: targetYaw(game), tilt0: s.tilt, t: 0 };
    }
    if (s.turn) {
      const u = smooth(0, 1, ++s.turn.t / CAM.recenterF);
      s.yaw = s.turn.from + wrap(s.turn.to - s.turn.from) * u;
      s.tilt = s.turn.tilt0 * (1 - u);
      if (s.turn.t >= CAM.recenterF) {
        s.turn = null;
        s.manualT = CAM.lookHold;
      }
    } else if (musou) {
      s.yaw += wrap(h.yaw - s.yaw) * 0.08;
    } else if (aim && Number.isFinite(aim.yaw)) {
      if (!inp.orbit) s.yaw += wrap(aim.yaw - s.yaw) * 0.25;
    } else if (!s.manualT && h.state === 'run' && h.runT >= CAM.driftAfter) {
      const d = wrap(h.yaw - s.yaw);
      const kd = smooth(CAM.driftFace[0], CAM.driftFace[1], Math.abs(d)) * Math.min(1, h.speed / 5);
      s.yaw += (clamp(d * CAM.drift, -CAM.driftMax, CAM.driftMax) * kd) / 60;
    }
    s.yaw = wrap(s.yaw);
    const ang = held ? Math.atan2(inp.mx, inp.my) : 0;
    if (aim || !held || s.lockAng === null || Math.abs(wrap(ang - s.lockAng)) > CAM.lockTol) {
      s.ctrl = s.yaw;
      s.lockAng = held ? ang : null;
    }
    const d = wrap(s.yaw - s.ctrl);
    if (held && d) {
      const c = Math.cos(d);
      const sn = Math.sin(d);
      const x = inp.mx;
      const y = inp.my;
      inp.mx = x * c + y * sn;
      inp.my = y * c - x * sn;
    }
  };
  return s;
}
