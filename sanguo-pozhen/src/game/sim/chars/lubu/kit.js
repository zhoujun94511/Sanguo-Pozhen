// 吕布's pure simulation kit (playable + boss attacks table & boss poise).
import { defKit } from '../defkit.js';
import * as MOVESET from './moves.js';

export const LUBU_KIT = defKit(
  {
    scale: 1.14,
    reach: { tip: 2.24, butt: 0.94 },
    trail: { base: 1.3, baseHeavy: 1.1, tip: 2.36 },
    weight: 1.35,
    voice: { pitch: 0.8, fk: 0.88, growl: 0.55, gain: 1.15 },
    heat: [0xff2a2a, 0.22, 1.5, 1.3],
    fx: {
      needle: [[2.8, 0.5, 0.4], [2.3, 0.22, 0.2], [3.0, 1.6, 1.2]],
      hot: [[0.6, 0.06, 0.05], [0.66, 0.12, 0.08], [0.7, 0.22, 0.15], [2.2, 1.1, 0.85]],
      burst: [0.55, 0.06, 0.05],
      flash: [2.6, 0.7, 0.55],
      slash: [3.0, 0.9, 0.7],
      pulse: [1.9, 0.35, 0.32],
      light: [1, 0.3, 0.28],
      crack: [2.8, 0.45, 0.35],
      wall: [1.3, 0.24, 0.2],
      ring: [2.2, 0.5, 0.42],
      shard: [2.6, 0.8, 0.6],
      glint: [2.8, 1.3, 1.0],
      glitter: [2.4, 1.1, 2.4],
      glow: [0x8a0a14, 0xe02838, 0.35],
      trail: { white: [1.1, 0.86, 0.82], fringe: [1.0, 0.05, 0.08], hot: [1.7, 0.95, 0.75], glow: [1.6, 0.12, 0.16], grad: true },
      ghost: [0xa01828, 0xd8303c, 0xffc8c8, 0xff8080, 0xc02030],
      mu: { crack: [2.8, 0.45, 0.35], wall: [0.9, 0.12, 0.12], light: [1, 0.3, 0.28] },
    },
    look: {
      cut: { sub: '人中吕布 吕奉先', seal: '飞将' },
      pal: { glow: 0xff5060 },
    },
    sig: { roar: [2.2, 0.35, 0.3], core: [2.6, 1.4, 1.2], wave: [2.4, 0.28, 0.26], beam: [2.2, 0.5, 0.4], charge: [2.4, 0.35, 0.3] },
  },
  MOVESET
);

LUBU_KIT.bossAttacks = [
  { id: 'sweep', clip: 'c4', windup: 42, active: 30, recover: 34, every: 14, dmg: 24, shape: 'circle', r: 4.4, range: [0, 4.4], weight: 5 },
  { id: 'thrust', clip: 'c3', windup: 38, active: 16, recover: 32, every: 10, dmg: 26, shape: 'lane', w: 2.4, len: 8.5, lunge: 5.0, range: [2.4, 9], weight: 3 },
  { id: 'leap', clip: 'c5', t1: 0.7, windup: 36, active: 30, recover: 38, dmg: 34, shape: 'leap', r: 4.4, len: 13, h: 3, range: [5.5, 14], weight: 2 },
  { id: 'storm', clip: 'c6', f: [24, 85], t1: 0.9, windup: 50, active: 44, recover: 34, every: 15, dmg: 22, shape: 'circle', r: 6.2, range: [0, 6], weight: 1.5 },
];
LUBU_KIT.bossPoise = 300;
