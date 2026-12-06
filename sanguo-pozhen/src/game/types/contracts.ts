// Cross-layer TypeScript contracts shared across Vue UI, Pinia store, BattleRuntime, BattleSession, and Renderers.

export type GameMode = 'story' | 'trial' | 'free';
export type DifficultyId = 'easy' | 'normal' | 'hard' | 'chaos';
export type CharacterId = 'liubei' | 'guanyu' | 'zhangfei' | 'zhaoyun' | 'zhugeliang' | 'huangzhong' | 'lubu';
export type NpcId = 'caocao' | 'xiahoudun' | 'zhangliao' | 'xiahouyuan';
export type MapId = 'hulao' | 'changban' | 'chibi' | 'dingjun';
export type TrialId = 'slay' | 'hold' | 'gauntlet';
export type StageId = MapId | TrialId;
export type QualityTier = 'low' | 'medium' | 'high';
export type Locale = 'zh' | 'en';
export type OrientationMode = 'auto' | 'landscape' | 'portrait';

export type AssetId =
  | 'char_liubei'
  | 'char_guanyu'
  | 'char_zhangfei'
  | 'char_zhaoyun'
  | 'char_zhuge'
  | 'char_lubu'
  | 'char_minion';

export type WeaponId =
  | 'wpn_dual_swords'
  | 'wpn_guandao'
  | 'wpn_spear_snake'
  | 'wpn_spear_silver'
  | 'wpn_fan'
  | 'wpn_halberd'
  | 'wpn_bow'
  | 'wpn_short_sword'
  | 'wpn_shield';

export type WeaponGlbId =
  | 'weapon_liubei'
  | 'weapon_guanyu'
  | 'weapon_zhangfei'
  | 'weapon_zhaoyun'
  | 'weapon_zhuge'
  | 'weapon_lubu'
  | 'weapon_huangzhong'
  | 'weapon_huangzhong02'
  | 'weapon_shield_minion';

export type ScreenPhase =
  | 'title'
  | 'mode'
  | 'select'
  | 'loading'
  | 'prologue'
  | 'battle'
  | 'paused'
  | 'result'
  | 'records';

export type AssetSource =
  | { kind: 'local-url'; path: string; byteLength: number }
  | { kind: 'inline'; readBytes: () => Promise<ArrayBuffer>; byteLength: number };

export interface ButtonState {
  attack: boolean;
  charge: boolean;
  jump: boolean;
  dodge: boolean;
  musou: boolean;
  target: boolean;
}

export interface InputFrame {
  mx: number;
  my: number;
  orbit: number;
  tilt: number;
  pressed: ButtonState;
  held: ButtonState;
  released: ButtonState;
}

export interface BattleStartRequest {
  mode: GameMode;
  charId: CharacterId;
  stageId: StageId;
  mapId?: MapId;
  difficulty: DifficultyId;
  seed?: number;
  skipPrologue?: boolean;
  table2Mechanics?: boolean;
  /** Dev/test-only: never persists official progress records when true */
  isTestAssist?: boolean;
}

export type DialogueFactionId = 'shu' | 'wei' | 'wu' | 'han' | 'dong' | 'lubu';

export interface DialogueLine {
  who: string;
  whoEn?: string;
  zh: string;
  en: string;
  speakerKey?: string;
  seal?: string;
  factionId?: DialogueFactionId;
  factionZh?: string;
  factionEn?: string;
}

export interface BossHudInfo {
  key: string;
  nameZh: string;
  nameEn: string;
  seal: string;
  sealEn?: string;
  hp: number;
  hpMax: number;
  poiseRatio: number;
  warning: boolean;
  engaged: boolean;
}

export interface ThreatIndicator {
  angleDeg: number;
  severity: 'yellow' | 'red';
  offscreen: boolean;
}

export interface MinimapZone {
  id: string;
  x: number;
  z: number;
  owner: 'ally' | 'foe' | 'contested';
}

export interface GuardTargetHud {
  labelZh: string;
  labelEn: string;
  hp: number;
  hpMax: number;
}

export interface HudSnapshot {
  sessionId: number;
  frame: number;
  timeSec: number;
  timerLeftSec: number | null;
  charId: CharacterId;
  mode: GameMode;
  stageId: StageId;
  mapId: MapId;
  difficulty: DifficultyId;
  hp: number;
  hpMax: number;
  musou: number;
  musouMax: number;
  musouReady: boolean;
  musouActive: boolean;
  kos: number;
  combo: number;
  comboTimer: number;
  moveId: string | null;
  aiming: boolean;
  aimCharge: number;
  heroX: number;
  heroZ: number;
  heroYaw: number;
  camYaw: number;
  zoneZh: string;
  zoneEn: string;
  objectiveZh: string;
  objectiveEn: string;
  objectiveProgress: string;
  targetPos: [number, number] | null;
  boss: BossHudInfo | null;
  bossPos: [number, number] | null;
  hurtFlash: boolean;
  guardTarget: GuardTargetHud | null;
  aliveFoes: number;
  aliveAllies: number;
  totalSlots: number;
  visibleFoes: number;
  dialogue: DialogueLine | null;
  announcement: { zh: string; en: string } | null;
  musouCutIn: {
    active: boolean;
    sub: string;
    subEn?: string;
    seal: string;
    nameZh: string;
    nameEn?: string;
    copy: [string, string];
  } | null;
  enemyWarning: boolean;
  threats: ThreatIndicator[];
  minimapZones: MinimapZone[];
  clashPoint: [number, number] | null;
  fps: number;
  drawCalls: number;
}

export interface BattleResultSummary {
  sessionId: number;
  win: boolean;
  reasonZh: string;
  reasonEn: string;
  mode: GameMode;
  stageId: StageId;
  charId: CharacterId;
  difficulty: DifficultyId;
  rank: 'S' | 'A' | 'B' | 'C' | null;
  timeSec: number;
  kos: number;
  maxCombo: number;
  damageTaken: number;
  eligibleForSave: boolean;
  saved: boolean;
  freshRank: boolean;
  freshTime: boolean;
  freshKos: boolean;
  unlocks: Array<{ id: string; zh: string; en: string }>;
}

export type BattleEvent =
  | { type: 'loading'; sessionId: number; progress: number; stage: string; stageEn?: string }
  | { type: 'loading-error'; sessionId: number; assetId?: string; message: string }
  | {
      type: 'prologue';
      sessionId: number;
      stageId: StageId;
      charId: CharacterId;
      titleZh: string;
      titleEn: string;
      lines: string[];
      linesEn?: string[];
      mapId: MapId;
    }
  | { type: 'ready'; sessionId: number }
  | { type: 'paused'; sessionId: number; paused: boolean }
  | { type: 'objective'; sessionId: number; zh: string; en: string }
  | { type: 'dialogue'; sessionId: number; line: DialogueLine | null }
  | { type: 'result'; sessionId: number; summary: BattleResultSummary }
  | { type: 'context-lost'; message: string }
  | { type: 'context-restored' };

export function createEmptyInputFrame(): InputFrame {
  return {
    mx: 0,
    my: 0,
    orbit: 0,
    tilt: 0,
    pressed: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
    held: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
    released: { attack: false, charge: false, jump: false, dodge: false, musou: false, target: false },
  };
}
