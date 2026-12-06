// 虎牢关 (Hulao Gate, 190 AD) — pure simulation map definition (smooth 3D rendering lives in src/game/world/WorldRenderer.ts).
const WALL_Z = 136;
const WALL_T = 10;
const FORE_H = 5;
const WALL_H = 13;
const GATE_W = 7.6;
const GATE_H = 7.2;
const TOWER_X = 14;
const TOWER_W = 9.4;
const TOWER_D = 11;
const TOWER_H = 20;

export default {
  id: 'hulao',
  name: { zh: '虎牢关', en: 'Hulao Gate' },
  grid: [-120, -206, 120, 232],
  pieces: [
    { id: 'camp', rect: [-32, -176, 32, -126], h: 0, rise: 6 },
    { id: 'plain', rect: [-56, -128, 56, -34], h: 0, edge: 2, rise: 12 },
    {
      id: 'gorge',
      path: [
        [0, -44, 26, 0],
        [-5, -18, 19, 0.6],
        [4, 8, 14.5, 1.6],
        [1, 32, 11, 2.6],
        [3, 50, 8.5, 3.6],
        [2, 62, 7.5, 4.3],
        [0, 78, 12, FORE_H],
      ],
      edge: 1,
      rise: 36,
    },
    { id: 'fore', rect: [-34, 72, 34, 134], h: FORE_H, edge: 2.5, rise: 24 },
    { id: 'gateway', rect: [-GATE_W / 2, 128, GATE_W / 2, 148], h: FORE_H, rise: 3 },
    { id: 'yard', rect: [-16, 146, 16, 170], h: FORE_H, edge: 1.5, rise: 16 },
  ],
  carve: [
    [-33, -129.5, -9, -125.5],
    [9, -129.5, 33, -125.5],
    [-56, -47.5, -12, -44.5],
    [12, -47.5, 56, -44.5],
  ],
  props: [
    [-76, WALL_Z, -GATE_W / 2 - 0.3, WALL_Z + WALL_T + 0.5],
    [GATE_W / 2 + 0.3, WALL_Z, 76, WALL_Z + WALL_T + 0.5],
    [-TOWER_X - TOWER_W / 2, WALL_Z - 6.4, -TOWER_X + TOWER_W / 2, WALL_Z],
    [TOWER_X - TOWER_W / 2, WALL_Z - 6.4, TOWER_X + TOWER_W / 2, WALL_Z],
    [-32.6, WALL_Z - 3, -27.4, WALL_Z],
    [27.4, WALL_Z - 3, 32.6, WALL_Z],
    [-18.5, -44, -13.5, -39.5],
    [13.5, -44, 18.5, -39.5],
    [-8, -172, 8, -161],
  ],
  zones: [
    { id: 'camp', name: { zh: '联军本阵', en: 'Coalition Camp' }, x: 0, z: -151, w: 64, d: 50 },
    { id: 'plain', name: { zh: '汜水关前', en: 'Before Sishui' }, x: 0, z: -81, w: 112, d: 94 },
    { id: 'gorge', name: { zh: '峡谷', en: 'The Gorge' }, x: 0, z: 22, w: 56, d: 112 },
    { id: 'fore', name: { zh: '关前', en: 'Gate Forecourt' }, x: 0, z: 106, w: 68, d: 56 },
    { id: 'yard', name: { zh: '虎牢关', en: 'Hulao Gate' }, x: 0, z: 158, w: 32, d: 24 },
  ],
  route: [
    [0, -168],
    [0, -126],
    [0, -90],
    [0, -46],
    [-5, -18],
    [4, 8],
    [1, 32],
    [3, 50],
    [2, 62],
    [0, 80],
    [0, 110],
    [0, WALL_Z],
    [0, 160],
  ],
  gates: {
    gorge: { rect: [-12, 58.5, 16, 61.5], name: { zh: '峡谷栅', en: 'Gorge Barricade' }, kind: 'barricade', at: [2, 60, 0, 9.5] },
    hulao: { rect: [-7, WALL_Z - 2, 7, WALL_Z + 2], name: { zh: '虎牢关门', en: 'Hulao Gate' }, kind: 'doors' },
  },
  anchors: { hulao: [0, WALL_Z], wine: [-10, -148], outworks: [0, -46] },
  spawn: { story: { x: 0, z: -137, yaw: 0, tilt: -0.07 }, free: { x: 0, z: -86, yaw: 0 } },
  water: null,
  sky: {
    sunElev: 1.0,
    sunAz: Math.PI - 0.55,
    sunCore: [5.2, 5.0, 4.6],
    haze: 0xc2bfb4,
    hazeWarm: 0xd6c7a6,
    glow: 0xfff4e0,
    skyMid: 0xa8bccc,
    skyTop: 0x4f7fb4,
    hznSun: 0xe8dcc0,
    hznAway: 0xd4cdb8,
  },
  fog: [60, 420],
  light: {
    hemi: [0xbcd0ea, 0xa88a60, 1.45],
    sun: [0xfff2dc, 3.1],
    rim: [0xfff0dc, 0.5],
    dir: [0.34, 0.86, -0.38],
    fire: 0xff9a4a,
    key: [-10, -150],
    fill: null,
  },
  post: { exposure: 1.08, sat: 1.1, bloom: 0.35 },
  castle: null,
  landmarks: {
    wallZ: WALL_Z,
    wallT: WALL_T,
    foreH: FORE_H,
    wallH: WALL_H,
    gateW: GATE_W,
    gateH: GATE_H,
    towerX: TOWER_X,
    towerW: TOWER_W,
    towerD: TOWER_D,
    towerH: TOWER_H,
  },
  terrain: {
    pave: (x, z) =>
      (Math.hypot(x, z + 146) < 12 ? 0.6 : 0) + (z > 112 && z < 150 && Math.abs(x) < 14 ? 0.55 : 0),
    bare: (x, z) => (z < -124 && Math.abs(x) < 32) || z > 70,
    rock: (h, x, z) => h - (z < -40 ? 0 : Math.min(FORE_H, (z + 40) / 23)) - 2,
    cliff: { rock: 0xb4916a, dark: 0x7c5a3e, top: 0x8a7454, moss: 0x6a6a3a, grassy: 0x8a8448 },
    mountains: { peakA: 0.05, peak: 30 },
  },
  fires: [
    [-34, -104, 1.1],
    [36, -76, 1.2],
    [-30, -58, 1.0],
    [22, -6, 1.1],
    [-14, 26, 1.0],
    [-20, 96, 1.3],
    [22, 112, 1.2],
  ],
  lightSites: [
    [-8.2, 1.9, -148, 24, 9],
    [-11, 1.9, -46, 24, 10],
    [11, 1.9, -46, 24, 10],
    [-2, 2.2, 60.5, 30, 11],
    [6, 2.2, 60, 26, 10],
    [-7.5, 1.9, WALL_Z - 5, 28, 11],
    [7.5, 1.9, WALL_Z - 5, 28, 11],
    [-20, 2.2, 96, 22, 10],
    [22, 2.2, 112, 22, 10],
  ],
  hq: [0, 150],
  minimap: {
    walls: [
      [-76, WALL_Z, -GATE_W / 2, WALL_Z + WALL_T],
      [GATE_W / 2, WALL_Z, 76, WALL_Z + WALL_T],
    ],
  },
};
