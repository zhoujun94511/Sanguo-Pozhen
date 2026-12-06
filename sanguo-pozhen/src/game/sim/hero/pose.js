// Pure pose evaluation extracted from hero.js so render / VFX / kit modules never form a cycle with hero.js or chars/index.js.
import { sampleClip, blendStep, POSE_SIZE } from './rig.js';

export { POSE_SIZE };

/** Current pose of the hero (pure function of sim state). */
export function heroPose(h, out) {
  const a = h.anim;
  const K = h.kit;
  if (a.id === 'run') K.runPose(a.t, a.k, out, a.lean);
  else if (a.id === 'dodge') K.rollPose(a.t, out);
  else sampleClip(K.clips[a.id] || K.clips.idle, a.t, out);

  if (a.mf && K.feet?.[a.mf]) K.feet[a.mf](a.mt / K.moves[a.mf].frames, out);
  if (a.blendF < a.blendN) {
    const u = a.blendF / a.blendN;
    let dx = h.x - a.fx;
    let dz = h.z - a.fz;
    if (dx * dx + dz * dz > 9) dx = dz = 0;
    const c = Math.cos(h.yaw);
    const s = Math.sin(h.yaw);
    blendStep(a.from, out, u * u * (3 - 2 * u), out, dx * c - dz * s, dx * s + dz * c);
  }
  return out;
}
