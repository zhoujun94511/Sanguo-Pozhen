// Hero simulation (pure, Node-runnable, zero Three.js rendering or character-registry circular imports).
import { turnPose, POSE_SIZE } from './rig.js';
import { heroPose } from './pose.js';
import { moveClip } from './moveset.js';
import { bufferInput, stepCombo } from './combo.js';
import { stepLocomotion, stepPhysics, setState, LOCO } from './locomotion.js';
import { clampWalk } from '../world/map.js';
import { emit } from '../core/events.js';

export { heroPose };

export function createHero(game, initialChar) {
  if (!initialChar) {
    throw new Error('createHero(game, initialChar) requires an initial character entry');
  }
  const h = {
    char: initialChar,
    kit: initialChar.kit,
    dodgeX: 0,
    dodgeZ: 1,
    anim: { from: new Float32Array(POSE_SIZE) },
    atkK: 1,
    defK: 1,
  };

  /** New battle: position, facing and (optionally) a new character. */
  h.reset = ({ x = 0, z = 0, yaw = 0, char = h.char } = {}) => {
    h.char = char;
    h.kit = char.kit;
    h.hpMax = 400;
    h.musouMax = 100;
    h.atkK = 1;
    h.defK = 1;
    Object.assign(h, {
      dead: false,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      hp: h.hpMax,
      musou: 0,
      state: 'idle',
      stateT: 0,
      move: null,
      moveT: 0,
      moveSeq: 0,
      grounded: true,
      airAttack: false,
      iframes: 0,
      speed: 0,
      runT: 0,
      runPhase: 0,
      combo: 0,
      comboT: 0,
      kos: 0,
      buf: null,
      bufT: 0,
      dodgeBuf: 0,
      jumpBuf: 0,
      musouBuf: 0,
      musouClip: null,
      musouT: 0,
      airN: 0,
      moveAir: false,
      dodgeSeq: 0,
    });
    Object.assign(h.anim, {
      id: 'idle',
      t: 0,
      k: 0,
      seq: -1,
      blendF: 1,
      blendN: 1,
      yaw,
      lean: 0,
      fx: x,
      fz: z,
      px: x,
      pz: z,
      mf: null,
      mt: 0,
    });
  };
  h.reset();

  /** Called by combat when an enemy strike connects. */
  h.hurt = (dmg, fromX, fromZ, officer, iframes = 0) => {
    if (h.dead || h.iframes > 0 || h.state === 'musou' || h.state === 'dodge') return false;
    dmg = Math.round(dmg / h.defK);
    h.hp = Math.max(game.mode === 'free' ? 1 : 0, h.hp - dmg);
    h.musou = Math.min(h.musouMax, h.musou + dmg * 0.15);
    const armored = !!h.move && h.move !== 'aim' && (!officer || h.kit.moves[h.move].armor);
    emit('hero:hurt', { dmg, hp: h.hp, x: h.x, y: h.y + 1.2, z: h.z, armored });
    const dx = h.x - fromX;
    const dz = h.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    if (!h.hp) {
      h.dead = true;
      h.move = null;
      h.musouBuf = 0;
      setState(h, 'hurt');
      h.vx = (dx / l) * 3.5;
      h.vz = (dz / l) * 3.5;
      emit('hero:down', { x: h.x, z: h.z });
      return true;
    }
    if (armored) {
      h.iframes = iframes;
      return true;
    }
    h.move = null;
    setState(h, 'hurt');
    h.vx = (dx / l) * 3.5;
    h.vz = (dz / l) * 3.5;
    h.iframes = 40;
    h.combo = 0;
    h.comboT = 0;
    return true;
  };

  h.step = (inp) => {
    bufferInput(h, inp);
    if (inp.pressed.musou) h.musouBuf = 8;
    if (game.hitstop > 0) {
      game.hitstop--;
      return;
    }
    h.stateT++;
    if (h.iframes > 0) h.iframes--;
    if (h.comboT > 0 && --h.comboT === 0) h.combo = 0;
    if (h.musouBuf > 0) h.musouBuf--;
    if (h.dead) {
      h.vx *= 0.85;
      h.vz *= 0.85;
      stepPhysics(h);
      updateAnim(h);
      return;
    }
    if (h.state === 'musou') game.musou.stepHero(inp);
    else if (h.musouBuf && game.musou.ready() && h.grounded && h.state !== 'hurt') {
      h.musouBuf = 0;
      game.musou.start(inp);
    } else if (game.musou.stepSpecial?.(inp)) {
      /* Kit special mode (e.g. Huang Zhong aim) drove hero this frame */
    } else if (!stepCombo(h, inp, game)) stepLocomotion(h, inp, game.cam.yaw);
    if (stepPhysics(h) && h.state === 'jump') setState(h, 'land');
    [h.x, h.z] = clampWalk(h.x, h.z);
    updateAnim(h);
  };
  return h;
}

function animDesc(h) {
  switch (h.state) {
    case 'attack': {
      const c = moveClip(h.kit.moves[h.move], h.moveT);
      return [c[0], c[1], 0, h.moveSeq * 16 + c[2]];
    }
    case 'musou':
      return [h.musouClip, h.musouT, 0, -2];
    case 'run':
      return ['run', h.runPhase, Math.min(1, h.speed / LOCO.runSpeed), -1];
    case 'dodge':
      return ['dodge', h.stateT / LOCO.dodgeFrames, 0, -100 - h.dodgeSeq];
    case 'jump':
      return [h.airN ? 'airFall' : 'air', Math.min(1, Math.max(0, 0.5 - h.vy / (2 * LOCO.jumpV))), 0, -1];
    case 'land':
      return ['land', h.stateT / LOCO.landFrames, 0, -1];
    case 'hurt':
      return ['hurt', h.dead ? Math.min(1, h.stateT / LOCO.hurtFrames) : h.stateT / LOCO.hurtFrames, 0, -1];
    default:
      return ['idle', (h.stateT % 150) / 150, 0, -1];
  }
}

const _F = new Float32Array(POSE_SIZE);
function updateAnim(h) {
  const a = h.anim;
  const [id, t, k, seq] = animDesc(h);
  if (id !== a.id || seq !== a.seq) {
    heroPose(h, _F);
    a.from.set(_F);
    turnPose(a.from, a.yaw - h.yaw);
    a.fx = a.px;
    a.fz = a.pz;
    a.blendN = h.kit.moves[id] ? 5 : id === 'dodge' ? 3 : id === 'run' ? 6 : 8;
    a.blendF = 1;
    a.id = id;
    a.seq = seq;
  } else if (a.blendF < a.blendN) {
    a.blendF++;
  }
  a.t = t;
  a.k = k;
  a.yaw = h.yaw;
  a.px = h.x;
  a.pz = h.z;
  a.mf = h.state === 'attack' && h.kit.feet?.[h.move] ? h.move : null;
  a.mt = h.moveT;
}
