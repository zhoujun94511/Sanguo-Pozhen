// Shared AssetManager with concurrent request deduplication, idempotent release,
// Meshopt offline decoding, and Section 2.3 Mobile WebView texture recovery.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CORE_ASSETS, WEAPON_GLB_SOURCES, type CoreAssetEntry } from './manifest';
import { setWeaponGlbProvider } from './weaponFactory';
import type { AssetId, AssetSource, WeaponGlbId } from '../types/contracts';
import type { GlbJsonManifest } from '../types/simContracts';

export interface TextureRecoveryDiag {
  recoveredCount: number;
  failedSlots: Array<{ materialIndex: number; slot: string; imageIndex: number; mime: string; reason: string }>;
  usedFallbackPath: boolean;
}

export interface LoadedAssetTemplate {
  assetId: AssetId;
  entry: CoreAssetEntry;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  /** Measured bind-pose body height (m) from feet to crown (excluding extra loose accessories). */
  measuredHeight: number;
  /** Y offset to place feet cleanly on ground y = 0. */
  feetOffsetY: number;
  /** Number of bones detected in primary skeleton. */
  jointCount: number;
  /** Recovery diagnostics from Section 2.3 WebView path. */
  textureDiag: TextureRecoveryDiag;
  /** Tracked textures created by fallback recovery for explicit disposal on last release. */
  recoveredTextures: THREE.Texture[];
}

export interface AssetHandle {
  readonly assetId: AssetId;
  readonly template: LoadedAssetTemplate;
  /** Create an independent skinned clone sharing GPU geometries & base textures. */
  instantiate(): THREE.Group;
  /** Idempotent release of this caller's lease. */
  release(): void;
}

interface CacheEntry {
  promise: Promise<LoadedAssetTemplate>;
  template?: LoadedAssetTemplate;
  refCount: number;
  failed: boolean;
}

interface GlbChunks {
  json: GlbJsonManifest | null;
  bin: Uint8Array | null;
}

/** Parse a binary GLB header to inspect JSON manifest and slice BIN image bytes safely. */
export function parseGlbChunks(buffer: ArrayBuffer): GlbChunks {
  const view = new DataView(buffer);
  if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) {
    throw new Error('Invalid GLB magic header');
  }
  let offset = 12;
  let json: GlbJsonManifest | null = null;
  let bin: Uint8Array | null = null;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buffer.byteLength, dataStart + chunkLen);
    if (chunkType === 0x4e4f534a) {
      const text = new TextDecoder().decode(new Uint8Array(buffer, dataStart, dataEnd - dataStart));
      json = JSON.parse(text);
    } else if (chunkType === 0x004e4942) {
      bin = new Uint8Array(buffer, dataStart, dataEnd - dataStart);
    }
    offset = dataStart + chunkLen;
  }
  return { json, bin };
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function decodeImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('HTMLImageElement failed to decode embedded GLB texture'));
    img.src = dataUrl;
  });
}

function mapGlFilter(v: number | undefined, fallback: THREE.TextureFilter): THREE.TextureFilter {
  switch (v) {
    case 9728:
      return THREE.NearestFilter;
    case 9729:
      return THREE.LinearFilter;
    case 9984:
      return THREE.NearestMipmapNearestFilter;
    case 9985:
      return THREE.LinearMipmapNearestFilter;
    case 9986:
      return THREE.NearestMipmapLinearFilter;
    case 9987:
      return THREE.LinearMipmapLinearFilter;
    default:
      return fallback;
  }
}

function mapGlWrap(v: number | undefined): THREE.Wrapping {
  switch (v) {
    case 33071:
      return THREE.ClampToEdgeWrapping;
    case 33648:
      return THREE.MirroredRepeatWrapping;
    default:
      return THREE.RepeatWrapping;
  }
}

/** Validate local-url is strictly same-origin and relative to current deployment path (no external CDN). */
export function assertLocalSameOriginUrl(url: string): void {
  if (url.startsWith('data:') || url.startsWith('blob:')) return;
  if (/^(https?:)?\/\//i.test(url)) {
    if (typeof window === 'undefined') {
      throw new Error(`External URL rejected in offline mode: ${url}`);
    }
    const resolved = new URL(url, window.location.href);
    if (resolved.origin !== window.location.origin) {
      throw new Error(`Cross-origin asset URL blocked: ${resolved.href}`);
    }
  }
}

export interface AssetManagerOptions {
  /** Test-only hook: simulate WebView texture decode failure on first pass to validate Section 2.3 recovery. */
  forceTextureDecodeFailure?: boolean;
  /** Custom loader override for deterministic unit testing. */
  customSourceReader?: (assetId: AssetId | WeaponGlbId, source: AssetSource) => Promise<ArrayBuffer>;
}

interface WeaponCacheEntry {
  promise: Promise<{ scene: THREE.Group; recoveredTextures: THREE.Texture[] }>;
  scene?: THREE.Group;
  recoveredTextures?: THREE.Texture[];
  failed: boolean;
}

export class AssetManager {
  private cache = new Map<AssetId, CacheEntry>();
  private weaponCache = new Map<WeaponGlbId, WeaponCacheEntry>();
  private options: AssetManagerOptions;
  private disposeGen = 0;

  constructor(options: AssetManagerOptions = {}) {
    this.options = options;
  }

  /** Synchronously return a previously preloaded artist weapon GLB template (null if not yet loaded). */
  getLoadedWeaponScene(id: WeaponGlbId): THREE.Group | null {
    return this.weaponCache.get(id)?.scene ?? null;
  }

  /** Preload and cache one or more static artist weapon GLBs with deduplication & WebView texture recovery. */
  async preloadWeapons(ids: WeaponGlbId[]): Promise<void> {
    if (ids.length === 0) return;
    await Promise.all(ids.map((id) => this.loadWeaponCached(id)));
  }

  private async loadWeaponCached(id: WeaponGlbId): Promise<THREE.Group> {
    const startGen = this.disposeGen;
    let entry = this.weaponCache.get(id);
    if (!entry || entry.failed) {
      const promise = this.loadWeaponGlb(id).catch((err) => {
        const cur = this.weaponCache.get(id);
        if (cur && cur.promise === promise) {
          cur.failed = true;
          this.weaponCache.delete(id);
        }
        throw err;
      });
      entry = { promise, failed: false };
      this.weaponCache.set(id, entry);
    }
    const res = await entry.promise;
    if (this.disposeGen !== startGen || this.weaponCache.get(id) !== entry) {
      this.disposeSceneResources(res.scene, res.recoveredTextures);
      throw new Error(`Weapon load cancelled by disposeAll(): ${id}`);
    }
    entry.scene = res.scene;
    entry.recoveredTextures = res.recoveredTextures;
    return res.scene;
  }

  private async loadWeaponGlb(id: WeaponGlbId): Promise<{ scene: THREE.Group; recoveredTextures: THREE.Texture[] }> {
    const source = WEAPON_GLB_SOURCES[id];
    if (!source) throw new Error(`Unknown weaponGlbId: ${id}`);
    const buffer = this.options.customSourceReader
      ? await this.options.customSourceReader(id, source)
      : source.kind === 'inline'
        ? await source.readBytes()
        : await (async () => {
            assertLocalSameOriginUrl(source.path);
            const resp = await fetch(source.path, { credentials: 'same-origin' });
            if (!resp.ok) throw new Error(`Failed to fetch weapon GLB ${id} (${source.path}): HTTP ${resp.status}`);
            return resp.arrayBuffer();
          })();

    const chunks = parseGlbChunks(buffer);
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf: GLTF = await new Promise((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });

    const recoveredTextures: THREE.Texture[] = [];
    await this.recoverMissingTextures(gltf, chunks, recoveredTextures);
    return { scene: gltf.scene, recoveredTextures };
  }

  setOptions(partial: Partial<AssetManagerOptions>): void {
    Object.assign(this.options, partial);
  }

  getActiveRefCount(assetId: AssetId): number {
    return this.cache.get(assetId)?.refCount ?? 0;
  }

  getLoadedCount(): number {
    let n = 0;
    for (const e of this.cache.values()) {
      if (e.template) n++;
    }
    return n;
  }

  /**
   * Acquire a shared GLB asset template by logical ID.
   * Deduplicates concurrent loads; failed entries are evicted so callers can retry cleanly.
   */
  async acquire(assetId: AssetId): Promise<AssetHandle> {
    const entry = CORE_ASSETS[assetId];
    if (!entry) {
      throw new Error(`Unknown assetId: ${assetId}`);
    }

    let cached = this.cache.get(assetId);
    if (!cached || cached.failed) {
      const promise = this.loadAsset(assetId, entry).catch((err) => {
        const cur = this.cache.get(assetId);
        if (cur && cur.promise === promise) {
          cur.failed = true;
          this.cache.delete(assetId);
        }
        throw err;
      });
      cached = { promise, refCount: 0, failed: false };
      this.cache.set(assetId, cached);
    }

    cached.refCount++;
    let released = false;

    try {
      const template = await cached.promise;
      // Guard against disposeAll() invalidating the cache while this load was in-flight
      if (this.cache.get(assetId) !== cached) {
        this.disposeTemplate(template);
        throw new Error(`Asset load cancelled because cache was disposed: ${assetId}`);
      }
      cached.template = template;

      return {
        assetId,
        template,
        instantiate: () => {
          const cloned = cloneSkinned(template.scene) as THREE.Group;
          cloned.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              mesh.frustumCulled = true;
            }
          });
          return cloned;
        },
        release: () => {
          if (released) return;
          released = true;
          this.releaseAsset(assetId);
        },
      };
    } catch (err) {
      if (!released) {
        released = true;
        // Only decrement refCount if this cache entry is still the active entry for assetId
        if (this.cache.get(assetId) === cached) {
          this.releaseAsset(assetId);
        }
      }
      throw err;
    }
  }

  private releaseAsset(assetId: AssetId): void {
    const cached = this.cache.get(assetId);
    if (!cached) return;
    cached.refCount = Math.max(0, cached.refCount - 1);
    if (cached.refCount === 0 && cached.template) {
      this.disposeTemplate(cached.template);
      this.cache.delete(assetId);
    }
  }

  private disposeSceneResources(scene: THREE.Group, recoveredTextures: THREE.Texture[] = []): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>(recoveredTextures);

    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        const list = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of list) {
          if (!mat) continue;
          mats.add(mat);
          const std = mat as THREE.MeshStandardMaterial;
          for (const t of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap, std.emissiveMap]) {
            if (t) texs.add(t);
          }
        }
      }
    });

    for (const g of geos) g.dispose();
    for (const t of texs) t.dispose();
    for (const m of mats) m.dispose();
  }

  private disposeTemplate(tpl: LoadedAssetTemplate): void {
    this.disposeSceneResources(tpl.scene, tpl.recoveredTextures);
  }

  disposeAll(): void {
    this.disposeGen++;
    for (const cached of this.cache.values()) {
      if (cached.template) {
        this.disposeTemplate(cached.template);
      }
    }
    this.cache.clear();
    for (const w of this.weaponCache.values()) {
      if (w.scene) {
        this.disposeSceneResources(w.scene, w.recoveredTextures || []);
      }
    }
    this.weaponCache.clear();
  }

  private async readSourceBytes(assetId: AssetId, source: AssetSource): Promise<ArrayBuffer> {
    if (this.options.customSourceReader) {
      return this.options.customSourceReader(assetId, source);
    }
    if (source.kind === 'inline') {
      return source.readBytes();
    }
    assertLocalSameOriginUrl(source.path);
    const resp = await fetch(source.path, { credentials: 'same-origin' });
    if (!resp.ok) {
      throw new Error(`Failed to fetch local asset ${assetId} (${source.path}): HTTP ${resp.status}`);
    }
    return resp.arrayBuffer();
  }

  private async loadAsset(assetId: AssetId, entry: CoreAssetEntry): Promise<LoadedAssetTemplate> {
    const buffer = await this.readSourceBytes(assetId, entry.source);
    const chunks = parseGlbChunks(buffer);

    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    const gltf: GLTF = await new Promise((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });

    // Optional test injection: clear decoded texture slots to exercise Section 2.3 WebView recovery
    if (this.options.forceTextureDecodeFailure) {
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const list = Array.isArray((obj as THREE.Mesh).material)
            ? ((obj as THREE.Mesh).material as THREE.Material[])
            : [(obj as THREE.Mesh).material as THREE.Material];
          for (const mat of list) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std?.isMeshStandardMaterial) {
              std.map = null;
              std.normalMap = null;
              std.roughnessMap = null;
              std.metalnessMap = null;
              std.needsUpdate = true;
            }
          }
        }
      });
    }

    const recoveredTextures: THREE.Texture[] = [];
    const textureDiag = await this.recoverMissingTextures(gltf, chunks, recoveredTextures);

    // Measure bind-pose bounding box & skeleton joint count
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const measuredHeight = Math.max(0.1, box.max.y - box.min.y);
    const feetOffsetY = -box.min.y;

    let jointCount = 0;
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const skel = (obj as THREE.SkinnedMesh).skeleton;
        if (skel && skel.bones.length > jointCount) {
          jointCount = skel.bones.length;
        }
      }
    });

    return {
      assetId,
      entry,
      scene: gltf.scene,
      animations: gltf.animations || [],
      measuredHeight,
      feetOffsetY,
      jointCount,
      textureDiag,
      recoveredTextures,
    };
  }

  /**
   * Section 2.3 Mobile WebView texture recovery:
   * Inspects declared glTF materials/textures/images vs decoded Three.js material slots.
   * For any declared image whose slot came back null or missing image data, slices the embedded
   * PNG/JPEG/WebP bytes from the GLB BIN chunk and restores via data URL + HTMLImageElement (flipY=false).
   */
  private async recoverMissingTextures(
    gltf: GLTF,
    chunks: GlbChunks,
    recoveredOut: THREE.Texture[]
  ): Promise<TextureRecoveryDiag> {
    const diag: TextureRecoveryDiag = {
      recoveredCount: 0,
      failedSlots: [],
      usedFallbackPath: false,
    };
    const json = chunks.json;
    const bin = chunks.bin;
    if (!json || !bin || !Array.isArray(json.materials) || !Array.isArray(json.textures) || !Array.isArray(json.images)) {
      return diag;
    }

    // Collect Three.js materials in scene order
    const sceneMats: THREE.MeshStandardMaterial[] = [];
    const seenMats = new Set<THREE.Material>();
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const list = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        for (const m of list) {
          if (m && !seenMats.has(m) && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            seenMats.add(m);
            sceneMats.push(m as THREE.MeshStandardMaterial);
          }
        }
      }
    });

    // Shared decoded HTMLImageElement cache per image index (Section 2.3: share decoded source across slots)
    const decodedImages = new Map<number, HTMLImageElement | null>();

    const loadImageByIndex = async (imgIdx: number): Promise<{ img: HTMLImageElement | null; mime: string; reason?: string }> => {
      const imgDef = json.images?.[imgIdx];
      if (!imgDef) return { img: null, mime: 'unknown', reason: 'Image index out of bounds' };
      const mime: string = imgDef.mimeType || 'image/png';
      if (decodedImages.has(imgIdx)) {
        return { img: decodedImages.get(imgIdx) || null, mime };
      }
      if (typeof Image === 'undefined') {
        decodedImages.set(imgIdx, null);
        return { img: null, mime, reason: 'Headless environment without HTMLImageElement' };
      }
      const bvIdx = imgDef.bufferView;
      const bv = typeof bvIdx === 'number' ? json.bufferViews?.[bvIdx] : null;
      if (!bv) {
        decodedImages.set(imgIdx, null);
        return { img: null, mime, reason: 'Missing bufferView for embedded image' };
      }
      const byteOffset = bv.byteOffset ?? 0;
      const byteLength = bv.byteLength ?? 0;
      if (byteOffset < 0 || byteLength <= 0 || byteOffset + byteLength > bin.byteLength) {
        decodedImages.set(imgIdx, null);
        return { img: null, mime, reason: `BIN bounds exceeded (${byteOffset}+${byteLength} > ${bin.byteLength})` };
      }
      const slice = bin.subarray(byteOffset, byteOffset + byteLength);
      const dataUrl = `data:${mime};base64,${bytesToBase64(slice)}`;
      // Bounded retry (max 2 attempts)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const img = await decodeImageElement(dataUrl);
          decodedImages.set(imgIdx, img);
          return { img, mime };
        } catch {
          /* retry once */
        }
      }
      decodedImages.set(imgIdx, null);
      return { img: null, mime, reason: 'HTMLImageElement decode failed after retry' };
    };

    const buildTexture = (
      img: HTMLImageElement,
      texIdx: number,
      texInfo: { texCoord?: number; extensions?: { KHR_texture_transform?: { offset?: number[]; scale?: number[]; rotation?: number } } },
      isColorSrgb: boolean
    ): THREE.Texture => {
      const texDef = json.textures?.[texIdx] || {};
      const sampler = typeof texDef.sampler === 'number' ? json.samplers?.[texDef.sampler] || {} : {};
      const texture = new THREE.Texture(img);
      texture.flipY = false; // glTF convention
      texture.colorSpace = isColorSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.magFilter = mapGlFilter(sampler.magFilter, THREE.LinearFilter) as THREE.MagnificationTextureFilter;
      texture.minFilter = mapGlFilter(sampler.minFilter, THREE.LinearMipmapLinearFilter);
      texture.wrapS = mapGlWrap(sampler.wrapS);
      texture.wrapT = mapGlWrap(sampler.wrapT);
      texture.channel = texInfo.texCoord ?? 0;

      const xform = texInfo.extensions?.KHR_texture_transform;
      if (xform) {
        if (xform.offset) texture.offset.set(xform.offset[0] ?? 0, xform.offset[1] ?? 0);
        if (xform.scale) texture.repeat.set(xform.scale[0] ?? 1, xform.scale[1] ?? 1);
        if (typeof xform.rotation === 'number') texture.rotation = xform.rotation;
      }
      texture.needsUpdate = true;
      recoveredOut.push(texture);
      return texture;
    };

    const isTexValid = (t: THREE.Texture | null | undefined): boolean => {
      if (!t) return false;
      const img = t.image as { width?: number; height?: number } | undefined;
      return !!img && (img.width ?? 1) > 0 && (img.height ?? 1) > 0;
    };

    for (let mi = 0; mi < json.materials.length; mi++) {
      const matDef = json.materials[mi];
      const mat = sceneMats.find((m) => matDef.name && m.name === matDef.name) || sceneMats[mi];
      if (!mat) continue;

      const slotSpecs: Array<{
        slot: 'map' | 'normalMap' | 'roughnessMap' | 'emissiveMap' | 'aoMap';
        info: { index: number; texCoord?: number; extensions?: Record<string, unknown> } | undefined;
        srgb: boolean;
        alsoMetalness?: boolean;
      }> = [
        { slot: 'map', info: matDef.pbrMetallicRoughness?.baseColorTexture, srgb: true },
        { slot: 'normalMap', info: matDef.normalTexture, srgb: false },
        { slot: 'roughnessMap', info: matDef.pbrMetallicRoughness?.metallicRoughnessTexture, srgb: false, alsoMetalness: true },
        { slot: 'emissiveMap', info: matDef.emissiveTexture, srgb: true },
        { slot: 'aoMap', info: matDef.occlusionTexture, srgb: false },
      ];

      for (const spec of slotSpecs) {
        if (!spec.info || typeof spec.info.index !== 'number') continue;
        const currentTex = mat[spec.slot];
        if (isTexValid(currentTex)) continue;

        diag.usedFallbackPath = true;
        const texDef = json.textures[spec.info.index];
        const imgIdx = texDef?.source;
        if (typeof imgIdx !== 'number') {
          diag.failedSlots.push({
            materialIndex: mi,
            slot: spec.slot,
            imageIndex: -1,
            mime: 'unknown',
            reason: 'Texture has no source image index',
          });
          continue;
        }
        const { img, mime, reason } = await loadImageByIndex(imgIdx);
        if (!img) {
          diag.failedSlots.push({
            materialIndex: mi,
            slot: spec.slot,
            imageIndex: imgIdx,
            mime,
            reason: reason || 'Decode failed',
          });
          continue;
        }

        const restored = buildTexture(
          img,
          spec.info.index,
          spec.info as { texCoord?: number; extensions?: { KHR_texture_transform?: { offset?: number[]; scale?: number[]; rotation?: number } } },
          spec.srgb
        );
        mat[spec.slot] = restored;
        if (spec.alsoMetalness) {
          mat.metalnessMap = restored;
        }
        mat.needsUpdate = true;
        diag.recoveredCount++;
      }
    }

    return diag;
  }
}

export const assetManager = new AssetManager();
setWeaponGlbProvider((id) => assetManager.getLoadedWeaponScene(id));
