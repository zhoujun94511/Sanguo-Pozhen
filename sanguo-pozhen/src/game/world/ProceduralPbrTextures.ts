// Deterministic zero-CDN procedural PBR texture synthesizer (Albedo + Sobel Tangent Normal + Roughness).
// All textures wrap seamlessly (RepeatWrapping), use linear/sRGB color spaces accurately, and gracefully
// fall back to DataTexture in headless/unit-test environments without DOM Canvas2D.
import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

function hash2(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Seamless tileable value noise on [0, period). */
function tileNoise(u: number, v: number, period: number, seed: number): number {
  const gx = ((u % 1) + 1) % 1 * period;
  const gy = ((v % 1) + 1) % 1 * period;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

function tileFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileNoise(u, v, p, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function buildDataTexture(
  data: Uint8Array,
  size: number,
  isSrgb: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Convert a scalar heightfield [0..1] into a seamless tangent-space normal map DataTexture. */
function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  const idx = (x: number, y: number) => ((y + size) % size) * size + ((x + size) % size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = height[idx(x - 1, y - 1)];
      const t = height[idx(x, y - 1)];
      const tr = height[idx(x + 1, y - 1)];
      const l = height[idx(x - 1, y)];
      const r = height[idx(x + 1, y)];
      const bl = height[idx(x - 1, y + 1)];
      const b = height[idx(x, y + 1)];
      const br = height[idx(x + 1, y + 1)];

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const p = (y * size + x) * 4;
      rgba[p] = Math.max(0, Math.min(255, Math.round((nx * invLen * 0.5 + 0.5) * 255)));
      rgba[p + 1] = Math.max(0, Math.min(255, Math.round((ny * invLen * 0.5 + 0.5) * 255)));
      rgba[p + 2] = Math.max(0, Math.min(255, Math.round((nz * invLen * 0.5 + 0.5) * 255)));
      rgba[p + 3] = 255;
    }
  }
  return buildDataTexture(rgba, size, false, repeatX, repeatY);
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function createGroundPbr(size = 256): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Natural compacted battlefield loess earth: layered soil variation + fine gravel grit + scattered pebbles
      const macro = tileFbm(u, v, 4, 4, 11);
      const mid = tileFbm(u, v, 10, 3, 29);
      const grit = tileFbm(u, v, 24, 3, 53);
      const fine = tileNoise(u, v, 64, 83);
      const pebble = grit > 0.74 && fine > 0.52 ? (grit - 0.74) * 2.6 : 0;
      const microPit = grit < 0.24 ? (0.24 - grit) * 1.1 : 0;

      const h = Math.max(0, Math.min(1, macro * 0.42 + mid * 0.28 + grit * 0.2 + fine * 0.1 + pebble * 0.34 - microPit * 0.24));
      height[y * size + x] = h;

      // Balanced natural earth albedo (no loud cartoon dark crack lines)
      const lum = 202 + (macro - 0.5) * 32 + (mid - 0.5) * 24 + (grit - 0.5) * 22 + (fine - 0.5) * 14 + pebble * 22 - microPit * 26;
      const warm = (macro - 0.5) * 12 + (mid - 0.5) * 8;
      const p = (y * size + x) * 4;
      albedo[p] = clampByte(lum + warm);
      albedo[p + 1] = clampByte(lum + warm * 0.5);
      albedo[p + 2] = clampByte(lum - warm * 0.55);
      albedo[p + 3] = 255;

      // Matte dry soil (0.88-0.96), slightly glossier stones & packed dirt patches (0.62-0.76)
      const rVal = clampByte((0.91 - pebble * 0.28 + microPit * 0.06 - (macro - 0.5) * 0.1) * 255);
      rough[p] = rVal;
      rough[p + 1] = rVal;
      rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }

  return {
    map: buildDataTexture(albedo, size, true),
    normalMap: heightToNormalTexture(height, size, 2.2),
    roughnessMap: buildDataTexture(rough, size, false),
  };
}

function createMasonryStonePbr(size = 256): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const rows = 8;
  const cols = 4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * rows;
    const rowIdx = Math.floor(rowF);
    const rowFrac = rowF - rowIdx;
    const stagger = (rowIdx % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colF = (u * cols + stagger) % cols;
      const colIdx = Math.floor(colF);
      const colFrac = colF - colIdx;

      const mortarY = Math.min(rowFrac, 1 - rowFrac);
      const mortarX = Math.min(colFrac, 1 - colFrac) * (rows / cols);
      const edgeDist = Math.min(mortarY, mortarX);
      const mortar = edgeDist < 0.065 ? 1 - edgeDist / 0.065 : 0;
      const bevel = Math.min(1, Math.max(0, (edgeDist - 0.05) / 0.09));

      const blockTint = (hash2(colIdx, rowIdx, 101) - 0.5) * 34;
      const grain = tileFbm(u, v, 12, 4, 131);
      const chips = tileNoise(u, v, 48, 163);
      const stain = tileFbm(u, v, 4, 3, 197);

      const h = Math.max(0, Math.min(1, (0.35 + bevel * 0.45 + (grain - 0.5) * 0.28 + (chips - 0.5) * 0.1) * (1 - mortar * 0.85)));
      height[y * size + x] = h;

      const baseR = 148 + blockTint + (grain - 0.5) * 32 - stain * 22;
      const baseG = 138 + blockTint * 0.92 + (grain - 0.5) * 28 - stain * 20;
      const baseB = 124 + blockTint * 0.82 + (grain - 0.5) * 24 - stain * 18;
      const mMix = mortar * 0.62;
      const p = (y * size + x) * 4;
      albedo[p] = clampByte(baseR * (1 - mMix) + 52 * mMix);
      albedo[p + 1] = clampByte(baseG * (1 - mMix) + 48 * mMix);
      albedo[p + 2] = clampByte(baseB * (1 - mMix) + 42 * mMix);
      albedo[p + 3] = 255;

      const rVal = clampByte((0.74 + mortar * 0.24 + (grain - 0.5) * 0.16) * 255);
      rough[p] = rVal;
      rough[p + 1] = rVal;
      rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }

  return {
    map: buildDataTexture(albedo, size, true),
    normalMap: heightToNormalTexture(height, size, 3.6),
    roughnessMap: buildDataTexture(rough, size, false),
  };
}

function createAncientTimberPbr(size = 256, darkLacquer = false): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const planks = 6;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const plankF = u * planks;
      const plankIdx = Math.floor(plankF);
      const plankFrac = plankF - plankIdx;
      const seam = !darkLacquer && Math.min(plankFrac, 1 - plankFrac) < 0.035 ? 1 : 0;

      // Stretched wood fiber grain along V
      const warp = tileFbm(u, v, 4, 3, 211) * 0.08;
      const ring = Math.sin((u * 18 + warp * 22 + hash2(plankIdx, 0, 223) * 6) * Math.PI * 2) * 0.5 + 0.5;
      const fine = tileFbm(u * 4, v, 8, 3, 241);
      const plankVar = (hash2(plankIdx, 1, 257) - 0.5) * 20;

      const h = Math.max(0, Math.min(1, (0.55 + ring * 0.22 + (fine - 0.5) * 0.24) * (1 - seam * 0.85)));
      height[y * size + x] = h;

      const p = (y * size + x) * 4;
      const rBase = darkLacquer ? 88 : 112;
      const gBase = darkLacquer ? 44 : 74;
      const bBase = darkLacquer ? 30 : 48;
      const delta = (ring - 0.5) * 26 + (fine - 0.5) * 18 + plankVar - seam * 48;
      albedo[p] = clampByte(rBase + delta);
      albedo[p + 1] = clampByte(gBase + delta * 0.72);
      albedo[p + 2] = clampByte(bBase + delta * 0.55);
      albedo[p + 3] = 255;

      const rVal = clampByte(((darkLacquer ? 0.42 : 0.76) - ring * 0.12 + seam * 0.2) * 255);
      rough[p] = rVal;
      rough[p + 1] = rVal;
      rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }

  return {
    map: buildDataTexture(albedo, size, true),
    normalMap: heightToNormalTexture(height, size, darkLacquer ? 1.8 : 2.6),
    roughnessMap: buildDataTexture(rough, size, false),
  };
}

function createRoofTilesPbr(size = 256): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const cols = 12;
  const rows = 10;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * rows;
    const rowIdx = Math.floor(rowF);
    const rowFrac = rowF - rowIdx;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colF = u * cols;
      const colIdx = Math.floor(colF);
      const colFrac = colF - colIdx;

      // Semicircular Han clay barrel tile profile + horizontal overlap step
      const arch = Math.sin(colFrac * Math.PI);
      const overlap = Math.pow(rowFrac, 0.75);
      const dripShadow = rowFrac < 0.14 ? 1 - rowFrac / 0.14 : 0;
      const grain = tileFbm(u, v, 12, 3, 307);
      const tileVar = (hash2(colIdx, rowIdx, 317) - 0.5) * 18;

      const h = Math.max(0, Math.min(1, arch * 0.62 + overlap * 0.28 + (grain - 0.5) * 0.1));
      height[y * size + x] = h;

      const shade = 0.74 + arch * 0.26 - dripShadow * 0.34;
      const p = (y * size + x) * 4;
      albedo[p] = clampByte((74 + tileVar + (grain - 0.5) * 16) * shade);
      albedo[p + 1] = clampByte((82 + tileVar + (grain - 0.5) * 16) * shade);
      albedo[p + 2] = clampByte((94 + tileVar + (grain - 0.5) * 18) * shade);
      albedo[p + 3] = 255;

      const rVal = clampByte((0.58 + (1 - arch) * 0.22 + (grain - 0.5) * 0.14) * 255);
      rough[p] = rVal;
      rough[p + 1] = rVal;
      rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }

  return {
    map: buildDataTexture(albedo, size, true),
    normalMap: heightToNormalTexture(height, size, 4.0),
    roughnessMap: buildDataTexture(rough, size, false),
  };
}

function createForgedMetalPbr(size = 128, bronze = false): PbrTextureSet {
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Brushed longitudinal micro-scratches + subtle hammered dimples
      const brush = tileFbm(u * 6, v, 8, 3, bronze ? 401 : 419);
      const hammer = tileFbm(u, v, 10, 3, bronze ? 431 : 443);
      const scratch = tileNoise(u * 12, v * 2, 16, 461);

      const h = Math.max(0, Math.min(1, 0.5 + (hammer - 0.5) * 0.35 + (brush - 0.5) * 0.2 + (scratch - 0.5) * 0.14));
      height[y * size + x] = h;

      const p = (y * size + x) * 4;
      const delta = (brush - 0.5) * 28 + (hammer - 0.5) * 22 + (scratch - 0.5) * 14;
      if (bronze) {
        albedo[p] = clampByte(206 + delta);
        albedo[p + 1] = clampByte(166 + delta * 0.85);
        albedo[p + 2] = clampByte(92 + delta * 0.55);
      } else {
        albedo[p] = clampByte(218 + delta);
        albedo[p + 1] = clampByte(224 + delta);
        albedo[p + 2] = clampByte(234 + delta);
      }
      albedo[p + 3] = 255;

      const rVal = clampByte(((bronze ? 0.32 : 0.24) + (1 - brush) * 0.18 + (hammer - 0.5) * 0.12) * 255);
      rough[p] = rVal;
      rough[p + 1] = rVal;
      rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }

  return {
    map: buildDataTexture(albedo, size, true),
    normalMap: heightToNormalTexture(height, size, 1.5),
    roughnessMap: buildDataTexture(rough, size, false),
  };
}

function createWaterNormalTexture(size = 128): THREE.DataTexture {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = Math.sin((u * 3 + v * 2) * Math.PI * 2) * 0.35;
      const w2 = Math.cos((u * 5 - v * 4) * Math.PI * 2) * 0.22;
      const w3 = tileFbm(u, v, 8, 3, 509) * 0.45;
      height[y * size + x] = 0.5 + w1 * 0.35 + w2 * 0.3 + (w3 - 0.5) * 0.6;
    }
  }
  return heightToNormalTexture(height, size, 2.2, 22, 26);
}

function createFlameSpriteTexture(size = 128): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1); // 0 = bottom, 1 = top
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1)) * 2 - 1; // -1..1
      const wisp = tileFbm(x / size, y / size, 6, 3, 601);
      const widthAtY = Math.max(0.08, (1 - v * 0.85) * (0.72 + wisp * 0.45));
      const dx = Math.abs(u + (wisp - 0.5) * 0.34 * v) / widthAtY;
      const verticalFade = Math.sin(Math.min(1, v) * Math.PI) * (1 - v * 0.28);
      const core = Math.max(0, 1 - dx * dx) * Math.max(0, verticalFade);
      const alpha = Math.pow(Math.max(0, Math.min(1, core * 1.45)), 1.35);

      const heat = Math.max(0, Math.min(1, core * 1.35 - v * 0.35));
      const p = (y * size + x) * 4;
      rgba[p] = clampByte(255);
      rgba[p + 1] = clampByte(75 + heat * 175);
      rgba[p + 2] = clampByte(14 + Math.max(0, heat - 0.45) * 210);
      rgba[p + 3] = clampByte(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createSmokeSpriteTexture(size = 96): THREE.DataTexture {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const r = Math.hypot(nx, ny);
      const puff = tileFbm(x / size, y / size, 5, 3, 647);
      const a = Math.max(0, 1 - r * (1.05 - puff * 0.32));
      const alpha = Math.pow(a, 1.8) * 0.62;
      const g = clampByte(34 + puff * 28);
      const p = (y * size + x) * 4;
      rgba[p] = g;
      rgba[p + 1] = g;
      rgba[p + 2] = clampByte(g + 4);
      rgba[p + 3] = clampByte(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

class ProceduralPbrLibrary {
  private sets = new Map<string, PbrTextureSet>();
  private singles = new Map<string, THREE.Texture>();

  private getOrCreateSet(key: string, factory: () => PbrTextureSet): PbrTextureSet {
    let s = this.sets.get(key);
    if (!s) {
      s = factory();
      this.sets.set(key, s);
    }
    return s;
  }

  get ground(): PbrTextureSet {
    return this.getOrCreateSet('ground', () => createGroundPbr(256));
  }

  get stone(): PbrTextureSet {
    return this.getOrCreateSet('stone', () => createMasonryStonePbr(256));
  }

  get timber(): PbrTextureSet {
    return this.getOrCreateSet('timber', () => createAncientTimberPbr(256, false));
  }

  get lacqueredWood(): PbrTextureSet {
    return this.getOrCreateSet('lacqueredWood', () => createAncientTimberPbr(128, true));
  }

  get roofTiles(): PbrTextureSet {
    return this.getOrCreateSet('roofTiles', () => createRoofTilesPbr(256));
  }

  get forgedSteel(): PbrTextureSet {
    return this.getOrCreateSet('forgedSteel', () => createForgedMetalPbr(128, false));
  }

  get bronzeGold(): PbrTextureSet {
    return this.getOrCreateSet('bronzeGold', () => createForgedMetalPbr(128, true));
  }

  get waterNormal(): THREE.Texture {
    let t = this.singles.get('waterNormal');
    if (!t) {
      t = createWaterNormalTexture(128);
      this.singles.set('waterNormal', t);
    }
    return t;
  }

  get flameSprite(): THREE.Texture {
    let t = this.singles.get('flameSprite');
    if (!t) {
      t = createFlameSpriteTexture(128);
      this.singles.set('flameSprite', t);
    }
    return t;
  }

  get smokeSprite(): THREE.Texture {
    let t = this.singles.get('smokeSprite');
    if (!t) {
      t = createSmokeSpriteTexture(96);
      this.singles.set('smokeSprite', t);
    }
    return t;
  }

  disposeAll(): void {
    for (const s of this.sets.values()) {
      s.map.dispose();
      s.normalMap.dispose();
      s.roughnessMap.dispose();
    }
    this.sets.clear();
    for (const t of this.singles.values()) {
      t.dispose();
    }
    this.singles.clear();
  }
}

export const pbrTextures = new ProceduralPbrLibrary();
