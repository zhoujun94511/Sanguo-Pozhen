// Pure simulation def-kit adapter (no voxel model.js or WebGL view imports).
// Visual presentation (GLB OfficerView, WeaponFactory, VfxSystem) reads metadata from the kit and AssetManifest.
import { P, CH, POSE_SIZE, HERO_SCALE } from '../hero/rig.js';
import { prepMoves } from '../hero/moveset.js';
import { makeAuthor } from '../hero/anims/author.js';
import { LOCO_CLIPS, runPose, rollPose } from '../hero/anims/locomotion.js';
import { createScriptedMusou, scriptClips } from '../musou/scripted.js';

export const ZY_FX_BASE = {
  musou: 'dragon',
  needle: [[1.1, 2.3, 2.8], [0.55, 1.5, 2.4], [1.9, 2.6, 3.0]],
  hot: [[0.14, 0.42, 0.56], [0.18, 0.5, 0.62], [0.28, 0.58, 0.68], [1.6, 2.0, 2.4]],
  burst: [0.16, 0.44, 0.58],
  flash: [1.1, 2.2, 2.8],
  slash: [1.3, 2.5, 3.0],
  pulse: [0.6, 1.6, 2.2],
  light: [0.5, 0.85, 1.0],
  crack: [0.9, 2.1, 2.8],
  wall: [0.35, 0.85, 1.2],
  ring: [0.7, 1.8, 2.4],
  shard: [1.0, 2.1, 2.8],
  glint: [1.8, 2.6, 3.0],
  glitter: [1.7, 2.4, 2.9],
  glow: [0x1c5e78, 0x62d6e0, 0.35],
  trail: { white: [0.92, 1.02, 1.08], fringe: [0.12, 0.72, 1.0], hot: [1.3, 1.65, 1.8], glow: [0.35, 1.25, 1.65], grad: true },
  ghost: [0x267494, 0x4fb4c8, 0xd8f8ff, 0x9ce8f4, 0x3894b0],
  mu: { crack: [0.9, 2.1, 2.8], wall: [0.3, 0.75, 1.05], light: [0.5, 0.88, 1.0] },
};

const RUN_REF = new Float32Array(POSE_SIZE);
runPose(0, 0, RUN_REF);

export function carried(spec) {
  const C = P(spec);
  const free = C[CH.lfree] > 0.5;
  return (out) => {
    for (let i = CH.spear; i < CH.spear + 6; i++) out[i] += C[i] - RUN_REF[i];
    out[CH.gripR] = C[CH.gripR];
    out[CH.gripL] = C[CH.gripL];
    out[CH.lfree] = C[CH.lfree];
    if (!free) {
      for (let i = 0; i < 4; i++) out[CH.armL + i] = C[CH.armL + i];
    }
    return out;
  };
}

export function defKit(def, ms) {
  const M = prepMoves(ms.moves());
  const own = ms.clips(makeAuthor(M, ms.entry || {}), M);
  for (const id in M) {
    if (!own[id]) console.warn(`defKit: no clip for move ${id}`);
  }
  const run = ms.carry?.run && carried(ms.carry.run);
  const roll = ms.carry?.roll && P(ms.carry.roll);
  const scale = def.scale || HERO_SCALE;
  return {
    moves: M,
    airChainMax: ms.airChainMax ?? 6,
    clips: { ...LOCO_CLIPS, ...own, ...scriptClips(ms.musou) },
    feet: {},
    runPose(ph, k, out, lean) {
      runPose(ph, k, out, lean);
      run?.(out);
      out[CH.footL + 2] /= scale;
      out[CH.footR + 2] /= scale;
      return out;
    },
    rollPose: roll
      ? (u, out) => {
          rollPose(u, out);
          for (let i = CH.spear; i < CH.spin; i++) out[i] = roll[i];
          return out;
        }
      : rollPose,
    dashPlant: M.dash.lunge.length > 1 ? M.dash.lunge[1][0] + 4 : -1,
    scale: def.scale,
    reach: def.reach,
    trail: def.trail,
    weight: def.weight ?? 1,
    voice: def.voice,
    heat: def.heat,
    fx: { ...ZY_FX_BASE, musou: 'own', ...def.fx },
    look: def.look,
    sig: def.sig,
    createMusou: (game) => createScriptedMusou(game, ms.musou),
  };
}
