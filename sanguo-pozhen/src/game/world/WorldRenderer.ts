// True 3D PBR Battlefield Renderer for all 4 Three Kingdoms maps:
// Hulao Gate (虎牢关), Changban (长坂坡), Red Cliffs (赤壁), and Mount Dingjun (定军山).
// Uses procedural albedo + tangent-space normal + roughness PBR maps tiled at physical metre scale,
// beveled masonry/timber/clay-tile architecture, animated ripple water, multi-layer ember/flame/smoke fires,
// and instanced 3D rocks, trees & barricades synced with simulation terrain & story set-pieces.
import * as THREE from 'three';
import { ground, GATES, openWater, TERRAIN, walkIn, WATER } from '../sim/world/map.js';
import { MAPS } from '../sim/world/maps/index.js';
import { pbrTextures } from './ProceduralPbrTextures';
import type { MapId } from '../types/contracts';
import type { QualityPreset } from '../config/qualityConfig';
import type { SimMapDef } from '../types/simContracts';

interface DynamicGateVisual {
  id: string;
  kind: 'doors' | 'barricade';
  group: THREE.Group;
  doorL?: THREE.Object3D;
  doorR?: THREE.Object3D;
  openProgress: number;
}

interface FireEmitter {
  group: THREE.Group;
  flameA: THREE.Mesh;
  flameB: THREE.Mesh;
  smoke: THREE.Mesh;
  baseY: number;
  phase: number;
  baseScale: number;
  active: boolean;
}

/** Scale box UVs by world face dimensions so masonry/timber/tile textures repeat cleanly at physical metre scale. */
function makeWorldTiledBox(w: number, h: number, d: number, tileSize = 3.2): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv');
  const norm = geo.getAttribute('normal');
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    let su = w / tileSize;
    let sv = h / tileSize;
    if (nx > 0.5) {
      su = d / tileSize;
      sv = h / tileSize;
    } else if (ny > 0.5) {
      su = w / tileSize;
      sv = d / tileSize;
    }
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geo;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class WorldRenderer {
  readonly root = new THREE.Group();
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly rimLight: THREE.DirectionalLight;

  private mapRoot = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private waterMesh: THREE.Mesh | null = null;
  private waterNormalTex: THREE.Texture | null = null;
  private waterBaseY = -0.2;
  private dynamicGates: DynamicGateVisual[] = [];
  private fireEmitters: FireEmitter[] = [];
  private animatedBanners: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  // Map-specific story set-piece handles
  private bridgeMiddleSpan: THREE.Object3D | null = null;
  private bridgeCollapsed = false;
  private wellWall: THREE.Object3D | null = null;
  private wellCollapsed = false;
  private chibiFleetFires: FireEmitter[] = [];
  private chibiForestFires: FireEmitter[] = [];
  private chibiWindEast = false;
  private chibiIgnited = false;
  private chibiBurnTimer = 0;

  private disposables: Array<{ dispose(): void }> = [];
  private time = 0;

  constructor(scene: THREE.Scene, quality: QualityPreset) {
    this.root.name = 'world_renderer';
    this.root.add(this.mapRoot);

    this.hemiLight = new THREE.HemisphereLight(0xbed4f5, 0x5c4a38, 1.15);
    this.sunLight = new THREE.DirectionalLight(0xffe4c2, 2.35);
    this.sunLight.castShadow = quality.shadows;
    this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 115;
    const r = quality.shadowRange;
    this.sunLight.shadow.camera.left = -r;
    this.sunLight.shadow.camera.right = r;
    this.sunLight.shadow.camera.top = r;
    this.sunLight.shadow.camera.bottom = -r;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.shadow.radius = 2.2;
    this.sunLight.shadow.intensity = 0.72;

    // Hero-tracking cool rim light to carve armor silhouette cleanly against battlefield crowd & earth
    this.rimLight = new THREE.DirectionalLight(0x94c6ff, 1.05);
    this.rimLight.position.set(-22, 16, -26);

    // Smooth atmospheric gradient sky dome with subtle warm sun-side glow
    const skyGeo = new THREE.SphereGeometry(520, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x304875) },
        uMid: { value: new THREE.Color(0x7c86a4) },
        uHorizon: { value: new THREE.Color(0xd2a880) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(vWorldPos.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.22, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.frustumCulled = false;

    this.root.add(this.hemiLight, this.sunLight, this.sunLight.target, this.rimLight, this.rimLight.target, this.skyMesh);
    scene.add(this.root);
  }

  applyQuality(quality: QualityPreset): void {
    this.sunLight.castShadow = quality.shadows;
    if (this.sunLight.shadow.mapSize.x !== quality.shadowMapSize) {
      this.sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    const r = quality.shadowRange;
    this.sunLight.shadow.camera.left = -r;
    this.sunLight.shadow.camera.right = r;
    this.sunLight.shadow.camera.top = r;
    this.sunLight.shadow.camera.bottom = -r;
    this.sunLight.shadow.camera.updateProjectionMatrix();
  }

  private makeStoneMat(colorHex = 0xc8beb0, roughness = 0.88): THREE.MeshStandardMaterial {
    const tex = pbrTextures.stone;
    return this.track(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: tex.roughnessMap,
        roughness,
        metalness: 0.06,
      })
    );
  }

  private makeTimberMat(colorHex = 0xb89678, roughness = 0.82): THREE.MeshStandardMaterial {
    const tex = pbrTextures.timber;
    return this.track(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughnessMap: tex.roughnessMap,
        roughness,
        metalness: 0.08,
      })
    );
  }

  private makeTileMat(colorHex = 0xbec6d2, roughness = 0.72): THREE.MeshStandardMaterial {
    const tex = pbrTextures.roofTiles;
    return this.track(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.6, 1.6),
        roughnessMap: tex.roughnessMap,
        roughness,
        metalness: 0.16,
      })
    );
  }

  private makeIronMat(colorHex = 0x525a68): THREE.MeshStandardMaterial {
    const tex = pbrTextures.forgedSteel;
    return this.track(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: tex.roughnessMap,
        roughness: 0.42,
        metalness: 0.76,
      })
    );
  }

  loadMap(scene: THREE.Scene, mapId: MapId): void {
    this.clearCurrentMap();
    const def = (MAPS[mapId] || MAPS.changban) as unknown as SimMapDef;

    // 1. Lighting, fog, and sky palette calibrated per chapter (grounded cinematic tone, never washed-out orange)
    const sky = def.sky || {};
    const skyUniforms = (this.skyMesh.material as THREE.ShaderMaterial).uniforms;
    skyUniforms.uTop.value.setHex(sky.skyTop ?? 0x304875);
    skyUniforms.uMid.value.setHex(sky.skyMid ?? 0x7c86a4);
    skyUniforms.uHorizon.value.setHex(sky.hznSun ?? sky.hazeWarm ?? 0xc89e78);

    const fogColor = new THREE.Color(sky.haze ?? 0x868a9e);
    scene.background = fogColor;
    const [, fogFar] = def.fog || [36, 280];
    // Keep distant fortresses (e.g. Hulao Gate & Sishui Pass) clearly readable instead of buried in soup fog
    const fogDensity =
      mapId === 'hulao'
        ? 0.0021
        : Math.max(0.0026, Math.min(0.0052, 0.96 / Math.max(175, fogFar)));
    scene.fog = new THREE.FogExp2(fogColor, fogDensity);

    const lt = def.light || {};
    if (lt.hemi) {
      this.hemiLight.color.setHex(lt.hemi[0]);
      this.hemiLight.groundColor.setHex(lt.hemi[1]);
      this.hemiLight.intensity = Math.max(1.05, Math.min(1.45, lt.hemi[2] * 1.75));
    }
    if (lt.sun) {
      this.sunLight.color.setHex(lt.sun[0]);
      this.sunLight.intensity = Math.max(2.15, Math.min(2.65, lt.sun[1] * 2.0));
    }
    if (lt.rim) {
      this.rimLight.color.setHex(lt.rim[0]).lerp(new THREE.Color(0x9ac8ff), 0.4);
      this.rimLight.intensity = Math.max(1.0, Math.min(1.35, lt.rim[1] * 1.65));
    }

    // 2. Build continuous PBR normal-mapped terrain mesh from TERRAIN grid
    this.buildTerrain(def);

    // 3. Build animated PBR ripple river / water surface if map has WATER
    if (WATER) {
      this.buildWater(def);
    }

    // 4. Build dynamic gate doors & barricades synced to sim GATES
    this.buildGates(def);

    // 5. Build battlefield-specific PBR 3D architecture & landmarks
    if (mapId === 'hulao') this.buildHulaoLandmarks(def);
    else if (mapId === 'changban') this.buildChangbanLandmarks(def);
    else if (mapId === 'chibi') this.buildChibiLandmarks(def);
    else if (mapId === 'dingjun') this.buildDingjunLandmarks(def);

    // 6. Build 3D battlefield rocks, trees, barricades, ember/flame fires & sculpted horizon ridges
    this.buildBattlefieldProps(mapId, def);
    this.buildFires(def);
    this.buildHorizonRidges(def);
  }

  private track<T extends { dispose(): void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  private buildTerrain(def: SimMapDef): void {
    const T = TERRAIN as {
      nx: number;
      nz: number;
      x0: number;
      z0: number;
      step?: number;
      cell?: number;
      own?: Uint8Array;
      in?: Float32Array;
    } | null;
    if (!T) return;
    const cellSize = T.step ?? T.cell ?? 2;
    // Full 1:1 grid sampling (step=1, 2m) so visual ground matches simulation ground(x,z) to the millimetre!
    const step = 1;
    const cols = Math.floor((T.nx - 1) / step) + 1;
    const rows = Math.floor((T.nz - 1) / step) + 1;
    const vCount = cols * rows;
    const pos = new Float32Array(vCount * 3);
    const colors = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);

    const cliff = def.terrain?.cliff || {
      rock: 0x625a52,
      dark: 0x3e3a38,
      top: 0x746652,
      moss: 0x4c5838,
      grassy: 0x58643c,
    };
    // Natural earthy desaturated ground tones so PBR soil normal/roughness & shadows pop realistically
    const cGrass = new THREE.Color(cliff.grassy ?? 0x56623a).lerp(new THREE.Color(0x4b5734), 0.35);
    const cDirt = new THREE.Color(cliff.top ?? 0x76654e).lerp(new THREE.Color(0x6b5c48), 0.35);
    const cRock = new THREE.Color(cliff.rock ?? 0x645b54).lerp(new THREE.Color(0x524c48), 0.25);
    const cCliffDark = new THREE.Color(cliff.dark ?? 0x3e3a38);
    const cStone = new THREE.Color(0x888076);
    const cMud = new THREE.Color(0x3a342c);
    const tmp = new THREE.Color();

    const paveFn = def.terrain?.pave || (() => 0);
    const bareFn = def.terrain?.bare || (() => false);
    const rockFn = def.terrain?.rock || ((h: number) => h - 5);
    const bedHeight = def.water?.bedHeight;
    const pieces = def.pieces || [];

    const smooth01 = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };

    let ptr = 0;
    for (let rz = 0; rz < rows; rz++) {
      const iz = Math.min(T.nz - 1, rz * step);
      const z = T.z0 + iz * cellSize;
      for (let rx = 0; rx < cols; rx++) {
        const ix = Math.min(T.nx - 1, rx * step);
        const x = T.x0 + ix * cellSize;
        const gridIdx = ix + iz * T.nx;
        const wIn = T.in ? T.in[gridIdx] : walkIn(x, z);
        const ownIdx = T.own ? T.own[gridIdx] : 0;
        const ownerPiece = pieces[ownIdx];

        let y = ground(x, z);
        if (bedHeight) {
          y = bedHeight.call(def.water, x, z, y);
        }

        // Sculpt authentic 3D gorge walls, mountain ridges & pass embankments outside walkable corridor
        // using each piece's authored `rise` (while keeping walkable ground 100% exact & open water unraised).
        let cliffBlend = 0;
        const isWaterCell = openWater(x, z);
        if (wIn < -0.55 && !isWaterCell) {
          const pieceRise = typeof ownerPiece?.rise === 'number' ? ownerPiece.rise : 8;
          // Respect piece `drop` cliffside (e.g. north face of summit / south drop of altar) so cliffs drop naturally
          const dropZ = typeof ownerPiece?.drop === 'number' ? ownerPiece.drop : null;
          const isDropSide =
            dropZ !== null &&
            ((def.id === 'chibi' && z < dropZ + 2) ||
              ((def.id === 'changban' || def.id === 'dingjun') && z > dropZ));

          if (isDropSide) {
            const dropFactor = smooth01(0.55, 14, -wIn);
            y -= dropFactor * Math.min(8, pieceRise * 0.45);
            cliffBlend = dropFactor * 0.85;
          } else if (pieceRise > 0.5) {
            // Do not raise huge walls right over authored fortress/palisade thin carve gaps inside the corridor
            const isInnerGateCarve =
              (def.id === 'hulao' &&
                ((Math.abs(z + 127.5) < 5 && Math.abs(x) < 34) ||
                  (Math.abs(z + 46) < 5 && Math.abs(x) < 56) ||
                  (z > 132 && z < 150 && Math.abs(x) < 38))) ||
              (def.id === 'chibi' && Math.abs(z + 42) < 5 && x > 0 && x < 62) ||
              (def.id === 'dingjun' && Math.abs(z + 119.5) < 5 && Math.abs(x) < 26);

            if (!isInnerGateCarve) {
              const outDist = -wIn - 0.55;
              const ramp = smooth01(0, 15, outDist);
              const crag =
                0.76 +
                0.24 * Math.sin(x * 0.085 + z * 0.065) * Math.cos(x * 0.045 - z * 0.095) +
                0.12 * Math.sin(x * 0.21 - z * 0.19);
              y += pieceRise * ramp * crag;
              cliffBlend = Math.min(1, smooth01(0, 7.5, outDist));
            }
          }
        }

        if (!Number.isFinite(y)) y = 0;
        pos[ptr * 3] = x;
        pos[ptr * 3 + 1] = y;
        pos[ptr * 3 + 2] = z;
        // World-space metre tiling (1 repeat per 6.5m) for crisp soil grit & gravel
        uvs[ptr * 2] = x / 6.5;
        uvs[ptr * 2 + 1] = z / 6.5;

        const pave = paveFn(x, z);
        const bare = bareFn(x, z);
        const rockness = rockFn(y, x, z);
        const macro = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.07) * Math.cos(x * 0.04 - z * 0.09);
        const detail = 0.5 + 0.5 * Math.sin(x * 0.27 - z * 0.23);

        tmp.copy(cGrass).lerp(cDirt, bare ? 0.82 : 0.28 + macro * 0.28);
        tmp.multiplyScalar(0.88 + detail * 0.16);
        if (pave > 0.08) tmp.lerp(cStone, Math.min(0.85, pave));
        if (rockness > 1.0) tmp.lerp(cRock, Math.min(0.88, (rockness - 1.0) * 0.14));
        if (cliffBlend > 0.05) {
          tmp.lerp(cRock, cliffBlend * 0.65);
          tmp.lerp(cCliffDark, cliffBlend * 0.35 * (0.6 + 0.4 * detail));
        }
        if (isWaterCell && y < -0.22) tmp.lerp(cMud, 0.82);

        colors[ptr * 3] = tmp.r;
        colors[ptr * 3 + 1] = tmp.g;
        colors[ptr * 3 + 2] = tmp.b;
        ptr++;
      }
    }

    const indices: number[] = [];
    for (let rz = 0; rz < rows - 1; rz++) {
      for (let rx = 0; rx < cols - 1; rx++) {
        const a = rz * cols + rx;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const gTex = pbrTextures.ground;
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: gTex.map,
        normalMap: gTex.normalMap,
        normalScale: new THREE.Vector2(1.08, 1.08),
        roughnessMap: gTex.roughnessMap,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.mapRoot.add(mesh);
  }

  /**
   * Build a tightly conformed river ribbon or Yangtze shoreline mesh strictly restricted to the authored
   * WATER channel/shoreline — NEVER flooding dry battlefield valleys or submerging soldiers on land!
   */
  private buildWater(def: SimMapDef): void {
    const W = def.water;
    if (!W) return;
    const tint = W.tint || { deep: 0x16242b, shallow: 0x3b4d48 };
    const [gx0, gz0, gx1, gz1] = def.grid;
    const hw = W.hw ?? 5;
    this.waterBaseY = W.y ?? -0.2;

    const geo = this.track(new THREE.BufferGeometry());
    const pos: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    if (W.along === 'z') {
      // Red Cliffs Yangtze River: conforms tightly to western shore curve x = W.c(z) - hw - 1.5 extending east
      const zMin = gz0 - 40;
      const zMax = gz1 + 40;
      const segZ = 72;
      const segX = 12;
      const riverSpan = hw * 2 + 160;
      for (let iz = 0; iz <= segZ; iz++) {
        const vz = iz / segZ;
        const z = THREE.MathUtils.lerp(zMin, zMax, vz);
        const center = typeof W.c === 'function' ? W.c(z) : 120;
        const xWest = center - hw - 1.5;
        for (let ix = 0; ix <= segX; ix++) {
          const vx = ix / segX;
          const x = xWest + vx * riverSpan;
          pos.push(x, 0, z);
          uvs.push(x / 18, z / 18);
        }
      }
      const stride = segX + 1;
      for (let iz = 0; iz < segZ; iz++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iz * stride + ix;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    } else {
      // Changban River & Han River (Mount Dingjun): curved river ribbon strictly bounded to ±(hw + 2.4m)
      const xMin = gx0 - 28;
      const xMax = gx1 + 28;
      const segX = 68;
      const segCross = 6;
      const bandHalf = hw + 2.4;
      for (let ix = 0; ix <= segX; ix++) {
        const ux = ix / segX;
        const x = THREE.MathUtils.lerp(xMin, xMax, ux);
        const centerZ = typeof W.c === 'function' ? W.c(x) : -100;
        for (let ic = 0; ic <= segCross; ic++) {
          const vc = ic / segCross;
          const z = centerZ + (vc * 2 - 1) * bandHalf;
          pos.push(x, 0, z);
          uvs.push(x / 14, z / 14);
        }
      }
      const stride = segCross + 1;
      for (let ix = 0; ix < segX; ix++) {
        for (let ic = 0; ic < segCross; ic++) {
          const a = ix * stride + ic;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const wNorm = pbrTextures.waterNormal;
    this.waterNormalTex = wNorm;
    const mat = this.track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(tint.deep).lerp(new THREE.Color(tint.shallow), 0.35),
        normalMap: wNorm,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.14,
        metalness: 0.34,
        envMapIntensity: 1.35,
        transparent: true,
        opacity: 0.88,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = this.waterBaseY;
    mesh.receiveShadow = true;
    this.waterMesh = mesh;
    this.mapRoot.add(mesh);
  }

  private buildGates(def: SimMapDef): void {
    const woodMat = this.makeTimberMat(0xa68468, 0.84);
    const ironMat = this.makeIronMat(0x3a404c);
    const redDoorMat = this.makeTimberMat(0x9a362c, 0.64);
    const studGeo = this.track(new THREE.SphereGeometry(0.08, 6, 6));

    for (const [id, gDef] of Object.entries(def.gates || {}) as Array<[string, { rect: number[]; kind: 'doors' | 'barricade'; at?: number[] }]>) {
      const group = new THREE.Group();
      const [x0, z0, x1, z1] = gDef.rect;
      const cx = gDef.at ? gDef.at[0] : (x0 + x1) * 0.5;
      const cz = gDef.at ? gDef.at[1] : (z0 + z1) * 0.5;
      const rotY = gDef.at ? gDef.at[2] || 0 : 0;
      const width = gDef.at ? gDef.at[3] || Math.abs(x1 - x0) : Math.max(4, Math.abs(x1 - x0));
      const gy = ground(cx, cz);
      group.position.set(cx, gy, cz);
      group.rotation.y = rotY;

      if (gDef.kind === 'doors') {
        const halfW = Math.min(4.2, width * 0.5);
        const doorH = 6.2;
        const doorGeo = this.track(makeWorldTiledBox(halfW, doorH, 0.48, 2.4));
        const bandGeo = this.track(new THREE.BoxGeometry(halfW * 0.96, 0.24, 0.54));

        const buildLeaf = (side: -1 | 1) => {
          const pivot = new THREE.Group();
          pivot.position.set(side * halfW, 0, 0);
          const leaf = new THREE.Mesh(doorGeo, redDoorMat);
          leaf.position.set(-side * halfW * 0.5, doorH * 0.5, 0);
          leaf.castShadow = true;
          leaf.receiveShadow = true;
          pivot.add(leaf);
          // Instanced iron reinforcement straps & bronze door studs (2 draw calls instead of 12 per door leaf)
          const bandInst = this.track(new THREE.InstancedMesh(bandGeo, ironMat, 3));
          const bm = new THREE.Matrix4();
          const ys = [1.2, 3.1, 5.0];
          for (let bi = 0; bi < ys.length; bi++) {
            bm.makeTranslation(-side * halfW * 0.5, ys[bi], 0);
            bandInst.setMatrixAt(bi, bm);
          }
          bandInst.instanceMatrix.needsUpdate = true;
          pivot.add(bandInst);

          const studInst = this.track(new THREE.InstancedMesh(studGeo, ironMat, 9));
          let si = 0;
          for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
              bm.makeTranslation(-side * (0.65 + (c * (halfW - 1.3)) / 2), 1.8 + r * 1.4, 0.25);
              studInst.setMatrixAt(si++, bm);
            }
          }
          studInst.instanceMatrix.needsUpdate = true;
          pivot.add(studInst);
          return pivot;
        };

        const pivotL = buildLeaf(-1);
        const pivotR = buildLeaf(1);
        group.add(pivotL, pivotR);
        this.mapRoot.add(group);
        this.dynamicGates.push({ id, kind: 'doors', group, doorL: pivotL, doorR: pivotR, openProgress: 0 });
      } else {
        const count = Math.max(5, Math.floor(width / 1.05));
        const stakeGeo = this.track(new THREE.CylinderGeometry(0.06, 0.16, 2.9, 7));
        for (let i = 0; i < count; i++) {
          const sx = (i / (count - 1) - 0.5) * width;
          const stake = new THREE.Mesh(stakeGeo, woodMat);
          stake.position.set(sx, 1.25, 0);
          stake.rotation.x = -0.32;
          stake.castShadow = true;
          stake.receiveShadow = true;
          group.add(stake);
        }
        const beam = new THREE.Mesh(this.track(makeWorldTiledBox(width + 0.8, 0.3, 0.3, 2.0)), ironMat);
        beam.position.set(0, 1.25, 0);
        beam.castShadow = true;
        group.add(beam);
        this.mapRoot.add(group);
        this.dynamicGates.push({ id, kind: 'barricade', group, openProgress: 0 });
      }
    }
  }

  /** Build authentic Chinese tiered hip-and-gable roof with tiled PBR normal depth + wooden ridge beam & eaves. */
  private addPagodaRoof(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    tileMat: THREE.Material,
    trimMat: THREE.Material
  ): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // Eave fascia trim collar
    const eaveGeo = this.track(makeWorldTiledBox(w * 1.04, 0.34, d * 1.04, 2.5));
    const eave = new THREE.Mesh(eaveGeo, trimMat);
    eave.position.y = 0.14;
    eave.castShadow = true;
    eave.receiveShadow = true;
    g.add(eave);

    // Fluted tiled pyramid roof with scaled tile UVs
    const roofGeo = this.track(new THREE.ConeGeometry(Math.max(w, d) * 0.76, h, 4));
    roofGeo.rotateY(Math.PI / 4);
    const uv = roofGeo.getAttribute('uv');
    const rep = Math.max(2, Math.round(Math.max(w, d) / 3.2));
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * Math.max(1.5, h / 1.8));
    }
    uv.needsUpdate = true;

    const roof = new THREE.Mesh(roofGeo, tileMat);
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = h * 0.5 + 0.22;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Top ridge ornament beam (屋脊)
    const ridgeGeo = this.track(new THREE.BoxGeometry(w * 0.42, 0.34, 0.32));
    const ridge = new THREE.Mesh(ridgeGeo, trimMat);
    ridge.position.y = h + 0.16;
    ridge.castShadow = true;
    g.add(ridge);

    parent.add(g);
  }

  /** Add stone battlements (垛口 merlons) along a fortress curtain wall for authentic 3D silhouette. */
  private addBattlements(
    x0: number,
    x1: number,
    topY: number,
    z: number,
    stoneMat: THREE.Material
  ): void {
    const span = Math.abs(x1 - x0);
    const count = Math.max(2, Math.floor(span / 2.8));
    const merlonGeo = this.track(makeWorldTiledBox(1.45, 1.35, 0.85, 2.0));
    const batch = this.track(new THREE.InstancedMesh(merlonGeo, stoneMat, count));
    batch.castShadow = true;
    batch.receiveShadow = true;
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const mx = THREE.MathUtils.lerp(x0 + 1.0, x1 - 1.0, count > 1 ? i / (count - 1) : 0.5);
      m.makeTranslation(mx, topY + 0.67, z);
      batch.setMatrixAt(i, m);
    }
    batch.instanceMatrix.needsUpdate = true;
    this.mapRoot.add(batch);
  }

  /** Procedural brocade war-banner texture with authentic gold border & calligraphy character. */
  private makeBannerTexture(char: string, bgHex: string, borderHex: string, inkHex: string): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 256;
    const ctx = cv.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 128, 256);
      // Subtle silk weave lines
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      for (let y = 0; y < 256; y += 8) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y);
        ctx.stroke();
      }
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 7;
      ctx.strokeRect(8, 8, 112, 240);
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, 96, 224);
      ctx.fillStyle = inkHex;
      ctx.font = 'bold 82px "KaiTi","STKaiti","Noto Serif SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(char, 64, 128);
    }
    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  /** Procedural lacquered fortress plaque texture (e.g. 「虎牢关」「汜水关」「定军山寨」). */
  private makePlaqueTexture(title: string): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 160;
    const ctx = cv.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 160);
      grad.addColorStop(0, '#1e1612');
      grad.addColorStop(0.5, '#120d0a');
      grad.addColorStop(1, '#1c1410');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 160);
      ctx.strokeStyle = '#d4a64a';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 492, 140);
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 22, 468, 116);
      ctx.fillStyle = '#f2c96b';
      ctx.font = 'bold 86px "KaiTi","STKaiti","Noto Serif SC",serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
      ctx.fillText(title, 256, 84);
    }
    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private addFortressPlaque(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    title: string,
    rotY = Math.PI
  ): void {
    const tex = this.makePlaqueTexture(title);
    const frontMat = this.track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.42,
        metalness: 0.25,
      })
    );
    const frameMat = this.makeTimberMat(0x522618, 0.72);
    const plaque = new THREE.Mesh(this.track(new THREE.BoxGeometry(w, h, 0.28)), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      frontMat,
      frontMat,
    ]);
    plaque.position.set(x, y, z);
    plaque.rotation.y = rotY;
    plaque.castShadow = true;
    parent.add(plaque);
  }

  private addWarBanner(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    bannerMat: THREE.Material,
    poleMat: THREE.Material,
    goldMat: THREE.Material,
    poleH = 7.2,
    scale = 1.0
  ): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.08 * scale, 0.11 * scale, poleH, 7)), poleMat);
    pole.position.y = poleH * 0.5;
    pole.castShadow = true;
    const finial = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.16 * scale, 0.52 * scale, 6)), goldMat);
    finial.position.y = poleH + 0.24 * scale;
    const arm = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.045 * scale, 0.045 * scale, 1.85 * scale, 6)), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(0.9 * scale, poleH - 0.35 * scale, 0);

    const clothGeo = this.track(new THREE.PlaneGeometry(1.65 * scale, 3.3 * scale, 4, 8));
    clothGeo.translate(0.84 * scale, -1.65 * scale, 0);
    const cloth = new THREE.Mesh(clothGeo, bannerMat);
    cloth.position.set(0.06 * scale, poleH - 0.38 * scale, 0);
    cloth.castShadow = true;
    this.animatedBanners.push({ mesh: cloth, phase: x * 0.19 + z * 0.13 });

    grp.add(pole, finial, arm, cloth);
    parent.add(grp);
  }

  /** Build continuous heavy timber palisade wall with sharpened log stakes & iron crossbeams. */
  private addPalisadeWall(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    height: number,
    woodMat: THREE.Material,
    ironMat: THREE.Material
  ): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.8) return;
    const count = Math.max(3, Math.floor(len / 0.72));
    const stakeGeo = this.track(new THREE.CylinderGeometry(0.16, 0.28, height, 6));
    const batch = this.track(new THREE.InstancedMesh(stakeGeo, woodMat, count));
    batch.castShadow = true;
    batch.receiveShadow = true;
    const m = new THREE.Matrix4();
    const ang = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      const sy = ground(sx, sz);
      m.makeTranslation(sx, sy + height * 0.45, sz);
      batch.setMatrixAt(i, m);
    }
    batch.instanceMatrix.needsUpdate = true;
    this.mapRoot.add(batch);

    const midX = (x0 + x1) * 0.5;
    const midZ = (z0 + z1) * 0.5;
    const midY = ground(midX, midZ);
    for (const hFrac of [0.32, 0.68]) {
      const beam = new THREE.Mesh(this.track(makeWorldTiledBox(len, 0.26, 0.34, 2.5)), ironMat);
      beam.position.set(midX, midY + height * hFrac, midZ);
      beam.rotation.y = -ang;
      beam.castShadow = true;
      this.mapRoot.add(beam);
    }
  }

  /** Build a 3D bronze fortress brazier pillar with live animated flame cluster. */
  private addBrazierPillar(x: number, y: number, z: number, bronzeMat: THREE.Material, scale = 1.0): void {
    const stand = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.45 * scale, 0.65 * scale, 1.35 * scale, 8)), bronzeMat);
    stand.position.set(x, y + 0.67 * scale, z);
    stand.castShadow = true;
    const bowl = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.88 * scale, 0.42 * scale, 0.58 * scale, 10)), bronzeMat);
    bowl.position.set(x, y + 1.55 * scale, z);
    bowl.castShadow = true;
    this.mapRoot.add(stand, bowl);
    const fire = this.createFireCluster(x, y + 1.72 * scale, z, 0.92 * scale, true, x * 0.23 + z * 0.17);
    this.mapRoot.add(fire.group);
    this.fireEmitters.push(fire);
  }

  /** Build authentic battlefield cheval-de-frise (拒马鹿角) barricade flank prop. */
  private addChevalDeFrise(x: number, z: number, rotY: number, woodMat: THREE.Material, ironMat: THREE.Material): void {
    const gy = ground(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    g.rotation.y = rotY;
    const spine = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.11, 0.12, 3.6, 7)), woodMat);
    spine.rotation.z = Math.PI / 2;
    spine.position.y = 0.85;
    spine.castShadow = true;
    g.add(spine);
    const spikeGeo = this.track(new THREE.CylinderGeometry(0.03, 0.08, 2.25, 6));
    for (let i = -2; i <= 2; i++) {
      for (const tilt of [-0.62, 0.62]) {
        const sp = new THREE.Mesh(spikeGeo, i === 0 ? ironMat : woodMat);
        sp.position.set(i * 0.72, 0.9, 0);
        sp.rotation.x = tilt;
        sp.castShadow = true;
        g.add(sp);
      }
    }
    this.mapRoot.add(g);
  }

  private buildHulaoLandmarks(def: SimMapDef): void {
    const L = def.landmarks;
    if (!L) return;
    const stoneMat = this.makeStoneMat(0xc4b196, 0.86);
    const darkStoneMat = this.makeStoneMat(0x8e7e6c, 0.9);
    const timberMat = this.makeTimberMat(0x8a3a2a, 0.72);
    const darkWoodMat = this.makeTimberMat(0x5c3c28, 0.84);
    const tileMat = this.makeTileMat(0x8e9aa8, 0.66);
    const ironMat = this.makeIronMat(0x3a404c);
    const bronzeMat = this.makeIronMat(0x6e5432);
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.34, metalness: 0.84 })
    );
    const tentMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x928264,
        map: pbrTextures.ground.map,
        normalMap: pbrTextures.ground.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.88,
      })
    );
    const dongBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('董', '#1f1c24', '#d8a648', '#f2cf74'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    const lubuBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('吕', '#6a1216', '#e6bd5a', '#f8dc82'),
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const hanBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('汉', '#8b1e1c', '#e2b655', '#fae4a2'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );

    // =========================================================================
    // 1. GRAND HULAO GATE FORTRESS (虎牢关主关城楼, z = 136)
    // =========================================================================
    const sideW = 72;
    const wallGeo = this.track(makeWorldTiledBox(sideW, L.wallH, L.wallT, 3.6));
    const wallCenterZ = L.wallZ + L.wallT * 0.5;
    for (const sx of [-1, 1]) {
      const wx = sx * (L.gateW * 0.5 + sideW * 0.5);
      const wall = new THREE.Mesh(wallGeo, stoneMat);
      wall.position.set(wx, L.foreH + L.wallH * 0.5, wallCenterZ);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.mapRoot.add(wall);
      this.addBattlements(wx - sideW * 0.5, wx + sideW * 0.5, L.foreH + L.wallH, L.wallZ + 0.6, stoneMat);
      this.addBattlements(wx - sideW * 0.5, wx + sideW * 0.5, L.foreH + L.wallH, L.wallZ + L.wallT - 0.6, stoneMat);
    }
    const lintel = new THREE.Mesh(
      this.track(makeWorldTiledBox(L.gateW + 2.4, L.wallH - L.gateH, L.wallT, 3.2)),
      stoneMat
    );
    lintel.position.set(0, L.foreH + L.gateH + (L.wallH - L.gateH) * 0.5, wallCenterZ);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    this.mapRoot.add(lintel);

    // Three-tier grand Hulao Gatehouse Pavilion + golden 「虎牢关」 plaque + war banners
    const pavBaseY = L.foreH + L.wallH;
    const hall = new THREE.Mesh(this.track(makeWorldTiledBox(20, 6.8, 9.6, 2.8)), timberMat);
    hall.position.set(0, pavBaseY + 3.4, wallCenterZ);
    hall.castShadow = true;
    hall.receiveShadow = true;
    this.mapRoot.add(hall);
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.36, 0.4, 6.8, 8));
    for (const px of [-9.2, -4.6, 4.6, 9.2]) {
      const p = new THREE.Mesh(pillarGeo, timberMat);
      p.position.set(px, pavBaseY + 3.4, wallCenterZ - 5.0);
      p.castShadow = true;
      this.mapRoot.add(p);
    }
    this.addPagodaRoof(this.mapRoot, 0, pavBaseY + 6.8, wallCenterZ, 24.5, 13.5, 4.6, tileMat, timberMat);
    const upperHall = new THREE.Mesh(this.track(makeWorldTiledBox(13.5, 4.2, 6.8, 2.4)), timberMat);
    upperHall.position.set(0, pavBaseY + 10.6, wallCenterZ);
    upperHall.castShadow = true;
    this.mapRoot.add(upperHall);
    this.addPagodaRoof(this.mapRoot, 0, pavBaseY + 12.6, wallCenterZ, 17.5, 10.2, 3.8, tileMat, timberMat);
    // Iconic 「虎牢关」 golden fortress plaque facing south (-Z) toward approaching armies
    this.addFortressPlaque(this.mapRoot, 0, pavBaseY + 5.2, L.wallZ - 0.35, 6.6, 2.1, '虎 牢 关', Math.PI);

    // Four protruding stone watchtowers (inner pair x=±14 + outer bastion pair x=±30, aligned with props)
    const towerGeo = this.track(makeWorldTiledBox(L.towerW, L.towerH, L.towerD, 3.4));
    for (const sx of [-1, 1]) {
      const tx = sx * L.towerX;
      const tz = L.wallZ - 1.5;
      const tower = new THREE.Mesh(towerGeo, stoneMat);
      tower.position.set(tx, L.foreH + L.towerH * 0.5, tz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      this.mapRoot.add(tower);
      this.addPagodaRoof(this.mapRoot, tx, L.foreH + L.towerH, tz, L.towerW + 4.2, L.towerD + 4.2, 4.0, tileMat, timberMat);
      this.addWarBanner(this.mapRoot, tx, L.foreH + L.towerH + 0.2, tz - L.towerD * 0.42, lubuBannerMat, darkWoodMat, goldMat, 7.6, 1.15);
      this.addBrazierPillar(sx * 7.6, L.foreH, L.wallZ - 4.8, bronzeMat, 1.15);

      // Outer flank bastion towers at x = ±30
      const ox = sx * 30;
      const oz = L.wallZ - 1.2;
      const oTower = new THREE.Mesh(this.track(makeWorldTiledBox(5.4, L.wallH + 4.5, 5.4, 3.0)), darkStoneMat);
      oTower.position.set(ox, L.foreH + (L.wallH + 4.5) * 0.5, oz);
      oTower.castShadow = true;
      oTower.receiveShadow = true;
      this.mapRoot.add(oTower);
      this.addPagodaRoof(this.mapRoot, ox, L.foreH + L.wallH + 4.5, oz, 8.2, 8.2, 3.0, tileMat, timberMat);
      this.addWarBanner(this.mapRoot, ox, L.foreH + L.wallH + 4.6, oz - 2.2, dongBannerMat, darkWoodMat, goldMat, 6.4, 1.0);
    }

    // =========================================================================
    // 2. SISHUI PASS FORWARD FORTIFICATION & GATEHOUSE (汜水关前城楼, z = -46)
    // Positioned directly 40m ahead of Free-Battle & Plain spawn (z=-86) matching sim carve/props!
    // =========================================================================
    const outZ = -46;
    const outY = ground(0, outZ);
    const outWallH = 8.6;
    const outWallT = 4.2;
    const outGapHalf = 12.2;
    const outWingW = 46;
    for (const sx of [-1, 1]) {
      const wx = sx * (outGapHalf + outWingW * 0.5);
      const wing = new THREE.Mesh(this.track(makeWorldTiledBox(outWingW, outWallH, outWallT, 3.2)), stoneMat);
      wing.position.set(wx, outY + outWallH * 0.5, outZ);
      wing.castShadow = true;
      wing.receiveShadow = true;
      this.mapRoot.add(wing);
      this.addBattlements(wx - outWingW * 0.5, wx + outWingW * 0.5, outY + outWallH, outZ - outWallT * 0.42, stoneMat);

      // Flanking stone watchtowers matching props [-18.5,-44,-13.5,-39.5] & [13.5,-44,18.5,-39.5]
      const tx = sx * 16.0;
      const tz = -42.0;
      const tH = 13.8;
      const tower = new THREE.Mesh(this.track(makeWorldTiledBox(5.2, tH, 5.2, 2.8)), darkStoneMat);
      tower.position.set(tx, outY + tH * 0.5, tz);
      tower.castShadow = true;
      tower.receiveShadow = true;
      this.mapRoot.add(tower);
      this.addPagodaRoof(this.mapRoot, tx, outY + tH, tz, 8.2, 8.2, 3.2, tileMat, timberMat);
      this.addWarBanner(this.mapRoot, tx, outY + tH + 0.1, tz - 2.3, dongBannerMat, darkWoodMat, goldMat, 6.8, 1.05);
      this.addBrazierPillar(sx * 11.2, outY, outZ - 3.6, bronzeMat, 1.05);
      // Battlefield flank barricades framing the pass approach (outside main combat lane)
      this.addChevalDeFrise(sx * 24, -64, sx * 0.25, darkWoodMat, ironMat);
      this.addChevalDeFrise(sx * 31, -78, sx * -0.18, darkWoodMat, ironMat);
    }
    // High vaulted timber gatehouse bridge spanning x ∈ [-12.2, 12.2] with 7.4m clear headroom (zero obstruction)
    const outArch = new THREE.Mesh(this.track(makeWorldTiledBox(outGapHalf * 2 + 2.4, 2.6, outWallT + 0.8, 2.8)), stoneMat);
    outArch.position.set(0, outY + 8.1, outZ);
    outArch.castShadow = true;
    outArch.receiveShadow = true;
    const outHall = new THREE.Mesh(this.track(makeWorldTiledBox(16.5, 4.4, 6.2, 2.6)), timberMat);
    outHall.position.set(0, outY + 11.5, outZ);
    outHall.castShadow = true;
    this.mapRoot.add(outArch, outHall);
    this.addPagodaRoof(this.mapRoot, 0, outY + 13.7, outZ, 20.5, 9.6, 3.8, tileMat, timberMat);
    this.addFortressPlaque(this.mapRoot, 0, outY + 10.6, outZ - 3.3, 5.8, 1.85, '汜 水 关', Math.PI);

    // =========================================================================
    // 3. COALITION CAMP PALISADE & COMMAND PAVILION (联军大营辕门, z = -127 & -166)
    // =========================================================================
    this.addPalisadeWall(-33, -127.5, -9.2, -127.5, 4.2, darkWoodMat, ironMat);
    this.addPalisadeWall(9.2, -127.5, 33, -127.5, 4.2, darkWoodMat, ironMat);
    const campY = ground(0, -127.5);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.32, 0.38, 8.2, 8)), timberMat);
      post.position.set(sx * 9.0, campY + 4.1, -127.5);
      post.castShadow = true;
      this.mapRoot.add(post);
      this.addWarBanner(this.mapRoot, sx * 10.4, campY, -126.5, hanBannerMat, darkWoodMat, goldMat, 7.2, 1.0);
    }
    const campBeam = new THREE.Mesh(this.track(makeWorldTiledBox(19.6, 1.3, 1.4, 2.4)), timberMat);
    campBeam.position.set(0, campY + 7.4, -127.5);
    campBeam.castShadow = true;
    this.mapRoot.add(campBeam);
    this.addPagodaRoof(this.mapRoot, 0, campY + 8.0, -127.5, 21.0, 4.2, 2.2, tileMat, timberMat);
    this.addFortressPlaque(this.mapRoot, 0, campY + 7.2, -126.6, 5.2, 1.5, '联 军 大 营', 0);

    // Central command tent at [-8, -172, 8, -161]
    const hqY = ground(0, -166.5);
    const hqBase = new THREE.Mesh(this.track(makeWorldTiledBox(14.5, 1.1, 9.5, 2.6)), stoneMat);
    hqBase.position.set(0, hqY + 0.55, -166.5);
    hqBase.receiveShadow = true;
    const hqBody = new THREE.Mesh(this.track(makeWorldTiledBox(12.2, 4.2, 7.6, 2.4)), tentMat);
    hqBody.position.set(0, hqY + 3.1, -166.5);
    hqBody.castShadow = true;
    this.mapRoot.add(hqBase, hqBody);
    this.addPagodaRoof(this.mapRoot, 0, hqY + 5.2, -166.5, 14.2, 9.4, 3.2, timberMat, goldMat);

    const tentGeo = this.track(new THREE.ConeGeometry(3.4, 3.8, 8));
    const tentBaseGeo = this.track(new THREE.CylinderGeometry(3.3, 3.4, 1.1, 8));
    for (let z = -170; z <= -136; z += 9) {
      for (const sx of [-1, 1]) {
        const gy = ground(sx * 24, z);
        const tb = new THREE.Mesh(tentBaseGeo, timberMat);
        tb.position.set(sx * 24, gy + 0.55, z);
        tb.castShadow = true;
        const t = new THREE.Mesh(tentGeo, tentMat);
        t.position.set(sx * 24, gy + 2.9, z);
        t.castShadow = true;
        t.receiveShadow = true;
        this.mapRoot.add(tb, t);
      }
    }
  }

  private buildChangbanLandmarks(def: SimMapDef): void {
    const L = def.landmarks;
    if (!L) return;
    const stoneMat = this.makeStoneMat(0xb6aea2, 0.88);
    const woodMat = this.makeTimberMat(0xa88260, 0.8);
    const darkWoodMat = this.makeTimberMat(0x6e4a32, 0.82);
    const tileMat = this.makeTileMat(0x9ea6b2, 0.72);
    const ironMat = this.makeIronMat(0x3a404c);
    const bronzeMat = this.makeIronMat(0x6b5236);
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.34, metalness: 0.84 })
    );
    const hanBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('汉', '#8b1e1c', '#e2b655', '#fae4a2'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    const caoBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('曹', '#1b2b4a', '#d4ad58', '#f0d68a'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );

    // Changban Bridge spanning riverZ = -128
    const bridgeGroup = new THREE.Group();
    const deckY = ground(0, L.riverZ);

    const abutGeo = this.track(makeWorldTiledBox(6.2, 2.8, 5.4, 2.4));
    const abutS = new THREE.Mesh(abutGeo, stoneMat);
    abutS.position.set(0, deckY - 1.45, L.riverZ - 7.8);
    const abutN = new THREE.Mesh(abutGeo, stoneMat);
    abutN.position.set(0, deckY - 1.45, L.riverZ + 7.8);
    abutS.receiveShadow = abutN.receiveShadow = abutS.castShadow = abutN.castShadow = true;
    bridgeGroup.add(abutS, abutN);

    // Stone bridgehead gate pillars & braziers framing Changban Bridge
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(this.track(makeWorldTiledBox(0.75, 2.4, 0.75, 1.5)), stoneMat);
        pillar.position.set(sx * 2.85, deckY + 1.0, L.riverZ + sz * 7.2);
        pillar.castShadow = true;
        bridgeGroup.add(pillar);
      }
      this.addBrazierPillar(sx * 3.8, ground(sx * 3.8, L.riverZ + 9.2), L.riverZ + 9.2, bronzeMat, 0.9);
    }
    this.addWarBanner(this.mapRoot, -4.4, ground(-4.4, L.riverZ - 10.5), L.riverZ - 10.5, hanBannerMat, darkWoodMat, goldMat, 6.5, 0.95);
    this.addWarBanner(this.mapRoot, 4.4, ground(4.4, L.riverZ - 10.5), L.riverZ - 10.5, hanBannerMat, darkWoodMat, goldMat, 6.5, 0.95);

    const midSpan = new THREE.Group();
    midSpan.position.set(0, deckY, L.riverZ);
    const deck = new THREE.Mesh(this.track(makeWorldTiledBox(4.9, 0.4, 11.4, 2.2)), woodMat);
    deck.position.set(0, -0.2, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    midSpan.add(deck);

    const railGeo = this.track(makeWorldTiledBox(0.2, 0.22, 11.4, 2.0));
    const postGeo = this.track(new THREE.BoxGeometry(0.24, 1.15, 0.24));
    for (const sx of [-1, 1]) {
      const topRail = new THREE.Mesh(railGeo, darkWoodMat);
      topRail.position.set(sx * 2.25, 0.86, 0);
      topRail.castShadow = true;
      const midRail = new THREE.Mesh(railGeo, darkWoodMat);
      midRail.position.set(sx * 2.25, 0.42, 0);
      midSpan.add(topRail, midRail);

      for (let pz = -5.0; pz <= 5.01; pz += 2.5) {
        const post = new THREE.Mesh(postGeo, darkWoodMat);
        post.position.set(sx * 2.25, 0.56, pz);
        post.castShadow = true;
        midSpan.add(post);
      }

      const pier = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.42, 0.52, 3.2, 10)), stoneMat);
      pier.position.set(sx * 2.0, -1.6, 0);
      pier.castShadow = true;
      midSpan.add(pier);
    }
    this.bridgeMiddleSpan = midSpan;
    bridgeGroup.add(midSpan);
    this.mapRoot.add(bridgeGroup);

    // Flank war barricades & banners along Changban Slopes so the valley reads as an active fleeing battleground
    for (const [bx, bz, rot] of [
      [-22, -62, 0.3],
      [24, -56, -0.35],
      [-26, -24, 0.2],
      [28, -14, -0.22],
    ]) {
      this.addChevalDeFrise(bx, bz, rot, darkWoodMat, ironMat);
      this.addWarBanner(this.mapRoot, bx + (bx < 0 ? -2.2 : 2.2), ground(bx, bz), bz, caoBannerMat, darkWoodMat, goldMat, 5.8, 0.9);
    }

    // Dangyang burnt village farmhouses with stone foundations, timber corners, and tiled roofs
    for (const [hx, hz, turned, w, d] of L.houses || []) {
      const gy = ground(hx, hz);
      const rw = turned ? d : w;
      const rd = turned ? w : d;
      const plinth = new THREE.Mesh(this.track(makeWorldTiledBox(rw * 0.96, 0.65, rd * 0.96, 2.2)), stoneMat);
      plinth.position.set(hx, gy + 0.32, hz);
      plinth.receiveShadow = true;
      const body = new THREE.Mesh(this.track(makeWorldTiledBox(rw * 0.88, 2.9, rd * 0.88, 2.4)), stoneMat);
      body.position.set(hx, gy + 2.0, hz);
      body.castShadow = true;
      body.receiveShadow = true;
      this.mapRoot.add(plinth, body);
      this.addPagodaRoof(this.mapRoot, hx, gy + 3.4, hz, rw * 1.04, rd * 1.04, 2.1, tileMat, darkWoodMat);
    }

    // Broken courtyard masonry walls with stone cap coping
    for (const [x0, z0, x1, z1] of L.walls || []) {
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const bw = Math.max(0.65, Math.abs(x1 - x0));
      const bd = Math.max(0.65, Math.abs(z1 - z0));
      const gy = ground(cx, cz);
      const wall = new THREE.Mesh(this.track(makeWorldTiledBox(bw, 2.2, bd, 2.2)), stoneMat);
      wall.position.set(cx, gy + 1.1, cz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      const cap = new THREE.Mesh(this.track(makeWorldTiledBox(bw + 0.16, 0.2, bd + 0.16, 2.0)), tileMat);
      cap.position.set(cx, gy + 2.28, cz);
      this.mapRoot.add(wall, cap);
    }

    // Lady Mi's Well + collapsible mud wall
    const [wx, wz] = L.well;
    const wy = ground(wx, wz);
    const wellRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.95, 0.28, 10, 18)), stoneMat);
    wellRing.rotation.x = Math.PI / 2;
    wellRing.position.set(wx, wy + 0.55, wz);
    wellRing.castShadow = true;
    this.mapRoot.add(wellRing);

    const wWall = new THREE.Mesh(this.track(makeWorldTiledBox(0.58, 2.6, 4.2, 2.0)), stoneMat);
    wWall.position.set(wx + 1.4, wy + 1.3, wz);
    wWall.castShadow = true;
    wWall.receiveShadow = true;
    this.wellWall = wWall;
    this.mapRoot.add(wWall);

    // Mount Jing Cao Cao dais & command pavilion
    const dais = new THREE.Mesh(this.track(makeWorldTiledBox(10.5, 1.5, 7.5, 2.6)), stoneMat);
    dais.position.set(0, L.jsH + 0.75, 173.5);
    dais.receiveShadow = true;
    dais.castShadow = true;
    this.mapRoot.add(dais);
    const pGeo = this.track(new THREE.CylinderGeometry(0.22, 0.24, 3.6, 8));
    for (const px of [-3.6, 3.6]) {
      for (const pz of [-2.4, 2.4]) {
        const p = new THREE.Mesh(pGeo, darkWoodMat);
        p.position.set(px, L.jsH + 3.2, 173.5 + pz);
        p.castShadow = true;
        this.mapRoot.add(p);
      }
      this.addWarBanner(this.mapRoot, px * 1.45, L.jsH, 171.0, caoBannerMat, darkWoodMat, goldMat, 6.8, 1.0);
    }
    this.addPagodaRoof(this.mapRoot, 0, L.jsH + 4.9, 173.5, 9.6, 6.8, 2.6, tileMat, darkWoodMat);
  }

  private buildChibiLandmarks(def: SimMapDef): void {
    const L = def.landmarks;
    if (!L) return;
    const stoneMat = this.makeStoneMat(0xb0a89e, 0.86);
    const hullMat = this.makeTimberMat(0x7c5438, 0.8);
    const deckMat = this.makeTimberMat(0xa67e58, 0.78);
    const darkWoodMat = this.makeTimberMat(0x563826, 0.84);
    const tileMat = this.makeTileMat(0x8894a6, 0.7);
    const ironMat = this.makeIronMat(0x3a404c);
    const bronzeMat = this.makeIronMat(0x6e5432);
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.34, metalness: 0.84 })
    );
    const sailMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xc8bca6,
        map: pbrTextures.ground.map,
        roughness: 0.82,
        side: THREE.DoubleSide,
      })
    );
    const caoBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('曹', '#1b2b4a', '#d4ad58', '#f0d68a'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    const wuBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('吴', '#8a1e1c', '#e6bd5a', '#f7de94'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    const ropeMat = this.makeIronMat(0x2a2e36);

    // Seven-Star Wind Altar (七星坛) with bronze cauldron & ritual banners
    const [ax, az] = L.altar;
    const tiers = [
      [18, 1.4, 18],
      [13, 1.4, 13],
      [8.5, 1.4, 8.5],
    ];
    let cy = L.altarH;
    for (const [tw, th, td] of tiers) {
      const m = new THREE.Mesh(this.track(makeWorldTiledBox(tw, th, td, 3.0)), stoneMat);
      m.position.set(ax, cy + th * 0.5, az);
      m.receiveShadow = true;
      m.castShadow = true;
      this.mapRoot.add(m);
      cy += th;
    }
    this.addBrazierPillar(ax, cy, az, bronzeMat, 1.25);
    for (const [bx, bz] of [[-7.2, -7.2], [7.2, -7.2], [-7.2, 7.2], [7.2, 7.2]]) {
      this.addWarBanner(this.mapRoot, ax + bx, L.altarH + 1.4, az + bz, wuBannerMat, darkWoodMat, goldMat, 6.0, 0.9);
    }

    // Cao Cao Water Camp Timber Stockade & Gatehouse at z = -42 (matches sim carve [2,-43,14,-41] & [30,-43,60,-41])
    this.addPalisadeWall(2, -42, 13.8, -42, 5.2, darkWoodMat, ironMat);
    this.addPalisadeWall(30.2, -42, 54, -42, 5.2, darkWoodMat, ironMat);
    const gateY = ground(22, -42);
    for (const sx of [-1, 1]) {
      const tx = 22 + sx * 9.5;
      const tower = new THREE.Mesh(this.track(makeWorldTiledBox(4.4, 9.6, 4.4, 2.6)), darkWoodMat);
      tower.position.set(tx, gateY + 4.8, -42);
      tower.castShadow = true;
      this.mapRoot.add(tower);
      this.addPagodaRoof(this.mapRoot, tx, gateY + 9.6, -42, 6.8, 6.8, 2.6, tileMat, hullMat);
      this.addWarBanner(this.mapRoot, tx, gateY + 9.6, -44.1, caoBannerMat, darkWoodMat, goldMat, 5.8, 0.95);
      this.addBrazierPillar(22 + sx * 6.4, gateY, -45.5, bronzeMat, 1.0);
    }
    const campLintel = new THREE.Mesh(this.track(makeWorldTiledBox(16.5, 1.8, 3.0, 2.6)), hullMat);
    campLintel.position.set(22, gateY + 7.2, -42);
    campLintel.castShadow = true;
    this.mapRoot.add(campLintel);
    this.addPagodaRoof(this.mapRoot, 22, gateY + 8.1, -42, 18.2, 5.4, 2.5, tileMat, hullMat);
    this.addFortressPlaque(this.mapRoot, 22, gateY + 7.2, -43.7, 5.4, 1.6, '曹 军 水 寨', Math.PI);

    // Chained Yangtze Warships (连环大船)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-2.8, 0);
    hullShape.quadraticCurveTo(-3.4, 1.8, -2.4, 3.0);
    hullShape.lineTo(2.4, 3.0);
    hullShape.quadraticCurveTo(3.4, 1.8, 2.8, 0);
    hullShape.closePath();
    const hullGeo = this.track(
      new THREE.ExtrudeGeometry(hullShape, {
        depth: 18,
        bevelEnabled: true,
        bevelThickness: 0.6,
        bevelSize: 0.4,
        bevelSegments: 2,
      })
    );
    hullGeo.center();

    const deckGeo = this.track(makeWorldTiledBox(5.2, 0.35, 17, 2.4));
    const mastGeo = this.track(new THREE.CylinderGeometry(0.16, 0.22, 13, 8));
    const sailGeo = this.track(new THREE.PlaneGeometry(5.6, 8.2));
    const cabinGeo = this.track(makeWorldTiledBox(4.2, 2.6, 5.4, 2.2));

    const shipCoords: Array<[number, number]> = [];
    for (let row = 0; row < 2; row++) {
      for (let z = -30; z <= 95; z += 25) {
        shipCoords.push([L.shore(z) + 12 + row * 11.5, z]);
      }
    }
    const shipCount = shipCoords.length;
    const hullBatch = this.track(new THREE.InstancedMesh(hullGeo, hullMat, shipCount));
    hullBatch.castShadow = true;
    hullBatch.receiveShadow = true;
    const deckBatch = this.track(new THREE.InstancedMesh(deckGeo, deckMat, shipCount));
    deckBatch.receiveShadow = true;
    const cabinBatch = this.track(new THREE.InstancedMesh(cabinGeo, darkWoodMat, shipCount));
    cabinBatch.castShadow = true;
    const mastBatch = this.track(new THREE.InstancedMesh(mastGeo, hullMat, shipCount));
    const sailBatch = this.track(new THREE.InstancedMesh(sailGeo, sailMat, shipCount));
    const sm = new THREE.Matrix4();

    for (let idx = 0; idx < shipCount; idx++) {
      const [sx, z] = shipCoords[idx];
      const row = idx < shipCount / 2 ? 0 : 1;
      const baseY = L.wy + 1.2;

      sm.makeTranslation(sx, baseY, z);
      hullBatch.setMatrixAt(idx, sm);
      sm.makeTranslation(sx, baseY + 1.45, z);
      deckBatch.setMatrixAt(idx, sm);
      sm.makeTranslation(sx, baseY + 2.85, z - 4.4);
      cabinBatch.setMatrixAt(idx, sm);
      sm.makeTranslation(sx, baseY + 7.6, z + 0.8);
      mastBatch.setMatrixAt(idx, sm);
      sm.makeTranslation(sx, baseY + 8.2, z + 1.1);
      sailBatch.setMatrixAt(idx, sm);

      const ship = new THREE.Group();
      ship.position.set(sx, baseY, z);
      this.addPagodaRoof(ship, 0, 4.15, -4.4, 5.2, 6.4, 1.6, tileMat, hullMat);

      if (row === 0) {
        this.addWarBanner(ship, 0, 1.6, 7.5, caoBannerMat, darkWoodMat, goldMat, 5.6, 0.85);
      }

      const emitter = this.createFireCluster(0, 2.1, 0, 2.1, false, z * 0.17 + row * 1.9);
      ship.add(emitter.group);
      this.chibiFleetFires.push(emitter);
      this.mapRoot.add(ship);
    }
    hullBatch.instanceMatrix.needsUpdate = true;
    deckBatch.instanceMatrix.needsUpdate = true;
    cabinBatch.instanceMatrix.needsUpdate = true;
    mastBatch.instanceMatrix.needsUpdate = true;
    sailBatch.instanceMatrix.needsUpdate = true;
    this.mapRoot.add(hullBatch, deckBatch, cabinBatch, mastBatch, sailBatch);

    for (let i = 0; i < shipCoords.length - 1; i++) {
      const [x1, z1] = shipCoords[i];
      const [x2, z2] = shipCoords[i + 1];
      if (Math.hypot(x2 - x1, z2 - z1) < 28) {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const chain = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.09, 0.09, len, 6)), ropeMat);
        chain.position.set((x1 + x2) * 0.5, L.wy + 2.3, (z1 + z2) * 0.5);
        chain.rotation.z = Math.PI / 2;
        chain.rotation.y = Math.atan2(z2 - z1, x2 - x1);
        this.mapRoot.add(chain);
      }
    }

    for (const [fx, fz] of [
      [-32, 84],
      [-26, 112],
      [18, 96],
      [-24, 146],
    ]) {
      const fy = ground(fx, fz);
      const emitter = this.createFireCluster(fx, fy, fz, 1.85, false, fx * 0.2);
      this.mapRoot.add(emitter.group);
      this.chibiForestFires.push(emitter);
    }
  }

  private buildDingjunLandmarks(def: SimMapDef): void {
    const L = def.landmarks;
    if (!L) return;
    const stoneMat = this.makeStoneMat(0xb0a69c, 0.88);
    const darkStoneMat = this.makeStoneMat(0x7c746c, 0.9);
    const timberMat = this.makeTimberMat(0x8a5c42, 0.78);
    const darkWoodMat = this.makeTimberMat(0x5c3c28, 0.84);
    const roofMat = this.makeTileMat(0x98a4b8, 0.68);
    const ironMat = this.makeIronMat(0x3a404c);
    const bronzeMat = this.makeIronMat(0x6e5432);
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.34, metalness: 0.84 })
    );
    const shuBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('蜀', '#1f5a38', '#e0b85a', '#f7e4a6'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );
    const weiBannerMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.makeBannerTexture('魏', '#1b2b4a', '#d4ad58', '#f0d68a'),
        roughness: 0.74,
        side: THREE.DoubleSide,
      })
    );

    // 1. Shu Main Camp Palisade & Gatehouse at z = -119.5 (matches sim carve [-25,-121.5,-9,-117.5] & [9,-121.5,25,-117.5])
    this.addPalisadeWall(-25, -119.5, -9.2, -119.5, 4.4, darkWoodMat, ironMat);
    this.addPalisadeWall(9.2, -119.5, 25, -119.5, 4.4, darkWoodMat, ironMat);
    const campBaseY = ground(0, -119.5);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.3, 0.36, 7.6, 8)), timberMat);
      post.position.set(sx * 9.0, campBaseY + 3.8, -119.5);
      post.castShadow = true;
      this.mapRoot.add(post);
      this.addWarBanner(this.mapRoot, sx * 10.6, campBaseY, -118.5, shuBannerMat, darkWoodMat, goldMat, 6.8, 0.95);
    }
    const shuBeam = new THREE.Mesh(this.track(makeWorldTiledBox(19.2, 1.2, 1.3, 2.4)), timberMat);
    shuBeam.position.set(0, campBaseY + 6.9, -119.5);
    shuBeam.castShadow = true;
    this.mapRoot.add(shuBeam);
    this.addPagodaRoof(this.mapRoot, 0, campBaseY + 7.5, -119.5, 20.6, 4.2, 2.1, roofMat, timberMat);
    this.addFortressPlaque(this.mapRoot, 0, campBaseY + 6.8, -118.6, 4.8, 1.4, '蜀 军 本 阵', 0);

    // 2. Wei Mountain Fortress Wall, Gatehouse & Dual Watchtowers (定军山魏营, z = 100)
    const leftW = 46;
    const rightW = 24;
    const wLeft = new THREE.Mesh(this.track(makeWorldTiledBox(leftW, 9.5, 6, 3.4)), stoneMat);
    const lx = L.gateX - 4 - leftW * 0.5;
    wLeft.position.set(lx, L.campH + 4.75, L.wallZ + 3);
    wLeft.castShadow = wLeft.receiveShadow = true;

    const wRight = new THREE.Mesh(this.track(makeWorldTiledBox(rightW, 9.5, 6, 3.4)), stoneMat);
    const rx = L.gateX + 4 + rightW * 0.5;
    wRight.position.set(rx, L.campH + 4.75, L.wallZ + 3);
    wRight.castShadow = wRight.receiveShadow = true;

    const lintel = new THREE.Mesh(this.track(makeWorldTiledBox(10, 3.2, 6, 3.0)), stoneMat);
    lintel.position.set(L.gateX, L.campH + 8.0, L.wallZ + 3);
    lintel.castShadow = lintel.receiveShadow = true;
    this.mapRoot.add(wLeft, wRight, lintel);
    this.addBattlements(lx - leftW * 0.5, lx + leftW * 0.5, L.campH + 9.5, L.wallZ + 0.6, stoneMat);
    this.addBattlements(rx - rightW * 0.5, rx + rightW * 0.5, L.campH + 9.5, L.wallZ + 0.6, stoneMat);

    const gateHall = new THREE.Mesh(this.track(makeWorldTiledBox(11.5, 4.2, 6.2, 2.4)), timberMat);
    gateHall.position.set(L.gateX, L.campH + 11.6, L.wallZ + 3);
    gateHall.castShadow = true;
    this.mapRoot.add(gateHall);
    this.addPagodaRoof(this.mapRoot, L.gateX, L.campH + 13.7, L.wallZ + 3, 15.5, 9.6, 3.4, roofMat, timberMat);
    this.addFortressPlaque(this.mapRoot, L.gateX, L.campH + 11.2, L.wallZ - 0.35, 5.4, 1.65, '定 军 山 寨', Math.PI);

    for (const sx of [-1, 1]) {
      const tx = L.gateX + sx * 11.5;
      const tower = new THREE.Mesh(this.track(makeWorldTiledBox(5.2, 13.8, 6.4, 3.0)), darkStoneMat);
      tower.position.set(tx, L.campH + 6.9, L.wallZ + 2.8);
      tower.castShadow = tower.receiveShadow = true;
      this.mapRoot.add(tower);
      this.addPagodaRoof(this.mapRoot, tx, L.campH + 13.8, L.wallZ + 2.8, 7.8, 8.6, 2.8, roofMat, timberMat);
      this.addWarBanner(this.mapRoot, tx, L.campH + 13.9, L.wallZ + 0.1, weiBannerMat, darkWoodMat, goldMat, 6.2, 1.0);
      this.addBrazierPillar(L.gateX + sx * 6.5, L.campH, L.wallZ - 3.2, bronzeMat, 1.05);
    }

    // 3. Dingjun Summit Command Pavilion (夏侯渊山顶帅帐, z = 208)
    const dais = new THREE.Mesh(this.track(makeWorldTiledBox(14, 1.4, 11, 2.8)), stoneMat);
    dais.position.set(4, L.summitH + 0.7, 208);
    dais.receiveShadow = true;
    const hall = new THREE.Mesh(this.track(makeWorldTiledBox(10, 4.4, 7.5, 2.6)), timberMat);
    hall.position.set(4, L.summitH + 3.6, 208);
    hall.castShadow = true;
    hall.receiveShadow = true;
    this.mapRoot.add(dais, hall);
    this.addPagodaRoof(this.mapRoot, 4, L.summitH + 5.8, 208, 13.5, 10, 3.2, roofMat, timberMat);
    this.addWarBanner(this.mapRoot, -4.5, L.summitH, 204, weiBannerMat, darkWoodMat, goldMat, 7.6, 1.15);
    this.addWarBanner(this.mapRoot, 12.5, L.summitH, 204, weiBannerMat, darkWoodMat, goldMat, 7.6, 1.15);
    this.addBrazierPillar(-2.5, L.summitH, 201.5, bronzeMat, 1.1);
    this.addBrazierPillar(10.5, L.summitH, 201.5, bronzeMat, 1.1);
  }

  /**
   * Populate battlefield flanks with low-draw-call instanced 3D boulders, warzone pine/dead trees, and
   * timber cheval-de-frise (拒马) so the environment has rich 3D parallax, silhouettes, and depth.
   */
  private buildBattlefieldProps(mapId: MapId, def: SimMapDef): void {
    const rand = seededRand(mapId.charCodeAt(0) * 997 + mapId.length * 131);
    const paveFn = def.terrain?.pave || (() => 0);

    // 1. Instanced sculpted 3D boulders with PBR stone normal map
    const rockGeo = this.track(new THREE.DodecahedronGeometry(1.0, 1));
    const rPos = rockGeo.getAttribute('position');
    for (let i = 0; i < rPos.count; i++) {
      const vx = rPos.getX(i), vy = rPos.getY(i), vz = rPos.getZ(i);
      const jitter = 0.78 + 0.42 * Math.abs(Math.sin(vx * 3.7 + vy * 5.1 + vz * 2.9));
      rPos.setXYZ(i, vx * jitter, vy * jitter * 0.72, vz * jitter);
    }
    rockGeo.computeVertexNormals();
    const rockMat = this.makeStoneMat(0x888078, 0.92);

    const rockMatrices: THREE.Matrix4[] = [];
    const treeMatrices: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();

    for (let i = 0; i < 220; i++) {
      const x = (rand() - 0.5) * 190;
      const z = (rand() - 0.5) * 320;
      // Keep main central combat corridor (|x| < 18), water channels, steep outer cliff walls & paved roads clear
      if (Math.abs(x) < 18 || paveFn(x, z) > 0.15 || openWater(x, z)) continue;
      const wIn = walkIn(x, z);
      if (wIn < -0.4 || wIn > 16) continue;
      const y = ground(x, z);
      if (!Number.isFinite(y) || y < 0.25) continue;

      if (i % 3 !== 0 && rockMatrices.length < 72) {
        const s = 0.75 + rand() * 1.9;
        p.set(x, y + s * 0.25, z);
        e.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
        q.setFromEuler(e);
        sc.set(s * (0.9 + rand() * 0.5), s * (0.65 + rand() * 0.5), s * (0.9 + rand() * 0.5));
        m.compose(p, q, sc);
        rockMatrices.push(m.clone());
      } else if (treeMatrices.length < 48 && Math.abs(x) > 22) {
        const s = 0.85 + rand() * 0.65;
        p.set(x, y, z);
        e.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
        q.setFromEuler(e);
        sc.setScalar(s);
        m.compose(p, q, sc);
        treeMatrices.push(m.clone());
      }
    }

    if (rockMatrices.length > 0) {
      const rockBatch = this.track(new THREE.InstancedMesh(rockGeo, rockMat, rockMatrices.length));
      rockBatch.castShadow = true;
      rockBatch.receiveShadow = true;
      for (let i = 0; i < rockMatrices.length; i++) rockBatch.setMatrixAt(i, rockMatrices[i]);
      rockBatch.instanceMatrix.needsUpdate = true;
      this.mapRoot.add(rockBatch);
    }

    if (treeMatrices.length > 0) {
      // Multi-tiered ancient Chinese battlefield pine/cypress (tapered trunk + 3 layered flattened bough clusters)
      const trunkGeo = this.track(new THREE.CylinderGeometry(0.16, 0.36, 4.8, 7));
      trunkGeo.translate(0, 2.4, 0);
      const trunkMat = this.makeTimberMat(0x5c4636, 0.92);

      const makeCanopyLayer = (radius: number, y: number, sx: number, sy: number, sz: number, offsetX = 0, offsetZ = 0) => {
        const g = new THREE.DodecahedronGeometry(radius, 1);
        const gp = g.getAttribute('position');
        for (let i = 0; i < gp.count; i++) {
          const vx = gp.getX(i), vy = gp.getY(i), vz = gp.getZ(i);
          const n = 0.8 + 0.35 * Math.abs(Math.sin(vx * 2.9 + vy * 4.3 + vz * 3.1));
          gp.setXYZ(i, vx * sx * n + offsetX, vy * sy * n + y, vz * sz * n + offsetZ);
        }
        g.computeVertexNormals();
        return g;
      };
      const layerA = makeCanopyLayer(2.2, 4.1, 1.35, 0.55, 1.25, 0.2, -0.15);
      const layerB = makeCanopyLayer(1.7, 5.2, 1.25, 0.52, 1.18, -0.25, 0.2);
      const layerC = makeCanopyLayer(1.15, 6.1, 1.1, 0.58, 1.1, 0.05, 0);
      const layers = [layerA, layerB, layerC].map((g) => (g.index ? g.toNonIndexed() : g));
      let vTot = 0;
      for (const lg of layers) vTot += lg.attributes.position.count;
      const cPos = new Float32Array(vTot * 3);
      const cNorm = new Float32Array(vTot * 3);
      const cUv = new Float32Array(vTot * 2);
      let po = 0, uo = 0;
      for (const lg of layers) {
        cPos.set(lg.attributes.position.array as Float32Array, po);
        cNorm.set(lg.attributes.normal.array as Float32Array, po);
        if (lg.attributes.uv) cUv.set(lg.attributes.uv.array as Float32Array, uo);
        po += lg.attributes.position.array.length;
        uo += (lg.attributes.position.array.length / 3) * 2;
        lg.dispose();
      }
      layerA.dispose(); layerB.dispose(); layerC.dispose();
      const canopyGeo = this.track(new THREE.BufferGeometry());
      canopyGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      canopyGeo.setAttribute('normal', new THREE.BufferAttribute(cNorm, 3));
      canopyGeo.setAttribute('uv', new THREE.BufferAttribute(cUv, 2));

      const canopyMat = this.track(
        new THREE.MeshStandardMaterial({
          color: mapId === 'dingjun' ? 0x354830 : 0x3f4c32,
          map: pbrTextures.ground.map,
          normalMap: pbrTextures.ground.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughness: 0.92,
          metalness: 0.02,
        })
      );
      const trunkBatch = this.track(new THREE.InstancedMesh(trunkGeo, trunkMat, treeMatrices.length));
      const canopyBatch = this.track(new THREE.InstancedMesh(canopyGeo, canopyMat, treeMatrices.length));
      trunkBatch.castShadow = true;
      canopyBatch.castShadow = true;
      canopyBatch.receiveShadow = true;
      for (let i = 0; i < treeMatrices.length; i++) {
        trunkBatch.setMatrixAt(i, treeMatrices[i]);
        canopyBatch.setMatrixAt(i, treeMatrices[i]);
      }
      trunkBatch.instanceMatrix.needsUpdate = true;
      canopyBatch.instanceMatrix.needsUpdate = true;
      this.mapRoot.add(trunkBatch, canopyBatch);
    }
  }

  /** Build a realistic multi-layer 3D battlefield fire cluster (charred logs + ember mound + wispy flame cards + smoke). */
  private createFireCluster(
    x: number,
    y: number,
    z: number,
    scale: number,
    active: boolean,
    phase: number
  ): FireEmitter {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.visible = active;

    const charMat = this.makeTimberMat(0x2e221b, 0.96);
    const emberMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3b180e,
        emissive: 0xff4c12,
        emissiveIntensity: 1.65,
        roughness: 0.88,
      })
    );
    const logGeo = this.track(new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, 1.35 * scale, 7));
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(logGeo, charMat);
      log.position.set(0, 0.14 * scale, 0);
      log.rotation.z = Math.PI * 0.44;
      log.rotation.y = (i / 3) * Math.PI + 0.4;
      group.add(log);
    }
    const coal = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.46 * scale, 8, 6)), emberMat);
    coal.scale.set(1.2, 0.42, 1.2);
    coal.position.y = 0.12 * scale;
    group.add(coal);

    const flameMat = this.track(
      new THREE.MeshBasicMaterial({
        map: pbrTextures.flameSprite,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const flameGeo = this.track(new THREE.PlaneGeometry(1.35 * scale, 2.35 * scale));
    flameGeo.translate(0, 1.15 * scale, 0);

    const flameA = new THREE.Mesh(flameGeo, flameMat);
    flameA.position.y = 0.15 * scale;
    const flameB = new THREE.Mesh(flameGeo, flameMat);
    flameB.position.y = 0.15 * scale;
    flameB.rotation.y = Math.PI * 0.5;
    group.add(flameA, flameB);

    const smokeMat = this.track(
      new THREE.MeshBasicMaterial({
        map: pbrTextures.smokeSprite,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const smokeGeo = this.track(new THREE.PlaneGeometry(2.1 * scale, 2.8 * scale));
    const smoke = new THREE.Mesh(smokeGeo, smokeMat);
    smoke.position.set(0.18 * scale, 2.55 * scale, 0);
    group.add(smoke);

    return { group, flameA, flameB, smoke, baseY: y, phase, baseScale: scale, active };
  }

  private buildFires(def: SimMapDef): void {
    for (const [fx, fz, sc = 1] of def.fires || []) {
      const gy = ground(fx, fz);
      const emitter = this.createFireCluster(fx, gy, fz, sc, true, fx * 0.31 + fz * 0.17);
      this.mapRoot.add(emitter.group);
      this.fireEmitters.push(emitter);
    }
  }

  /** Sculpted multi-octave horizon mountain ring replacing primitive cone silhouettes. */
  private buildHorizonRidges(def: SimMapDef): void {
    const ridgeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: def.terrain?.cliff?.dark ?? 0x45424a,
        map: pbrTextures.ground.map,
        normalMap: pbrTextures.ground.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.96,
        metalness: 0.02,
      })
    );
    const segs = 96;
    const rings = 5;
    const geo = this.track(new THREE.CylinderGeometry(315, 365, 92, segs, rings, true));
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const t = (vy + 46) / 92; // 0 at base, 1 at ridge crest
      const ridgeH =
        Math.sin(ang * 5 + 0.6) * 20 +
        Math.cos(ang * 11 - 1.2) * 12 +
        Math.sin(ang * 19 + 2.4) * 6;
      const radJitter = 1 + Math.sin(ang * 7 + t * 2.5) * 0.07;
      pos.setXYZ(i, vx * radJitter, -12 + t * (54 + ridgeH), vz * radJitter);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, ridgeMat);
    this.mapRoot.add(mesh);
  }

  triggerStorySet(setId: string): void {
    if (setId === 'bridge') {
      this.bridgeCollapsed = true;
    } else if (setId === 'well') {
      this.wellCollapsed = true;
    } else if (setId === 'wind') {
      this.chibiWindEast = true;
    } else if (setId === 'ignite') {
      this.chibiIgnited = true;
      this.chibiBurnTimer = 0;
    } else if (setId === 'forest') {
      for (const f of this.chibiForestFires) {
        f.active = true;
        f.group.visible = true;
      }
    }
  }

  update(heroX: number, heroZ: number, dt: number): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += clampedDt;

    this.sunLight.position.set(heroX + 26, 48, heroZ - 22);
    this.sunLight.target.position.set(heroX, 0, heroZ);
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.position.set(heroX - 18, 16, heroZ + 22);
    this.rimLight.target.position.set(heroX, 1.2, heroZ);
    this.rimLight.target.updateMatrixWorld();

    this.skyMesh.position.set(heroX, 0, heroZ);

    const gatesMap = GATES as Record<string, { open?: boolean } | undefined>;
    for (const g of this.dynamicGates) {
      const simGate = gatesMap[g.id];
      const wantOpen = simGate ? !!simGate.open : false;
      const target = wantOpen ? 1 : 0;
      g.openProgress += (target - g.openProgress) * Math.min(1, clampedDt * 5);
      if (g.kind === 'doors' && g.doorL && g.doorR) {
        g.doorL.rotation.y = -g.openProgress * 1.45;
        g.doorR.rotation.y = g.openProgress * 1.45;
      } else if (g.kind === 'barricade') {
        g.group.visible = g.openProgress < 0.95;
        g.group.scale.y = Math.max(0.05, 1 - g.openProgress);
      }
    }

    if (this.bridgeCollapsed && this.bridgeMiddleSpan) {
      this.bridgeMiddleSpan.position.y = THREE.MathUtils.lerp(this.bridgeMiddleSpan.position.y, -2.6, clampedDt * 3.5);
      this.bridgeMiddleSpan.rotation.z = THREE.MathUtils.lerp(this.bridgeMiddleSpan.rotation.z, 0.28, clampedDt * 3.0);
    }

    if (this.wellCollapsed && this.wellWall) {
      this.wellWall.rotation.z = THREE.MathUtils.lerp(this.wellWall.rotation.z, 1.48, clampedDt * 4.5);
    }

    if (this.chibiIgnited) {
      this.chibiBurnTimer += clampedDt;
      for (let i = 0; i < this.chibiFleetFires.length; i++) {
        const f = this.chibiFleetFires[i];
        if (!f.active && this.chibiBurnTimer >= i * 0.55) {
          f.active = true;
          f.group.visible = true;
        }
      }
    }

    const windTilt = this.chibiWindEast ? -0.3 : 0.14;
    this.updateFireList(this.fireEmitters, windTilt);
    this.updateFireList(this.chibiFleetFires, windTilt);
    this.updateFireList(this.chibiForestFires, windTilt);

    for (let i = 0; i < this.animatedBanners.length; i++) {
      const b = this.animatedBanners[i];
      b.mesh.rotation.y = Math.sin(this.time * 2.6 + b.phase) * 0.22 + windTilt * 0.5;
      b.mesh.rotation.z = Math.cos(this.time * 2.1 + b.phase * 1.3) * 0.05;
    }

    if (this.waterMesh) {
      this.waterMesh.position.y = this.waterBaseY + Math.sin(this.time * 1.6) * 0.025;
      if (this.waterNormalTex) {
        this.waterNormalTex.offset.set(this.time * 0.028, this.time * 0.019);
      }
    }
  }

  private updateFireList(list: FireEmitter[], windTilt: number): void {
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (!f.active) continue;
      const flickA = 0.86 + 0.22 * Math.sin(this.time * 12.5 + f.phase);
      const flickB = 0.88 + 0.2 * Math.cos(this.time * 10.2 + f.phase * 1.7);
      f.flameA.scale.set(0.92 + flickA * 0.1, flickA, 1);
      f.flameB.scale.set(0.92 + flickB * 0.1, flickB, 1);
      f.flameA.rotation.z = windTilt + Math.sin(this.time * 7.5 + f.phase) * 0.1;
      f.flameB.rotation.z = windTilt + Math.cos(this.time * 6.8 + f.phase) * 0.1;
      f.smoke.position.x = (windTilt * -1.4 + Math.sin(this.time * 2.2 + f.phase) * 0.25) * f.baseScale;
      f.smoke.rotation.y = this.time * 0.35 + f.phase;
    }
  }

  private clearCurrentMap(): void {
    while (this.mapRoot.children.length > 0) {
      this.mapRoot.remove(this.mapRoot.children[0]);
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.dynamicGates.length = 0;
    this.fireEmitters.length = 0;
    this.animatedBanners.length = 0;
    this.chibiFleetFires.length = 0;
    this.chibiForestFires.length = 0;
    this.waterMesh = null;
    this.waterNormalTex = null;
    this.bridgeMiddleSpan = null;
    this.bridgeCollapsed = false;
    this.wellWall = null;
    this.wellCollapsed = false;
    this.chibiWindEast = false;
    this.chibiIgnited = false;
    this.chibiBurnTimer = 0;
  }

  dispose(): void {
    this.clearCurrentMap();
    this.skyMesh.geometry.dispose();
    (this.skyMesh.material as THREE.Material).dispose();
    this.sunLight.shadow.map?.dispose();
    this.root.removeFromParent();
  }
}
