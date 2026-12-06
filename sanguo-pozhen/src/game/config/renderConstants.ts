// Shared rendering & simulation constants (removes cross-layer magic imports like HUD_TAG_R).

export const FIXED_DT = 1 / 60;
export const MAX_SIM_STEPS_PER_FRAME = 4;
export const MAX_FRAME_DT = 0.1;
export const HUD_SNAPSHOT_HZ = 10;

export const CROWD_GRUNT_SLOTS = 300;
export const CROWD_OFFICER_SLOTS = 6;
export const CROWD_ALLY_SLOTS = 40;

/** Distance (m) within which officer world-space HP tags remain visible. */
export const HUD_TAG_R = 26;

/** Reference height (m) for 1.00x standard hero scale (feet to crown, excluding helmet plumes/weapons). */
export const STANDARD_HERO_HEIGHT_M = 1.78;

/** Target scales from Section 2.2 Table 1 & Table 2 (relative to standard 1.00x). */
export const VISUAL_SCALE_TABLE: Record<string, number> = {
  liubei: 1.0,
  guanyu: 1.15,
  zhangfei: 1.25,
  zhaoyun: 1.05,
  zhugeliang: 1.0,
  huangzhong: 1.1,
  lubu: 1.35,
  caocao: 1.05,
  xiahoudun: 1.15,
  xiahouyuan: 1.1,
  zhangliao: 1.08,
  minion_sword: 0.85,
  minion_spear: 0.85,
  minion_shield: 0.9,
  minion_archer: 0.85,
  minion_captain: 1.2,
  minion_bearer: 0.88,
  minion_officer: 1.12,
};

/** Max offline single-file HTML size in decimal bytes (20 MB, synced with scripts/dist-artifact.mjs). */
export const MAX_SINGLE_HTML_BYTES = 20_000_000;
