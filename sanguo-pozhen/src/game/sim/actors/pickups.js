// 肉包 meat buns (sim-only, deterministic). Smooth 3D presentation lives in src/game/render/PickupsView.ts.
import { on, emit } from '../core/events.js';

export const PICKUP = { every: 40, max: 12, life: 1800, blink: 180, r: 1.1, small: 0.15, big: 0.3 };

export function createPickups(game) {
  const P = { list: [] };
  let grunts = 0;
  const drop = (x, z, big) => {
    if (P.list.length >= PICKUP.max) P.list.shift();
    P.list.push({ x, z, big, t: 0 });
  };
  on('ko', (e) => {
    if (e.officer || ++grunts % PICKUP.every === 0) drop(e.x, e.z, e.officer);
  });
  on('actor:down', (e) => drop(e.x, e.z, true));
  on('actor:retreat', (e) => {
    if (e.beaten) drop(e.x, e.z, true);
  });
  P.reset = () => {
    P.list.length = 0;
    grunts = 0;
  };
  P.step = () => {
    const h = game.hero;
    for (let i = P.list.length - 1; i >= 0; i--) {
      const b = P.list[i];
      if (++b.t > PICKUP.life) {
        P.list.splice(i, 1);
        continue;
      }
      if (h.dead || h.y > 1 || h.hp >= h.hpMax || (h.x - b.x) ** 2 + (h.z - b.z) ** 2 > PICKUP.r * PICKUP.r) continue;
      const heal = Math.round((b.big ? PICKUP.big : PICKUP.small) * game.diff.heal * h.hpMax);
      h.hp = Math.min(h.hpMax, h.hp + heal);
      P.list.splice(i, 1);
      emit('pickup', { x: b.x, z: b.z, heal });
    }
  };
  return P;
}
