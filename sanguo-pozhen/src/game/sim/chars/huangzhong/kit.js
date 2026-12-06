// 黄忠's pure simulation kit (bow moveset + aim mode + arrow pool + 百步穿杨).
import { MOVES, AIR_CHAIN_MAX } from './moves.js';
import { HZ_CLIPS, runPose, rollPose } from './anims.js';
import { createMusou } from './musou.js';
import { ZY_FX_BASE } from '../defkit.js';

export const HUANGZHONG_KIT = {
  moves: MOVES,
  airChainMax: AIR_CHAIN_MAX,
  clips: HZ_CLIPS,
  feet: {},
  runPose,
  rollPose,
  dashPlant: -1,
  scale: 1.08,
  reach: { tip: 1.12, butt: 0.12 },
  trail: { axis: 'y', base: 0.12, tip: 1.12, moves: ['n1', 'n3', 'n5'], pad: [6, 5], gain: [0.02, 0.09] },
  weight: 1.05,
  voice: { pitch: 0.78, fk: 0.9, growl: 0.12, gain: 1.0 },
  fx: {
    ...ZY_FX_BASE,
    musou: 'own',
    needle: [[2.8, 1.5, 0.45], [2.4, 1.0, 0.22], [3.0, 2.3, 1.2]],
    hot: [[0.55, 0.2, 0.03], [0.6, 0.3, 0.05], [0.62, 0.4, 0.1], [2.2, 1.6, 0.8]],
    burst: [0.52, 0.2, 0.03],
    flash: [2.6, 1.5, 0.45],
    slash: [3.0, 1.8, 0.6],
    pulse: [1.8, 0.8, 0.18],
    light: [1, 0.6, 0.25],
    crack: [2.8, 1.1, 0.25],
    wall: [1.3, 0.55, 0.12],
    ring: [2.0, 1.05, 0.3],
    shard: [2.6, 1.4, 0.4],
    glint: null,
    glitter: [2.8, 1.8, 0.7],
    glow: [0x9a3c0c, 0xe07828, 0.3],
    trail: { white: [1.1, 0.95, 0.68], fringe: [1.0, 0.42, 0.06], hot: [1.7, 1.3, 0.7], glow: [1.6, 0.72, 0.14], grad: true },
  },
  look: {
    cut: { sub: '南阳 老将黄忠', seal: '老将' },
    pal: { glow: 0xffc864 },
  },
  sig: { roar: [2.2, 1.3, 0.35], core: [2.6, 2.0, 1.1], wave: [2.2, 1.3, 0.35], beam: [2.2, 1.5, 0.5], charge: [2.4, 1.4, 0.35] },
  createMusou,
};
