// 长坂坡 (Changban, 208 AD) — pure simulation map definition.
const RIVER_Z = -128;
const HW = 6;
const WELL = [15, 66];
const JS_H = 16;

const roll = (x, z) => 1.7 * Math.sin(x * 0.055 + 1.1) * Math.sin(z * 0.05 + 0.4) + 0.9 * Math.sin(x * 0.021 - z * 0.03);
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const H = (x, z) => smooth(-124, -96, z) * (1.8 + (z + 100) * 0.008 + roll(x, z) * (1 - smooth(4, 26, z)));

const HOUSES = [
  [-22, 30, 0, 9, 6, 1],
  [-35, 46, 1, 8, 6, 0],
  [-19, 53, 0, 7, 5, 1],
  [-31, 71, 0, 10, 6, 0],
  [-17, 86, 1, 7, 6, 1],
  [22, 32, 1, 8, 6, 0],
  [31, 50, 0, 9, 6, 1],
  [34, 79, 1, 8, 7, 1],
  [22, 91, 0, 7, 5, 0],
];
const foot = ([x, z, t, w, d]) => (t ? [x - d / 2, z - w / 2, x + d / 2, z + w / 2] : [x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
const WALLS = [
  [-42, 60, -27, 60.7],
  [-12.6, 62, -11.9, 75],
  [26, 60, 38, 60.7],
  [38.5, 36, 39.2, 46],
  [-28, 94, -20, 94.7],
  [9.4, 40, 10.1, 48],
];

export default {
  id: 'changban',
  name: { zh: '长坂坡', en: 'Changban' },
  grid: [-112, -206, 112, 232],
  pieces: [
    { id: 'south', rect: [-34, -176, 34, -126], h: 0, edge: 3, rise: 6 },
    { id: 'slopes', rect: [-54, -130, 54, 22], h: H, edge: 4, rise: 8 },
    { id: 'village', rect: [-46, 14, 46, 100], h: H, edge: 3, rise: 7 },
    {
      id: 'ramp',
      path: [
        [0, 97, 9, H(0, 97)],
        [2, 124, 8, 9.5],
        [0, 148, 9, JS_H],
      ],
      edge: 1.5,
      rise: 6,
    },
    { id: 'jingshan', ell: [0, 166, 28, 22], h: JS_H, edge: 2, rise: 22, drop: 172 },
  ],
  carve: [
    [-10, RIVER_Z - HW, -2.3, RIVER_Z + HW],
    [2.3, RIVER_Z - HW, 10, RIVER_Z + HW],
    ...WALLS,
  ],
  props: [...HOUSES.map(foot), [WELL[0] - 1.4, WELL[1] - 2.4, WELL[0] + 2.6, WELL[1] + 2.4], [-5, 170, 5, 177]],
  zones: [
    { id: 'grove', name: { zh: '长坂桥南', en: 'South of the Bridge' }, x: 0, z: -155, w: 64, d: 42 },
    { id: 'bridge', name: { zh: '长坂桥', en: 'Changban Bridge' }, x: 0, z: -115, w: 80, d: 30 },
    { id: 'slopes', name: { zh: '长坂', en: 'Changban Slopes' }, x: 0, z: -40, w: 108, d: 120 },
    { id: 'village', name: { zh: '当阳', en: 'Dangyang' }, x: 0, z: 58, w: 92, d: 76 },
    { id: 'jingshan', name: { zh: '景山', en: 'Mount Jing' }, x: 0, z: 164, r: 30 },
  ],
  route: [
    [0, -168],
    [0, -140],
    [0, -128],
    [0, -114],
    [-6, -84],
    [4, -52],
    [-4, -20],
    [2, 10],
    [0, 30],
    [5, 55],
    [4, 80],
    [1, 97],
    [2, 124],
    [0, 148],
    [0, 164],
  ],
  gates: {
    jingshan: { rect: [-10, 121.5, 12, 124.5], name: { zh: '景山栅', en: 'Mount Jing Barricade' }, kind: 'barricade', at: [2, 123, 0, 9] },
  },
  anchors: { bridge: [0, RIVER_Z], gan: [-30, -52], mizhu: [28, -18], well: WELL, cao: [0, 168] },
  spawn: { story: { x: 0, z: -121, yaw: 0, tilt: -0.06 }, free: { x: 0, z: -40, yaw: 0 } },
  water: {
    along: 'x',
    c: (x) => RIVER_Z + 7 * Math.sin(x * 0.04) * Math.min(1, (x / 22) ** 2),
    hw: HW,
    bed: [1.8, 0.45],
    fords: [[-4.4, 4.4, -1.3]],
    y: -0.2,
    stones: 24,
    tint: { deep: 0x17201c, shallow: 0x4e4a36, sun: [1, 0.62, 0.32] },
    bedHeight(x, z, h) {
      const wet = 1 - smooth(HW - 1, HW + 3, Math.abs(z - this.c(x)));
      return Math.abs(x) <= 12 && wet > 0 ? Math.min(h, -this.bed[0] * wet) : h;
    },
  },
  sky: {
    sunElev: 0.035,
    sunAz: -0.12,
    sunCore: [4.4, 2.9, 1.5],
    haze: 0x7c6a70,
    hazeWarm: 0xc27844,
    glow: 0xf09a5a,
    skyMid: 0x8a6e76,
    skyTop: 0x3a3452,
    hznSun: 0xff8a34,
    hznAway: 0xb87062,
  },
  fog: [30, 250],
  post: { sat: 1.18, exposure: 1.22, bloom: 0.4 },
  light: {
    hemi: [0x9a8494, 0x7a5040, 1.55],
    sun: [0xff9a58, 2.9],
    rim: [0xff7a38, 1.3],
    dir: [-0.3, 0.55, 0.78],
    fire: 0xff7a30,
    fill: [-400, -390, 0.9],
  },
  castle: null,
  landmarks: {
    riverZ: RIVER_Z,
    hw: HW,
    well: WELL,
    jsH: JS_H,
    houses: HOUSES,
    walls: WALLS,
  },
  terrain: {
    pave: () => -0.3,
    bare: (x, z) => (z > 18 && z < 98 && Math.abs(x) < 44) || Math.hypot(x, z - 166) < 16,
    rock: (h, x, z) => h - 3.5 - Math.max(0, z - 96) * 0.5,
    cliff: { rock: 0x7a5e4e, dark: 0x4c3a34, top: 0x86684e, moss: 0x5a5638, grassy: 0x74703c },
    mountains: { peakA: -0.05, peak: 24 },
  },
  fires: [
    [-28, -74, 1.2],
    [30, -34, 1.3],
    [-22, -2, 1.1],
    [36, -90, 1.0],
    [-42, -26, 1.2],
    [22, 8, 1.0],
  ],
  lightSites: [
    [-3.4, 1.9, -116.5, 30, 11],
    [3.4, 1.9, -116.5, 30, 11],
    [0, 1.9, -141, 24, 10],
    [-28, 2.2, -74, 28, 11],
    [30, 2.2, -34, 30, 11],
    [-22, 2.2, -2, 26, 10],
    [-22, 3, 30, 34, 13],
    [31, 3, 50, 32, 12],
    [-17, 3, 86, 30, 12],
    [11, 1.9, 63, 24, 10],
    [-6, 1.9, 160, 30, 12],
    [6, 1.9, 160, 30, 12],
  ],
  hq: [0, 168],
};
