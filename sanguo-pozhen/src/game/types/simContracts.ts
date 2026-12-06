// Strict structural TypeScript contracts for the pure-JS simulation layer (`src/game/sim/*`)
// and binary GLB chunk metadata, eliminating `any` escapes across render/world/session code.

export interface SimArmyPalette {
  foe?: { ui?: string; glyph?: string; flag?: string; ink?: string; name?: { zh?: string; en?: string } };
  ally?: { ui?: string; glyph?: string; flag?: string; ink?: string; name?: { zh?: string; en?: string } };
}

export interface SimCrowdState {
  T: number;
  N: number;
  grunts: number;
  st: Uint8Array | Int8Array | number[];
  x: Float32Array | Float64Array | number[];
  y: Float32Array | Float64Array | number[];
  z: Float32Array | Float64Array | number[];
  vx?: Float32Array | Float64Array | number[];
  vy?: Float32Array | Float64Array | number[];
  vz?: Float32Array | Float64Array | number[];
  yaw: Float32Array | Float64Array | number[];
  rx: Float32Array | Float64Array | number[];
  type: Uint8Array | number[];
  kind: Uint8Array | number[];
  wind: Uint8Array | number[];
  feint: Uint8Array | number[];
  boss: Uint8Array | number[];
  stT: Float32Array | Float64Array | number[];
  phase: Float32Array | Float64Array | number[];
  flash: Float32Array | Float64Array | number[];
  hp: Float32Array | Float64Array | number[];
  hpMax: Float32Array | Float64Array | number[];
  maxHp?: Float32Array | Float64Array | number[];
  guard?: Float32Array | Float64Array | number[];
  shieldBlockF?: Float32Array | Float64Array | Uint8Array | number[];
  offName: Array<{ zh?: string; en?: string; seal?: string } | undefined>;
  reset(): void;
  step(): void;
}

export interface SimHeroState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: string;
  move?: string | null;
  moveSeq?: number;
  speed?: number;
  dead?: boolean;
  hp: number;
  hpMax: number;
  maxHp?: number;
  musou: number;
  musouMax: number;
  maxMusou?: number;
  combo: number;
  comboT: number;
  kos: number;
  dmgTaken?: number;
  char?: { id?: string; name?: { zh?: string; en?: string }; accent?: string };
  reset(opts: Record<string, unknown>): void;
  step(input: unknown): void;
}

export interface SimActorAttackInfo {
  A: { id?: string; shape?: string; w?: number; len?: number; r?: number };
  def?: { shape?: string; w?: number; len?: number; r?: number };
  state?: string;
  t: number;
  w: number;
  a: number;
  x: number;
  z: number;
  yaw: number;
  tx: number;
  tz: number;
  phase?: string;
  t0?: number;
  wind?: number;
}

export interface SimActorRecord {
  key: string;
  x: number;
  y: number;
  z: number;
  tx?: number;
  tz?: number;
  yaw: number;
  state: string;
  move?: string | null;
  moveT?: number;
  moveSeq?: number;
  speed?: number;
  dead?: boolean;
  hp: number;
  hpMax: number;
  maxHp?: number;
  poise: number;
  poiseMax: number;
  guard?: number;
  guardMax?: number;
  side?: string;
  role?: string;
  isFoe?: boolean;
  seal?: string;
  flash?: number;
  wind?: number;
  atk?: SimActorAttackInfo | null;
  name?: { zh?: string; en?: string };
  title?: { zh?: string; en?: string };
  char?: { id?: string; name?: { zh?: string; en?: string } };
}

export interface SimActorsState {
  list: SimActorRecord[];
  get(key: string): SimActorRecord | undefined;
  foe(a: SimActorRecord): boolean;
  reset(): void;
  step(): void;
}

export interface SimPickupItem {
  x: number;
  y: number;
  z: number;
  t: number;
  big?: boolean;
  kind?: string;
  type?: string;
  life?: number;
}

export interface SimCameraShot {
  id?: number;
  from?: [number, number, number];
  at?: [number, number, number];
  pos?: [number, number, number];
  look?: [number, number, number];
  yaw: number;
  height: number;
  dist: number;
  pitch: number;
  side: number;
  fov: number;
}

export interface SimProjectilePool {
  N: number;
  st: Uint8Array | number[];
  x: Float32Array | Float64Array | number[];
  y: Float32Array | Float64Array | number[];
  z: Float32Array | Float64Array | number[];
  vx: Float32Array | Float64Array | number[];
  vy: Float32Array | Float64Array | number[];
  vz: Float32Array | Float64Array | number[];
  big?: Uint8Array | number[];
}

export interface SimWaveItem {
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  r?: number;
  scale?: number;
  t: number;
  life: number;
  maxLife?: number;
}

export interface SimGameState {
  frame: number;
  dt?: number;
  mode: string;
  diff: { id: string; rankMax?: string; [key: string]: unknown };
  timeScale?: number;
  army?: SimArmyPalette;
  hero: SimHeroState;
  crowd: SimCrowdState;
  actors: SimActorsState;
  cam: {
    yaw: number;
    tilt: number;
    target?: SimActorRecord | null;
    reset(yaw: number): void;
    step(g: SimGameState, input: unknown): void;
  };
  combat: {
    reset(): void;
    step(): void;
    archerShot?(i: number): void;
  };
  pickups: {
    list?: SimPickupItem[];
    reset(): void;
    step(): void;
  };
  musou: {
    active?: boolean;
    t?: number;
    aim?: { active?: boolean; d?: number; x?: number; y?: number; z?: number } | null;
    proj?: SimProjectilePool;
    waves?: SimWaveItem[];
    ready(): boolean;
    aimCharge?: () => number;
    shot?: () => SimCameraShot | null;
    aimShot?: () => SimCameraShot | null;
    reset(): void;
    step(): void;
  };
  story: {
    active?: boolean;
    title?: { zh?: string; en?: string };
    objective?: string | { zh?: string; en?: string };
    target?: { x: number; z: number; label?: string; [key: string]: unknown } | null;
    defend?: {
      name?: { zh?: string; en?: string };
      f: number;
      hp: number;
      hpMax: number;
      x?: number;
      z?: number;
    } | null;
    timer?: { left: number; total?: number; label?: string } | null;
    timerLeft?: number | null;
    morale?: number;
    banner?: string | null;
    reset(opts: Record<string, unknown>): void;
    step(): void;
  };
}

export interface SimMapGateDef {
  rect: number[];
  kind: 'doors' | 'barricade';
  at?: number[];
  name?: { zh?: string; en?: string };
}

export interface SimMapWaterDef {
  along?: 'x' | 'z';
  y?: number;
  hw?: number;
  bedHeight?: (x: number, z: number, y: number) => number;
  c?: (a: number) => number;
  tint?: { deep?: number; shallow?: number; foam?: number };
}

export interface SimMapZoneDef {
  id: string;
  x: number;
  z: number;
  r?: number;
  w?: number;
  d?: number;
  name?: { zh?: string; en?: string };
}

export interface SimMapLandmarks {
  wallH: number;
  wallT: number;
  wallZ: number;
  gateW: number;
  gateH: number;
  gateX: number;
  foreH: number;
  towerW: number;
  towerH: number;
  towerD: number;
  towerX: number;
  riverZ: number;
  houses?: Array<[number, number, boolean, number, number]>;
  walls?: Array<[number, number, number, number]>;
  well: [number, number];
  jsH: number;
  altar: [number, number];
  altarH: number;
  wy: number;
  shore: (z: number) => number;
  campH: number;
  summitH: number;
  [key: string]: unknown;
}

export interface SimMapPieceDef {
  id?: string;
  rect?: [number, number, number, number];
  ell?: [number, number, number, number];
  path?: Array<[number, number, number, number]>;
  h?: number | ((x: number, z: number) => number);
  edge?: number;
  rise?: number;
  drop?: number;
}

export interface SimMapDef {
  id: string;
  name?: { zh?: string; en?: string };
  grid: [number, number, number, number];
  pieces?: SimMapPieceDef[];
  route: Array<[number, number]>;
  zones: SimMapZoneDef[];
  gates?: Record<string, SimMapGateDef>;
  water?: SimMapWaterDef | null;
  fog?: [number, number];
  fires?: Array<[number, number, number?]>;
  light?: {
    hemi?: [number, number, number];
    sun?: [number, number];
    rim?: [number, number];
  };
  sky?: {
    skyTop?: number;
    skyMid?: number;
    hznSun?: number;
    hazeWarm?: number;
    haze?: number;
    sunAz?: number;
    top?: number;
    mid?: number;
    bot?: number;
    horizon?: number;
    fog?: number;
    fogNear?: number;
    fogFar?: number;
    sun?: number;
    sunI?: number;
    sunInt?: number;
    hemi?: [number, number, number];
    ambient?: number;
  };
  terrain?: {
    low?: number;
    high?: number;
    road?: number;
    pave?: (x: number, z: number) => number;
    bare?: (x: number, z: number) => number;
    ground?: { a?: number; b?: number; road?: number };
    cliff?: { light?: number; dark?: number; base?: number; rock?: number; top?: number; moss?: number; grassy?: number };
    rock?: (y: number, x: number, z: number) => number;
    tree?: { trunk?: number; leaf?: number; leaves?: number; density?: number };
    trees?: number | (() => number);
    rocks?: (y: number, x: number, z: number) => number;
  };
  landmarks?: SimMapLandmarks;
  props?: number[][];
  anchors?: Record<string, [number, number]>;
  [key: string]: unknown;
}

export interface GlbImageEntry {
  bufferView?: number;
  mimeType?: string;
}

export interface GlbBufferViewEntry {
  byteOffset?: number;
  byteLength: number;
}

export interface GlbSamplerEntry {
  magFilter?: number;
  minFilter?: number;
  wrapS?: number;
  wrapT?: number;
}

export interface GlbMaterialEntry {
  name?: string;
  pbrMetallicRoughness?: {
    baseColorTexture?: { index: number };
    metallicRoughnessTexture?: { index: number };
  };
  normalTexture?: { index: number };
  emissiveTexture?: { index: number };
  occlusionTexture?: { index: number };
}

export interface GlbJsonManifest {
  images?: GlbImageEntry[];
  bufferViews?: GlbBufferViewEntry[];
  textures?: Array<{ source?: number; sampler?: number }>;
  samplers?: GlbSamplerEntry[];
  materials?: GlbMaterialEntry[];
}
