// Pure map-based camera boom clearance helper (no WebGL/Three dependency).
import { ground, clampWalk, openWater } from '../world/map.js';

export function clearance(fx, fy, fz, cx, cy, cz, n = 10, slack = 3, floor = 0.35) {
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = fx + (cx - fx) * t;
    const z = fz + (cz - fz) * t;
    const y = fy + (cy - fy) * t;
    const w = clampWalk(x, z, -slack);
    if ((Math.abs(w[0] - x) + Math.abs(w[1] - z) > 0.01 && !openWater(x, z)) || y < ground(x, z) + floor) {
      return (i - 1) / n;
    }
  }
  return 1;
}
