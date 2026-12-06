// 张飞's pure simulation kit.
import { defKit } from '../defkit.js';
import * as MOVESET from './moves.js';

export const ZHANGFEI_KIT = defKit(
  {
    scale: 1.13,
    reach: { tip: 2.24, butt: 0.86 },
    trail: { base: 1.32, baseHeavy: 1.1, tip: 2.4 },
    weight: 1.45,
    voice: { pitch: 0.7, fk: 0.84, growl: 0.4, gain: 1.1 },
    heat: [0xff6a24, 0.25, 1.5, 1.1],
    fx: {
      needle: [[2.8, 1.1, 0.3], [2.3, 0.6, 0.12], [3.0, 2.0, 1.0]],
      hot: [[0.56, 0.12, 0.02], [0.62, 0.22, 0.04], [0.64, 0.34, 0.08], [2.2, 1.4, 0.7]],
      burst: [0.52, 0.12, 0.02],
      flash: [2.6, 1.0, 0.3],
      slash: [3.0, 1.4, 0.45],
      pulse: [1.9, 0.6, 0.12],
      light: [1, 0.48, 0.2],
      crack: [2.8, 0.8, 0.18],
      wall: [1.3, 0.42, 0.1],
      ring: [2.2, 0.8, 0.22],
      shard: [2.6, 1.1, 0.3],
      glint: [2.8, 1.5, 0.5],
      glitter: [2.8, 1.4, 0.5],
      glow: [0x8a2206, 0xe0501a, 0.35],
      trail: { white: [1.1, 0.9, 0.66], fringe: [1.0, 0.2, 0.04], hot: [1.7, 1.15, 0.55], glow: [1.6, 0.42, 0.08], grad: true },
      ghost: [0xb8401a, 0xe06628, 0xffd2a8, 0xffa870, 0xe05a1e],
      mu: { crack: [2.8, 0.8, 0.18], wall: [0.85, 0.26, 0.06], light: [1, 0.5, 0.22] },
    },
    look: {
      cut: { sub: '燕人 张翼德', seal: '咆哮' },
      pal: { glow: 0xffa060 },
    },
    sig: { roar: [2.2, 0.85, 0.28], core: [2.4, 1.8, 1.1], wave: [2.0, 0.85, 0.28], beam: [2.0, 1.1, 0.45], charge: [2.2, 0.95, 0.28] },
  },
  MOVESET
);
