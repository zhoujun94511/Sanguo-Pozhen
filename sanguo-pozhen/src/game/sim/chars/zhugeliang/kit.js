// 诸葛亮's pure simulation kit.
import { defKit } from '../defkit.js';
import * as MOVESET from './moves.js';

export const ZHUGELIANG_KIT = defKit(
  {
    scale: 1.0,
    reach: { tip: 0.64, butt: 0.14 },
    trail: { base: 0.8, baseHeavy: 0.66, tip: 1.9 },
    weight: 0.8,
    voice: { pitch: 1.1, fk: 1.07, growl: -0.1, gain: 0.8 },
    fx: {
      needle: [[1.8, 1.6, 2.8], [1.1, 0.9, 2.4], [2.6, 2.5, 2.8]],
      hot: [[0.3, 0.2, 0.6], [0.4, 0.3, 0.7], [0.55, 0.45, 0.85], [1.8, 1.7, 2.2]],
      burst: [0.34, 0.24, 0.62],
      flash: [1.8, 1.6, 2.8],
      slash: [2.0, 1.8, 3.0],
      pulse: [0.9, 0.7, 1.8],
      light: [0.85, 0.78, 1],
      crack: [2.4, 1.9, 0.8],
      wall: [0.8, 0.7, 1.4],
      ring: [1.4, 1.2, 2.2],
      shard: [1.8, 1.6, 2.8],
      glint: [2.2, 2.0, 2.8],
      glitter: [2.0, 1.9, 2.8],
      glow: [0x5a48b0, 0xa898f0, 0.35],
      trail: { white: [0.95, 0.93, 1.0], fringe: [0.5, 0.35, 1.0], hot: [1.6, 1.55, 1.75], glow: [0.7, 0.55, 1.5] },
      ghost: [0x6a58c8, 0x9c8cf0, 0xf0ecff, 0xc8bcff, 0x7c6ce0],
      mu: { crack: [2.4, 1.9, 0.8], wall: [0.8, 0.7, 1.4], light: [0.85, 0.78, 1] },
    },
    look: {
      cut: { sub: '南阳 诸葛孔明', seal: '卧龙' },
      pal: { glow: 0xc8b8ff },
    },
    sig: { roar: [1.4, 1.2, 2.4], core: [1.7, 1.6, 2.4], wave: [1.3, 1.2, 2.6], beam: [1.9, 1.8, 2.8], charge: [1.5, 1.3, 2.7] },
  },
  MOVESET
);
