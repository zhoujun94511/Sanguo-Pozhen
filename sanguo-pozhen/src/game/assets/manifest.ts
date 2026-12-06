// Formal Asset Manifest: Table 1 (7 Core GLBs), Table 2 (Derived Units & Enemies), Table 3 (9 Static Weapons).
import { ASSET_SOURCES, BUILD_CHANNEL, WEAPON_GLB_SOURCES } from '@asset-sources';
import type { AssetId, AssetSource, WeaponGlbId, WeaponId } from '../types/contracts';

export { ASSET_SOURCES, BUILD_CHANNEL, WEAPON_GLB_SOURCES };

export interface AnimClipBinding {
  clip: string;
  loop: boolean;
  speed?: number;
  fade?: number;
  /** Optional start offset (seconds) to bypass standing lead-in on long Mixamo strike clips. */
  startTime?: number;
  /** Strip baked XZ root locomotion while keeping hip sway/bob/rotation (Section 2.3). */
  stripRootXZ?: boolean;
}

export interface CoreAssetEntry {
  assetId: AssetId;
  file: string;
  roleZh: string;
  /** Native scale in the GLB relative to 1.00 standard height after normalizing feet-to-crown. */
  baseScale: number;
  defaultWeaponId: WeaponId;
  source: AssetSource;
  deliveryStatus: 'official-glb';
  /** Mixamo semantic animation tree mapping sim states -> actual GLB clips. */
  animTree: {
    idle: AnimClipBinding;
    run: AnimClipBinding;
    attackLight: AnimClipBinding;
    attackHeavy: AnimClipBinding;
    dodge: AnimClipBinding;
    jump: AnimClipBinding;
    hurt: AnimClipBinding;
    musou: AnimClipBinding;
    victory: AnimClipBinding;
    taunt?: AnimClipBinding;
    dead?: AnimClipBinding;
  };
  notes?: string;
}

export const CORE_ASSETS: Record<AssetId, CoreAssetEntry> = {
  char_liubei: {
    assetId: 'char_liubei',
    file: 'hero_liubei.glb',
    roleZh: '刘备 · 敏捷双剑主角',
    baseScale: 1.0,
    defaultWeaponId: 'wpn_dual_swords',
    source: ASSET_SOURCES.char_liubei,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'wait.001', loop: true, fade: 0.16 },
      run: { clip: 'run.001', loop: true, speed: 1.15, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'slash.001', loop: false, speed: 2.1, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'chop.001', loop: false, speed: 1.85, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      dodge: { clip: 'dive.001', loop: false, speed: 1.45, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'flip.001', loop: false, speed: 1.1, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_02.001', loop: false, speed: 1.2, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'cast_a_spell.001', loop: false, speed: 1.1, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_01.001', loop: false, speed: 0.9, fade: 0.18 },
      taunt: { clip: 'angry_01.001', loop: false, speed: 1.0, fade: 0.15 },
    },
  },
  char_guanyu: {
    assetId: 'char_guanyu',
    file: 'hero_guanyu.glb',
    roleZh: '关羽 · 长柄重攻主角',
    baseScale: 1.15,
    defaultWeaponId: 'wpn_guandao',
    source: ASSET_SOURCES.char_guanyu,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'standing_relax.001', loop: true, fade: 0.16 },
      run: { clip: 'run.001', loop: true, speed: 1.08, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'chop.001', loop: false, speed: 2.0, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'chop.001', loop: false, speed: 1.75, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      dodge: { clip: 'run.001', loop: false, speed: 1.5, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'standing_relax.001', loop: false, speed: 1.2, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_01.001', loop: false, speed: 1.15, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'cast_a_spell.001', loop: false, speed: 1.05, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_02.001', loop: false, speed: 0.9, fade: 0.18 },
      taunt: { clip: 'angry_02.001', loop: false, speed: 1.0, fade: 0.15 },
    },
  },
  char_zhangfei: {
    assetId: 'char_zhangfei',
    file: 'hero_zhangfei.glb',
    roleZh: '张飞 · 霸体重击主角',
    baseScale: 1.25,
    defaultWeaponId: 'wpn_spear_snake',
    source: ASSET_SOURCES.char_zhangfei,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'wait.001', loop: true, fade: 0.16 },
      run: { clip: 'run.001', loop: true, speed: 1.05, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'slash.001', loop: false, speed: 2.0, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'chop.001', loop: false, speed: 1.8, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      dodge: { clip: 'dive.001', loop: false, speed: 1.35, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'box_02.001', loop: false, speed: 1.15, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_01.001', loop: false, speed: 1.15, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'angry_01.001', loop: false, speed: 1.05, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_01.001', loop: false, speed: 0.85, fade: 0.18 },
      dead: { clip: 'fall.001', loop: false, speed: 1.0, fade: 0.1 },
    },
  },
  char_zhaoyun: {
    assetId: 'char_zhaoyun',
    file: 'hero_zhaoyun.glb',
    roleZh: '赵云 · 穿刺挑空主角',
    baseScale: 1.05,
    defaultWeaponId: 'wpn_spear_silver',
    source: ASSET_SOURCES.char_zhaoyun,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'wait.001', loop: true, fade: 0.15 },
      run: { clip: 'dive.001', loop: true, speed: 1.25, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'slash.001', loop: false, speed: 2.2, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'chop.001', loop: false, speed: 1.95, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      dodge: { clip: 'dive.001', loop: false, speed: 1.5, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'fall.001', loop: false, speed: 1.1, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_01.001', loop: false, speed: 1.2, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'cast_a_spell.001', loop: false, speed: 1.15, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_02.001', loop: false, speed: 0.9, fade: 0.18 },
      dead: { clip: 'defeat_03.001', loop: false, speed: 1.0, fade: 0.1 },
    },
    notes: '源 GLB 未含独立 run 剪辑，奔跑以 dive.001 + 程序化下肢步态叠加驱动，已登记',
  },
  char_zhuge: {
    assetId: 'char_zhuge',
    file: 'hero_zhuge.glb',
    roleZh: '诸葛亮 · 法系策士主角',
    baseScale: 1.0,
    defaultWeaponId: 'wpn_fan',
    source: ASSET_SOURCES.char_zhuge,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'wait.001', loop: true, fade: 0.18 },
      run: { clip: 'run.001', loop: true, speed: 1.1, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'slash.001', loop: false, speed: 2.0, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'cast_a_spell.001', loop: false, speed: 1.5, fade: 0.06, startTime: 0.6, stripRootXZ: true },
      dodge: { clip: 'run.001', loop: false, speed: 1.55, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'chop.001', loop: false, speed: 1.1, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_01.001', loop: false, speed: 1.15, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'cast_a_spell.001', loop: false, speed: 1.0, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_01.001', loop: false, speed: 0.85, fade: 0.18 },
      dead: { clip: 'defeat_03.001', loop: false, speed: 1.0, fade: 0.1 },
    },
  },
  char_lubu: {
    assetId: 'char_lubu',
    file: 'boss_lubu.glb',
    roleZh: '吕布 · 关卡 Boss 及可玩飞将',
    baseScale: 1.35,
    defaultWeaponId: 'wpn_halberd',
    source: ASSET_SOURCES.char_lubu,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'idle.001', loop: true, fade: 0.16 },
      run: { clip: 'dive.001', loop: true, speed: 1.18, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'slash.001', loop: false, speed: 2.05, fade: 0.06, startTime: 1.25, stripRootXZ: true },
      attackHeavy: { clip: 'box_01.001', loop: false, speed: 1.35, fade: 0.06, stripRootXZ: true },
      dodge: { clip: 'turn.001', loop: false, speed: 1.45, fade: 0.06, stripRootXZ: true },
      jump: { clip: 'dive.001', loop: false, speed: 1.15, fade: 0.08, stripRootXZ: true },
      hurt: { clip: 'hit_to_body_01.001', loop: false, speed: 1.1, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'cast_a_spell.001', loop: false, speed: 1.05, fade: 0.1, stripRootXZ: true },
      victory: { clip: 'angry_01.001', loop: false, speed: 0.9, fade: 0.18 },
      taunt: { clip: 'wait.001', loop: false, speed: 1.0, fade: 0.15 },
    },
  },
  char_minion: {
    assetId: 'char_minion',
    file: 'minion_base.glb',
    roleZh: '通用小兵基模（刀/枪/盾/队长/旗手）',
    baseScale: 0.85,
    defaultWeaponId: 'wpn_short_sword',
    source: ASSET_SOURCES.char_minion,
    deliveryStatus: 'official-glb',
    animTree: {
      idle: { clip: 'idle', loop: true, fade: 0.16 },
      run: { clip: 'idle', loop: true, speed: 1.45, fade: 0.14, stripRootXZ: true },
      attackLight: { clip: 'chop', loop: false, speed: 1.2, fade: 0.08, stripRootXZ: true },
      attackHeavy: { clip: 'chop', loop: false, speed: 0.95, fade: 0.08, stripRootXZ: true },
      dodge: { clip: 'idle', loop: false, speed: 1.2, fade: 0.06 },
      jump: { clip: 'idle', loop: false, speed: 1.0, fade: 0.08 },
      hurt: { clip: 'hit_to_body_01', loop: false, speed: 1.2, fade: 0.06, stripRootXZ: true },
      musou: { clip: 'chop', loop: false, speed: 1.0, fade: 0.1 },
      victory: { clip: 'idle', loop: true, speed: 1.0, fade: 0.16 },
      dead: { clip: 'fall', loop: false, speed: 1.0, fade: 0.08, stripRootXZ: true },
    },
  },
};

export type DerivedTextureStyle =
  | 'huangzhong_elder'
  | 'caocao_wei'
  | 'xiahoudun_wei'
  | 'xiahouyuan_wei'
  | 'zhangliao_wei';

export interface DerivedUnitRecipe {
  id: string;
  labelZh: string;
  mesh: AssetId;
  /** Final visual scale relative to 1.00 standard height (Table 1 & Table 2). */
  scale: number;
  material: {
    tintHex?: number;
    emissiveHex?: number;
    metalnessAdd?: number;
    roughnessAdd?: number;
    textureStyle?: DerivedTextureStyle;
    /** Optional region tint description */
    region: string;
  };
  weaponId: WeaponId;
  weaponVariant?: 'default' | 'single-heavy' | 'short' | 'podao' | 'simplified';
  offhandWeaponId?: WeaponId;
  accessories: string[];
  animTree: string;
  kitId: string;
  deliveryStatus: 'official-glb' | 'official-derived';
}

export const DERIVED_UNIT_RECIPES: Record<string, DerivedUnitRecipe> = {
  liubei: {
    id: 'liubei',
    labelZh: '刘备（主角）',
    mesh: 'char_liubei',
    scale: 1.0,
    material: { region: '米白战袍与轻银胸甲原材质' },
    weaponId: 'wpn_dual_swords',
    accessories: ['liubei_hairband', 'dual_scabbard'],
    animTree: 'char_liubei',
    kitId: 'liubei',
    deliveryStatus: 'official-glb',
  },
  guanyu: {
    id: 'guanyu',
    labelZh: '关羽（主角）',
    mesh: 'char_guanyu',
    scale: 1.15,
    material: { region: '墨绿战袍与玄铁鳞甲原材质' },
    weaponId: 'wpn_guandao',
    accessories: [],
    animTree: 'char_guanyu',
    kitId: 'guanyu',
    deliveryStatus: 'official-glb',
  },
  zhangfei: {
    id: 'zhangfei',
    labelZh: '张飞（主角）',
    mesh: 'char_zhangfei',
    scale: 1.25,
    material: { region: '黑铁重鳞甲原材质' },
    weaponId: 'wpn_spear_snake',
    accessories: [],
    animTree: 'char_zhangfei',
    kitId: 'zhangfei',
    deliveryStatus: 'official-glb',
  },
  zhaoyun: {
    id: 'zhaoyun',
    labelZh: '赵云（主角）',
    mesh: 'char_zhaoyun',
    scale: 1.05,
    material: { region: '亮银鳞甲与浅蓝灰内衬原材质' },
    weaponId: 'wpn_spear_silver',
    accessories: ['zhaoyun_ribbons'],
    animTree: 'char_zhaoyun',
    kitId: 'zhaoyun',
    deliveryStatus: 'official-glb',
  },
  zhugeliang: {
    id: 'zhugeliang',
    labelZh: '诸葛亮（主角）',
    mesh: 'char_zhuge',
    scale: 1.0,
    material: { region: '青黑道袍与八卦背纹原材质' },
    weaponId: 'wpn_fan',
    accessories: ['zhuge_bagua_badge'],
    animTree: 'char_zhuge',
    kitId: 'zhugeliang',
    deliveryStatus: 'official-glb',
  },
  huangzhong: {
    id: 'huangzhong',
    labelZh: '黄忠（派生主角）',
    mesh: 'char_guanyu',
    scale: 1.1,
    material: {
      textureStyle: 'huangzhong_elder',
      metalnessAdd: 0.12,
      roughnessAdd: -0.05,
      region: '白须白发与暗黄战袍、鎏金甲饰',
    },
    weaponId: 'wpn_bow',
    accessories: ['huangzhong_helm', 'huangzhong_beard', 'quiver_back'],
    animTree: 'char_guanyu_bow',
    kitId: 'huangzhong',
    deliveryStatus: 'official-derived',
  },
  lubu: {
    id: 'lubu',
    labelZh: '吕布（Boss / 可玩）',
    mesh: 'char_lubu',
    scale: 1.35,
    material: { region: '黑金兽面铠与大红披风原材质' },
    weaponId: 'wpn_halberd',
    accessories: ['lubu_plumes'],
    animTree: 'char_lubu',
    kitId: 'lubu',
    deliveryStatus: 'official-glb',
  },
  caocao: {
    id: 'caocao',
    labelZh: '曹操（敌主帅）',
    mesh: 'char_liubei',
    scale: 1.05,
    material: {
      textureStyle: 'caocao_wei',
      metalnessAdd: 0.14,
      region: '魏国深紫玄黑战袍与暗金甲饰',
    },
    weaponId: 'wpn_dual_swords',
    weaponVariant: 'single-heavy',
    accessories: ['caocao_headscarf', 'single_scabbard'],
    animTree: 'char_liubei_single_sword_armor',
    kitId: 'caocao',
    deliveryStatus: 'official-derived',
  },
  xiahoudun: {
    id: 'xiahoudun',
    labelZh: '夏侯惇（魏先锋）',
    mesh: 'char_zhangfei',
    scale: 1.15,
    material: {
      textureStyle: 'xiahoudun_wei',
      metalnessAdd: 0.18,
      region: '独眼黑眼罩与魏国苍蓝重甲',
    },
    weaponId: 'wpn_guandao',
    weaponVariant: 'podao',
    accessories: ['xiahoudun_eyepatch'],
    animTree: 'char_zhangfei_vanguard',
    kitId: 'xiahoudun',
    deliveryStatus: 'official-derived',
  },
  xiahouyuan: {
    id: 'xiahouyuan',
    labelZh: '夏侯渊（定军山神射手）',
    mesh: 'char_guanyu',
    scale: 1.1,
    material: {
      textureStyle: 'xiahouyuan_wei',
      metalnessAdd: 0.16,
      region: '魏国蓝黑战甲与玄铁甲饰',
    },
    weaponId: 'wpn_bow',
    weaponVariant: 'single-heavy',
    accessories: ['wei_officer_helm'],
    animTree: 'char_guanyu_bow',
    kitId: 'xiahouyuan',
    deliveryStatus: 'official-derived',
  },
  zhangliao: {
    id: 'zhangliao',
    labelZh: '张辽（过关斩将 / 赤壁殿后）',
    mesh: 'char_zhaoyun',
    scale: 1.08,
    material: {
      textureStyle: 'zhangliao_wei',
      metalnessAdd: 0.14,
      region: '深蓝披肩与银灰重甲',
    },
    weaponId: 'wpn_guandao',
    accessories: ['zhangliao_mantle'],
    animTree: 'char_zhaoyun_polearm',
    kitId: 'zhangliao',
    deliveryStatus: 'official-derived',
  },
  minion_sword: {
    id: 'minion_sword',
    labelZh: '杂兵·刀兵',
    mesh: 'char_minion',
    scale: 0.85,
    material: { region: '默认粗布，按阵营实例调色' },
    weaponId: 'wpn_short_sword',
    accessories: [],
    animTree: 'char_minion',
    kitId: 'minion_sword',
    deliveryStatus: 'official-derived',
  },
  minion_spear: {
    id: 'minion_spear',
    labelZh: '杂兵·枪兵',
    mesh: 'char_minion',
    scale: 0.85,
    material: { region: '默认粗布，按阵营实例调色' },
    weaponId: 'wpn_spear_silver',
    weaponVariant: 'short',
    accessories: [],
    animTree: 'char_minion',
    kitId: 'minion_spear',
    deliveryStatus: 'official-derived',
  },
  minion_shield: {
    id: 'minion_shield',
    labelZh: '杂兵·盾兵',
    mesh: 'char_minion',
    scale: 0.9,
    material: { tintHex: 0x5c6470, metalnessAdd: 0.2, region: '深灰金属护胸' },
    weaponId: 'wpn_short_sword',
    offhandWeaponId: 'wpn_shield',
    accessories: ['minion_iron_helm'],
    animTree: 'char_minion_shield',
    kitId: 'minion_shield',
    deliveryStatus: 'official-derived',
  },
  minion_archer: {
    id: 'minion_archer',
    labelZh: '杂兵·弓兵',
    mesh: 'char_minion',
    scale: 0.85,
    material: { region: '轻甲弓手，背负圆柱箭筒' },
    weaponId: 'wpn_bow',
    weaponVariant: 'simplified',
    accessories: [],
    animTree: 'char_minion_archer',
    kitId: 'minion_archer',
    deliveryStatus: 'official-derived',
  },
  minion_captain: {
    id: 'minion_captain',
    labelZh: '据点队长',
    mesh: 'char_minion',
    scale: 1.2,
    material: { tintHex: 0x806a52, metalnessAdd: 0.32, roughnessAdd: -0.18, region: '高光反光金属护心镜胸甲' },
    weaponId: 'wpn_guandao',
    weaponVariant: 'simplified',
    accessories: ['captain_plume_helm', 'captain_mirror'],
    animTree: 'char_minion_captain',
    kitId: 'minion_captain',
    deliveryStatus: 'official-derived',
  },
};

export interface WeaponManifestEntry {
  weaponId: WeaponId;
  nameZh: string;
  primarySocket: 'hand_R' | 'hand_L';
  secondarySocket?: 'hand_L' | 'spine_back';
  twoHanded: boolean;
  holders: string[];
  /** Length from grip to tip (m) used for trail ribbons and tip alignment checks. */
  tipOffset: [number, number, number];
  offhandGripOffset?: [number, number, number];
}

export const WEAPON_MANIFEST: Record<WeaponId, WeaponManifestEntry> = {
  wpn_dual_swords: {
    weaponId: 'wpn_dual_swords',
    nameZh: '雌雄双股剑 / 倚天重剑',
    primarySocket: 'hand_R',
    secondarySocket: 'hand_L',
    twoHanded: false,
    holders: ['liubei', 'caocao'],
    tipOffset: [0, 0, 0.95],
  },
  wpn_guandao: {
    weaponId: 'wpn_guandao',
    nameZh: '青龙偃月刀 / 破阵朴刀 / 长柄大刀',
    primarySocket: 'hand_R',
    twoHanded: true,
    holders: ['guanyu', 'xiahoudun', 'xiahouyuan', 'zhangliao', 'minion_captain'],
    tipOffset: [0, 0, 2.07],
    offhandGripOffset: [0, 0, 0.38],
  },
  wpn_spear_snake: {
    weaponId: 'wpn_spear_snake',
    nameZh: '丈八蛇矛',
    primarySocket: 'hand_R',
    twoHanded: true,
    holders: ['zhangfei'],
    tipOffset: [0, 0, 2.0],
    offhandGripOffset: [0, 0, 0.4],
  },
  wpn_spear_silver: {
    weaponId: 'wpn_spear_silver',
    nameZh: '龙胆亮银枪 / 步兵短枪',
    primarySocket: 'hand_R',
    twoHanded: true,
    holders: ['zhaoyun', 'minion_spear'],
    tipOffset: [0, 0, 1.82],
    offhandGripOffset: [0, 0, 0.38],
  },
  wpn_fan: {
    weaponId: 'wpn_fan',
    nameZh: '白鹤羽扇',
    primarySocket: 'hand_R',
    twoHanded: false,
    holders: ['zhugeliang'],
    tipOffset: [0, 0.42, 0.04],
  },
  wpn_halberd: {
    weaponId: 'wpn_halberd',
    nameZh: '方天画戟',
    primarySocket: 'hand_R',
    twoHanded: true,
    holders: ['lubu', 'minion_captain'],
    tipOffset: [0, 0, 2.0],
    offhandGripOffset: [0, 0, 0.42],
  },
  wpn_bow: {
    weaponId: 'wpn_bow',
    nameZh: '麒麟烈日弓 / 复合战弓与箭筒',
    primarySocket: 'hand_L',
    secondarySocket: 'spine_back',
    twoHanded: true,
    holders: ['huangzhong', 'xiahouyuan', 'minion_archer'],
    tipOffset: [0, 0.72, -0.3],
  },
  wpn_short_sword: {
    weaponId: 'wpn_short_sword',
    nameZh: '步兵环首刀',
    primarySocket: 'hand_R',
    twoHanded: false,
    holders: ['minion_sword', 'minion_shield'],
    tipOffset: [0, 0, 0.72],
  },
  wpn_shield: {
    weaponId: 'wpn_shield',
    nameZh: '兽面木质方盾',
    primarySocket: 'hand_L',
    twoHanded: false,
    holders: ['minion_shield'],
    tipOffset: [0, 0, 0.28],
  },
};

/** Resolve which artist weapon GLB(s) should be preloaded for a given weapon + variant + offhand pair. */
export function getRequiredWeaponGlbs(
  weaponId: WeaponId,
  variant: 'default' | 'single-heavy' | 'short' | 'podao' | 'simplified' = 'default',
  offhandWeaponId?: WeaponId
): WeaponGlbId[] {
  const out: WeaponGlbId[] = [];
  const push = (id: WeaponGlbId) => {
    if (!out.includes(id)) out.push(id);
  };
  switch (weaponId) {
    case 'wpn_dual_swords':
      push('weapon_liubei');
      break;
    case 'wpn_guandao':
      push('weapon_guanyu');
      break;
    case 'wpn_spear_snake':
      push('weapon_zhangfei');
      break;
    case 'wpn_spear_silver':
      if (variant !== 'short') push('weapon_zhaoyun');
      break;
    case 'wpn_fan':
      push('weapon_zhuge');
      break;
    case 'wpn_halberd':
      push('weapon_lubu');
      break;
    case 'wpn_bow':
      if (variant !== 'simplified') {
        push('weapon_huangzhong');
        push('weapon_huangzhong02');
      }
      break;
    case 'wpn_shield':
      push('weapon_shield_minion');
      break;
    default:
      break;
  }
  if (offhandWeaponId === 'wpn_shield') {
    push('weapon_shield_minion');
  }
  return out;
}
