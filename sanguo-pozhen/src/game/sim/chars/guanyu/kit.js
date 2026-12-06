// 关羽's pure simulation kit.
import { defKit } from '../defkit.js';
import * as MOVESET from './moves.js';

export const GUANYU_KIT = defKit(
  {
    scale: 1.08,
    reach: { tip: 2.2, butt: 0.92 },
    trail: { base: 1.5, baseHeavy: 1.3, tip: 2.2 },
    weight: 1.3,
    voice: { pitch: 0.76, fk: 0.88, growl: 0.14, gain: 1.05 },
    heat: [0x3cff90, 0.22, 1.4, 1.0],
    fx: {
      needle: [[0.5, 2.4, 1.0], [0.2, 1.8, 0.6], [1.6, 2.8, 1.8]],
      hot: [[0.06, 0.5, 0.18], [0.1, 0.58, 0.24], [0.2, 0.64, 0.32], [1.2, 2.2, 1.4]],
      burst: [0.08, 0.5, 0.2],
      flash: [0.9, 2.6, 1.3],
      slash: [1.2, 3.0, 1.6],
      pulse: [0.4, 1.9, 0.8],
      light: [0.45, 1, 0.62],
      crack: [0.6, 2.6, 1.1],
      wall: [0.2, 1.2, 0.5],
      ring: [0.6, 2.2, 1.0],
      shard: [0.9, 2.6, 1.3],
      glint: [1.6, 2.8, 1.8],
      glitter: [1.5, 2.8, 1.6],
      glow: [0x0f6a34, 0x3ae07a, 0.35],
      trail: { white: [0.85, 1.1, 0.9], fringe: [0.05, 0.9, 0.3], hot: [1.2, 1.7, 1.3], glow: [0.3, 1.6, 0.7], grad: true },
      ghost: [0x1f8a4a, 0x2fb866, 0xc8ffd8, 0x8af0b0, 0x2aa85a],
      mu: { crack: [0.6, 2.6, 1.1], wall: [0.2, 0.85, 0.35], light: [0.5, 1, 0.7] },
    },
    look: {
      cut: { sub: '河东 关云长', seal: '武圣' },
      pal: { glow: 0x8affb8 },
    },
    sig: { roar: [0.5, 2.2, 1.0], core: [1.6, 2.6, 1.9], wave: [0.35, 2.1, 0.85], beam: [0.6, 2.2, 1.1], charge: [0.4, 2.2, 0.9] },
  },
  MOVESET
);
