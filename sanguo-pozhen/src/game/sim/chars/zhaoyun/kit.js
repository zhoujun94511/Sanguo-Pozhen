// 赵云's pure simulation kit.
import { MOVES, AIR_CHAIN_MAX } from '../../hero/moves.js';
import { ATTACK_CLIPS, MOVE_FEET } from '../../hero/anims/attacks.js';
import { LOCO_CLIPS, runPose, rollPose } from '../../hero/anims/locomotion.js';
import { createMusou, MUSOU_CLIPS } from '../../musou/musou.js';
import { ZY_FX_BASE } from '../defkit.js';

export const ZHAOYUN_KIT = {
  moves: MOVES,
  airChainMax: AIR_CHAIN_MAX,
  clips: { ...ATTACK_CLIPS, ...LOCO_CLIPS, ...MUSOU_CLIPS },
  feet: MOVE_FEET,
  runPose,
  rollPose,
  dashPlant: MOVES.dash.lunge[1][0] + 8,
  scale: 1.05,
  reach: { tip: 2.18, butt: 0.86 },
  trail: { base: 1.25, baseHeavy: 1.05, tip: 2.18 },
  weight: 1.0,
  voice: { pitch: 1.0, fk: 1.0, growl: 0.05, gain: 1.0 },
  fx: ZY_FX_BASE,
  look: {
    cut: { sub: '常山 赵子龙', seal: '龙胆' },
    pal: { glow: 0x62e8ff },
  },
  sig: { roar: [0.9, 2.0, 2.6], core: [1.8, 2.5, 2.8], wave: [0.5, 1.9, 2.5], beam: [0.8, 2.1, 2.8], charge: [0.7, 2.0, 2.6] },
  createMusou,
};
