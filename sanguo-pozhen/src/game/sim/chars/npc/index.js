// Named NPC officer registry (pure sim, Table 2 compliant: caocao, xiahoudun, zhangliao, xiahouyuan).
import { npcKit } from './kit.js';
import * as SWORD from './sword.js';
import * as POLEARM from './polearm.js';

const CAOCAO_DEF = {
  scale: 1.05,
  reach: { tip: 0.95, butt: 0.14 },
  bossPoise: 320,
  superArmor: true, // Table 2: 曹操复用刘备敏捷剑术重映射为单手姿势并叠加霸体状态
};

const XIAHOUDUN_DEF = {
  scale: 1.15,
  reach: { tip: 2.15, butt: 0.86 },
  bossPoise: 340,
  // Table 2: 夏侯惇复用张飞狂暴重击与前冲震波
  attacks: [
    ...POLEARM.attacks,
    { id: 'shockwave', clip: 'sweep', windup: 34, active: 22, recover: 32, every: 8, dmg: 34, shape: 'circle', r: 5.2, range: [0, 5.2], weight: 2.5 },
  ],
};

const ZHANGLIAO_DEF = {
  scale: 1.08,
  reach: { tip: 2.18, butt: 0.86 },
  bossPoise: 280,
};

const XIAHOUYUAN_DEF = {
  scale: 1.1,
  reach: { tip: 1.35, butt: 0.4 },
  bossPoise: 260,
  rangedBoss: true, // 定军山「妙才神射」：保留木弓定位，匹配远程贯矢/箭雨/跃射招式
  attacks: [
    { id: 'pierce_shot', clip: 'thrust', windup: 30, active: 18, recover: 28, dmg: 32, shape: 'lane', w: 2.2, len: 13.5, lunge: 0, range: [2.8, 14.5], weight: 4.5, ranged: 'arrow' },
    { id: 'arrow_rain', clip: 'sweep', windup: 36, active: 22, recover: 32, every: 11, dmg: 26, shape: 'circle', r: 4.8, range: [0, 5.8], weight: 3.0, ranged: 'rain' },
    { id: 'vault_shot', clip: 'leap', windup: 24, active: 30, recover: 30, dmg: 40, shape: 'leap', r: 4.2, len: 11.5, h: 2.3, range: [5.0, 13.5], weight: 2.2, ranged: 'rain' },
  ],
};

export const NPCS = {
  caocao: {
    id: 'caocao',
    name: { zh: '曹操', en: 'Cao Cao' },
    courtesy: { zh: '孟德', en: 'Mengde' },
    seal: '奸雄',
    assetId: 'char_liubei',
    weaponId: 'wpn_dual_swords',
    accent: '#7a3ab8',
    kit: npcKit(CAOCAO_DEF, SWORD),
  },
  xiahoudun: {
    id: 'xiahoudun',
    name: { zh: '夏侯惇', en: 'Xiahou Dun' },
    courtesy: { zh: '元让', en: 'Yuanrang' },
    seal: '刚烈',
    assetId: 'char_zhangfei',
    weaponId: 'wpn_guandao',
    accent: '#28529e',
    kit: npcKit(XIAHOUDUN_DEF, POLEARM),
  },
  zhangliao: {
    id: 'zhangliao',
    name: { zh: '张辽', en: 'Zhang Liao' },
    courtesy: { zh: '文远', en: 'Wenyuan' },
    seal: '雁门',
    assetId: 'char_zhaoyun',
    weaponId: 'wpn_guandao',
    accent: '#3e6cb8',
    kit: npcKit(ZHANGLIAO_DEF, POLEARM),
  },
  xiahouyuan: {
    id: 'xiahouyuan',
    name: { zh: '夏侯渊', en: 'Xiahou Yuan' },
    courtesy: { zh: '妙才', en: 'Miaocai' },
    seal: '虎步',
    assetId: 'char_guanyu',
    weaponId: 'wpn_bow',
    accent: '#4a5c88',
    kit: npcKit(XIAHOUYUAN_DEF, POLEARM),
  },
};
