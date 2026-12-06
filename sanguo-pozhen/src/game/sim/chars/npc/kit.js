// Pure simulation NPC kit adapter (zero voxel model.js dependencies).
import { prepMoves } from '../../hero/moveset.js';
import { makeAuthor } from '../../hero/anims/author.js';
import { runPose } from '../../hero/anims/locomotion.js';
import { carried } from '../defkit.js';

export function npcKit(def, set) {
  const attacks = def.attacks || set.attacks;
  const M = prepMoves(
    Object.fromEntries(
      attacks.map(({ clip, windup: w, active: a, recover: r, shape, lunge }) => [
        clip,
        {
          frames: w + a + r,
          cancel: w + a + r,
          hits: [{ f: [w, w + a] }],
          lunge: lunge && shape !== 'leap' ? [[w, w + a, lunge]] : [],
        },
      ])
    )
  );
  const run = carried(set.carry);
  return {
    moves: M,
    clips: set.clips(makeAuthor(M), M),
    feet: {},
    runPose: (ph, k, out, lean) => run(runPose(ph, k, out, lean)),
    scale: def.scale,
    reach: def.reach,
    bossAttacks: attacks,
    bossPoise: def.bossPoise,
    superArmor: !!def.superArmor,
    rangedBoss: !!def.rangedBoss,
  };
}
