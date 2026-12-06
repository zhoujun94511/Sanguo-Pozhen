// 刘备's pure simulation kit (twin swords + 仁德 C6 heal/rally).
import { defKit } from '../defkit.js';
import { ST } from '../../crowd/crowd.js';
import * as MOVESET from './moves.js';

function rally(game, mu) {
  const step = mu.step;
  const reset = mu.reset;
  let seq = -1;
  mu.reset = () => {
    seq = -1;
    reset();
  };
  mu.step = () => {
    step();
    const h = game.hero;
    const c = game.crowd;
    if (h.state !== 'attack' || h.move !== 'c6' || h.moveT < h.kit.moves.c6.hits[0].f[0] || h.moveSeq === seq) return;
    seq = h.moveSeq;
    h.hp = Math.min(h.hpMax, h.hp + Math.round(h.hpMax * 0.05));
    for (let i = c.N; i < c.T; i++) {
      if (c.st[i] === ST.OFF || c.st[i] === ST.DEAD || (c.x[i] - h.x) ** 2 + (c.z[i] - h.z) ** 2 > 400) continue;
      c.hp[i] = c.hpMax[i];
      c.raiseF[i] = game.frame + 70 - (i % 5) * 5;
    }
  };
  return mu;
}

const kit = defKit(
  {
    scale: 1.0,
    reach: { tip: 0.9, butt: 0.16 },
    trail: { base: 0.3, baseHeavy: 0.2, tip: 0.9 },
    weight: 1.05,
    voice: { pitch: 0.86, fk: 0.93, growl: 0.04, gain: 1 },
    heat: [0xe8eed8, 0.25, 1.3, 1.0],
    fx: {
      needle: [[2.4, 2.0, 0.8], [1.1, 2.1, 1.2], [2.6, 2.5, 1.7]],
      hot: [[0.5, 0.42, 0.12], [0.26, 0.52, 0.32], [0.6, 0.54, 0.22], [2.0, 1.9, 1.2]],
      burst: [0.44, 0.4, 0.14],
      flash: [2.2, 2.0, 1.0],
      slash: [2.4, 2.1, 0.9],
      pulse: [1.2, 1.8, 0.9],
      light: [1, 0.86, 0.46],
      crack: [2.2, 1.8, 0.6],
      wall: [0.8, 1.05, 0.5],
      ring: [1.6, 2.0, 0.9],
      shard: [1.8, 2.2, 1.2],
      glint: [2.6, 2.3, 1.2],
      glitter: [2.4, 2.3, 1.3],
      glow: [0x2a6a3a, 0xe0c060, 0.35],
      trail: { white: [1.05, 1.02, 0.86], fringe: [0.3, 0.95, 0.5], hot: [1.6, 1.5, 0.9], glow: [0.55, 1.4, 0.65], grad: true },
      ghost: [0x3a9a6a, 0x5cc084, 0xf2e2aa, 0xe2c870, 0x48b07e],
      mu: { crack: [2.2, 1.8, 0.6], wall: [0.7, 1.0, 0.42], light: [1, 0.9, 0.5] },
    },
    look: {
      cut: { sub: '中山靖王之后', seal: '仁德' },
      pal: { glow: 0xffe6a0 },
    },
    sig: { roar: [2.0, 1.6, 0.55], core: [2.4, 2.3, 1.5], wave: [0.7, 2.0, 1.1], beam: [1.8, 1.9, 0.9], charge: [2.0, 1.8, 0.7] },
  },
  MOVESET
);

const createMusou = kit.createMusou;
kit.createMusou = (game) => rally(game, createMusou(game));
export const LIUBEI_KIT = kit;
