import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, resample, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcModelDir = path.join(rootDir, 'resources', 'models');
const srcWeaponDir = path.join(rootDir, 'resources', 'weapon');
const srcLogoDir = path.join(rootDir, 'resources', 'logo');
const outModelDir = path.join(rootDir, 'src', 'assets', 'models');
const outWeaponDir = path.join(rootDir, 'src', 'assets', 'weapons');
const outLogoDir = path.join(rootDir, 'src', 'assets', 'logo');
const outFontDir = path.join(rootDir, 'src', 'assets', 'fonts');

/**
 * 表 3 · 美术 3D 武器 GLB 清单与构建期自动清洗规范
 */
export const RUNTIME_WEAPON_SPECS = [
  { weaponGlbId: 'weapon_liubei', sourceFile: 'weapon_liubei.glb', outputFile: 'weapon_liubei.glb', mode: 'single' },
  { weaponGlbId: 'weapon_guanyu', sourceFile: 'weapon_guanyu.glb', outputFile: 'weapon_guanyu.glb', mode: 'single' },
  { weaponGlbId: 'weapon_zhangfei', sourceFile: 'weapon_zhangfei.glb', outputFile: 'weapon_zhangfei.glb', mode: 'single' },
  { weaponGlbId: 'weapon_zhaoyun', sourceFile: 'weapon_zhaoyun.glb', outputFile: 'weapon_zhaoyun.glb', mode: 'single' },
  { weaponGlbId: 'weapon_zhuge', sourceFile: 'weapon_zhuge.glb', outputFile: 'weapon_zhuge.glb', mode: 'single' },
  { weaponGlbId: 'weapon_lubu', sourceFile: 'weapon_lubu.glb', outputFile: 'weapon_lubu.glb', mode: 'single', metallicOverride: 0.46, roughnessOverride: 0.38 },
  { weaponGlbId: 'weapon_huangzhong', sourceFile: 'weapon_huangzhong.glb', outputFile: 'weapon_huangzhong.glb', mode: 'split_bow_arrow' },
  { weaponGlbId: 'weapon_huangzhong02', sourceFile: 'weapon_huangzhong02.glb', outputFile: 'weapon_huangzhong02.glb', mode: 'filter_quiver' },
  { weaponGlbId: 'weapon_shield_minion', sourceFile: 'weapon_shield_minion.glb', outputFile: 'weapon_shield_minion.glb', mode: 'filter_front_shield' },
];

/**
 * 表 1 · 七个核心实体映射与动作树并集裁剪清单
 * 严格按所有使用者（含表 2 派生角色、Boss 与可玩形态）的动作树并集保留 clip。
 */
export const RUNTIME_GLB_SPECS = [
  {
    assetId: 'char_liubei',
    sourceFile: 'hero_liubei.glb',
    outputFile: 'hero_liubei.glb',
    users: ['liubei', 'caocao'],
    keepClips: [
      'wait.001',
      'walk.001',
      'run.001',
      'slash.001',
      'chop.001',
      'dive.001',
      'flip.001',
      'cast_a_spell.001',
      'angry_01.001',
      'hit_to_body_02.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_guanyu',
    sourceFile: 'hero_guanyu.glb',
    outputFile: 'hero_guanyu.glb',
    users: ['guanyu', 'huangzhong', 'xiahouyuan'],
    keepClips: [
      'wait.001',
      'standing_relax.001',
      'run.001',
      'chop.001',
      'cast_a_spell.001',
      'angry_02.001',
      'hit_to_body_01.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_zhangfei',
    sourceFile: 'hero_zhangfei.glb',
    outputFile: 'hero_zhangfei.glb',
    users: ['zhangfei', 'xiahoudun'],
    keepClips: [
      'wait.001',
      'run.001',
      'chop.001',
      'slash.001',
      'box_02.001',
      'dive.001',
      'fall.001',
      'angry_01.001',
      'hit_to_body_01.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_zhaoyun',
    sourceFile: 'hero_zhaoyun.glb',
    outputFile: 'hero_zhaoyun.glb',
    users: ['zhaoyun', 'zhangliao'],
    keepClips: [
      'wait.001',
      'slash.001',
      'chop.001',
      'cast_a_spell.001',
      'dive.001',
      'fall.001',
      'angry_02.001',
      'hit_to_body_01.001',
      'defeat_03.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_zhuge',
    sourceFile: 'hero_zhugeliang.glb',
    outputFile: 'hero_zhuge.glb',
    users: ['zhugeliang'],
    keepClips: [
      'wait.001',
      'run.001',
      'cast_a_spell.001',
      'slash.001',
      'chop.001',
      'angry_01.001',
      'hit_to_body_01.001',
      'defeat_03.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_lubu',
    sourceFile: 'hero_lvbu.glb',
    outputFile: 'boss_lubu.glb',
    users: ['lubu', 'boss_lubu'],
    keepClips: [
      'idle.001',
      'wait.001',
      'slash.001',
      'box_01.001',
      'turn.001',
      'dive.001',
      'cast_a_spell.001',
      'angry_01.001',
      'hit_to_body_01.001',
    ],
    texMax: { base: 768, normal: 512, mr: 512 },
  },
  {
    assetId: 'char_minion',
    sourceFile: 'minion_base.glb',
    outputFile: 'minion_base.glb',
    users: ['swordman', 'spearman', 'shieldman', 'captain', 'bearer', 'officer'],
    keepClips: ['idle', 'chop', 'hit_to_body_01', 'fall'],
    texMax: { base: 512, normal: 256, mr: 256 },
  },
];

const FINGER_OR_END_RE = /(Index|Middle|Ring|Pinky|Thumb|Toe_End|HeadTop_End)/i;

async function optimizeLogoAndFonts() {
  fs.mkdirSync(outLogoDir, { recursive: true });
  fs.mkdirSync(outFontDir, { recursive: true });

  const emblemSrc = path.join(srcLogoDir, '三国·破阵圆印徽章.png');
  const wordmarkSrc = path.join(srcLogoDir, '三国·破阵古印字标.png');
  const fontSrc = path.join(rootDir, 'resources', 'fonts', 'brush.woff2');

  if (fs.existsSync(emblemSrc)) {
    await sharp(emblemSrc)
      .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9, palette: true, quality: 88 })
      .toFile(path.join(outLogoDir, 'emblem.png'));

    await sharp(emblemSrc)
      .resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9, palette: true, quality: 85 })
      .toFile(path.join(outLogoDir, 'favicon.png'));
  }

  if (fs.existsSync(wordmarkSrc)) {
    await sharp(wordmarkSrc)
      .resize(640, 214, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9, palette: true, quality: 88 })
      .toFile(path.join(outLogoDir, 'wordmark.png'));
  }

  if (fs.existsSync(fontSrc)) {
    fs.copyFileSync(fontSrc, path.join(outFontDir, 'brush.woff2'));
  }
}

async function optimizeTextures(doc, texMax) {
  const materials = doc.getRoot().listMaterials();
  const slotByTex = new Map();
  for (const mat of materials) {
    const bc = mat.getBaseColorTexture();
    const nm = mat.getNormalTexture();
    const mr = mat.getMetallicRoughnessTexture();
    if (bc) slotByTex.set(bc, 'base');
    if (nm) slotByTex.set(nm, 'normal');
    if (mr) slotByTex.set(mr, 'mr');
  }

  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage();
    if (!img) continue;
    const slot = slotByTex.get(tex) || 'base';

    if (slot === 'base' && (texMax?.base ?? 512) >= 768) {
      // Upscale hero 512x512 Tripo atlas -> 1024x1024 with Lanczos3 + restrained edge sharpening +
      // 4:4:4 chroma preservation so tiny facial UV islands (pupils, irises, brows, armor scale engravings)
      // render crisp under close-up cameras and angled anisotropic filtering instead of blurry bilinear mush.
      const meta = await sharp(Buffer.from(img)).metadata();
      const targetSize = Math.max(1024, meta.width || 512);
      const enhancedBuf = await sharp(Buffer.from(img))
        .resize(targetSize, targetSize, { kernel: 'lanczos3' })
        .sharpen({ sigma: 0.72, m1: 0.75, m2: 1.55 })
        .modulate({ saturation: 1.07 })
        .jpeg({ quality: 91, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer();
      tex.setImage(new Uint8Array(enhancedBuf));
      tex.setMimeType('image/jpeg');
      continue;
    }

    // Preserve original normalMap (and minion baseColor) byte-for-byte with zero generational loss.
    if (slot === 'base' || slot === 'normal') {
      continue;
    }

    // For metallicRoughness (435 KB lossless PNG), encode with 4:4:4 chroma subsampling disabled
    // at Q=96 so G (roughness) and B (metallic) channels NEVER bleed across adjacent skin/metal UV islands.
    const outBuf = await sharp(Buffer.from(img))
      .jpeg({ quality: 96, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toBuffer();

    if (outBuf.length < img.byteLength) {
      tex.setImage(new Uint8Array(outBuf));
      tex.setMimeType('image/jpeg');
    }
  }
}

/**
 * Surgical 3D-to-UV eye & face calibration for Zhao Yun (`char_zhaoyun`):
 * - Projects exact 3D eye-socket triangles into the 1024x1024 baseColor atlas to paint crisp,
 *   deep obsidian-black East-Asian irises/pupils (replacing Tripo's washed-out pale grey-blue eyes).
 * - Clamps metallic=0 and raises roughness>=0.78 on front facial skin in the metallicRoughness atlas
 *   so Zhao Yun's handsome face renders with natural matte skin instead of shiny plastic glare.
 */
async function enhanceZhaoYunEyesAndFace(doc) {
  const mesh = doc.getRoot().listMeshes()[0];
  const mat = doc.getRoot().listMaterials()[0];
  if (!mesh || !mat) return;
  const prim = mesh.listPrimitives()[0];
  if (!prim) return;
  const posAttr = prim.getAttribute('POSITION');
  const uvAttr = prim.getAttribute('TEXCOORD_0');
  const idxAttr = prim.getIndices();
  const baseTex = mat.getBaseColorTexture();
  const mrTex = mat.getMetallicRoughnessTexture();
  if (!posAttr || !uvAttr || !idxAttr || !baseTex) return;

  let minY = Infinity;
  let maxY = -Infinity;
  const tmpP = [0, 0, 0];
  for (let i = 0; i < posAttr.getCount(); i++) {
    posAttr.getElement(i, tmpP);
    if (tmpP[1] < minY) minY = tmpP[1];
    if (tmpP[1] > maxY) maxY = tmpP[1];
  }
  const H = Math.max(0.001, maxY - minY);

  const baseRaw = await sharp(Buffer.from(baseTex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bw = baseRaw.info.width;
  const bh = baseRaw.info.height;
  const bd = baseRaw.data;

  let mrRaw = null;
  if (mrTex && mrTex.getImage()) {
    mrRaw = await sharp(Buffer.from(mrTex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  }

  // Exact 3D eye centers calibrated from hero_zhaoyun.glb mesh (H = 2.0, minY = -1.0)
  const eyes = [
    { cx: -0.0182 * H, cy: minY + 0.8816 * H }, // character right eye (viewer left)
    { cx: 0.0156 * H, cy: minY + 0.8815 * H },  // character left eye (viewer right)
  ];
  const rxIris = 0.0041 * H;
  const ryIris = 0.0033 * H;

  const p0 = [0, 0, 0], p1 = [0, 0, 0], p2 = [0, 0, 0];
  const u0 = [0, 0], u1 = [0, 0], u2 = [0, 0];
  const eyeTouched = new Uint8Array(bw * bh);
  const triCount = idxAttr.getCount() / 3;

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idxAttr.getScalar(t * 3);
    const i1 = idxAttr.getScalar(t * 3 + 1);
    const i2 = idxAttr.getScalar(t * 3 + 2);
    posAttr.getElement(i0, p0);
    posAttr.getElement(i1, p1);
    posAttr.getElement(i2, p2);

    const triMaxZ = Math.max(p0[2], p1[2], p2[2]);
    const triMinY = Math.min(p0[1], p1[1], p2[1]);
    const triMaxY = Math.max(p0[1], p1[1], p2[1]);
    const triMinX = Math.min(p0[0], p1[0], p2[0]);
    const triMaxX = Math.max(p0[0], p1[0], p2[0]);
    if (triMaxZ < 0.04 * H) continue;
    if (triMaxY < minY + 0.77 * H || triMinY > minY + 0.905 * H) continue;
    if (triMinX > 0.055 * H || triMaxX < -0.055 * H) continue;

    uvAttr.getElement(i0, u0);
    uvAttr.getElement(i1, u1);
    uvAttr.getElement(i2, u2);

    // 1. Matte natural facial skin on MR texture (eliminates shiny wet-plastic glare on face & eyes)
    if (mrRaw) {
      const mw = mrRaw.info.width;
      const mh = mrRaw.info.height;
      const md = mrRaw.data;
      const x0 = u0[0] * mw, y0 = u0[1] * mh;
      const x1 = u1[0] * mw, y1 = u1[1] * mh;
      const x2 = u2[0] * mw, y2 = u2[1] * mh;
      const minPx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1);
      const maxPx = Math.min(mw - 1, Math.ceil(Math.max(x0, x1, x2)) + 1);
      const minPy = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1);
      const maxPy = Math.min(mh - 1, Math.ceil(Math.max(y0, y1, y2)) + 1);
      const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
      if (Math.abs(denom) > 1e-6) {
        for (let py = minPy; py <= maxPy; py++) {
          for (let px = minPx; px <= maxPx; px++) {
            const a = ((y1 - y2) * (px + 0.5 - x2) + (x2 - x1) * (py + 0.5 - y2)) / denom;
            const b = ((y2 - y0) * (px + 0.5 - x2) + (x0 - x2) * (py + 0.5 - y2)) / denom;
            const c = 1 - a - b;
            if (a < -0.15 || b < -0.15 || c < -0.15) continue;
            const wx = a * p0[0] + b * p1[0] + c * p2[0];
            const wy = a * p0[1] + b * p1[1] + c * p2[1];
            const wz = a * p0[2] + b * p1[2] + c * p2[2];
            const yn = (wy - minY) / H;
            // Inside central face/neck oval (strictly inside silver helmet cheeks)
            if (wz > 0.05 * H && yn >= 0.775 && yn <= 0.896 && Math.abs(wx) <= 0.038 * H) {
              const mi = (py * mw + px) * 4;
              md[mi + 2] = 0; // metallic = 0 (zero chrome skin!)
              if (md[mi + 1] < 204) md[mi + 1] = 204; // roughness >= 0.80 (natural matte skin)
            }
          }
        }
      }
    }

    // 2. Crisp jet-black East-Asian pupils & irises in baseColor texture
    if (triMaxZ < 0.062 * H || triMaxY < minY + 0.873 * H || triMinY > minY + 0.893 * H) continue;
    const x0 = u0[0] * bw, y0 = u0[1] * bh;
    const x1 = u1[0] * bw, y1 = u1[1] * bh;
    const x2 = u2[0] * bw, y2 = u2[1] * bh;
    const minPx = Math.max(0, Math.floor(Math.min(x0, x1, x2)) - 1);
    const maxPx = Math.min(bw - 1, Math.ceil(Math.max(x0, x1, x2)) + 1);
    const minPy = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 1);
    const maxPy = Math.min(bh - 1, Math.ceil(Math.max(y0, y1, y2)) + 1);
    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 1e-6) continue;

    for (let py = minPy; py <= maxPy; py++) {
      for (let px = minPx; px <= maxPx; px++) {
        const a = ((y1 - y2) * (px + 0.5 - x2) + (x2 - x1) * (py + 0.5 - y2)) / denom;
        const b = ((y2 - y0) * (px + 0.5 - x2) + (x0 - x2) * (py + 0.5 - y2)) / denom;
        const c = 1 - a - b;
        if (a < -0.18 || b < -0.18 || c < -0.18) continue;
        const wx = a * p0[0] + b * p1[0] + c * p2[0];
        const wy = a * p0[1] + b * p1[1] + c * p2[1];
        const wz = a * p0[2] + b * p1[2] + c * p2[2];
        if (wz < 0.065 * H) continue;

        for (let e = 0; e < 2; e++) {
          const eye = eyes[e];
          const dx = wx - eye.cx;
          const dy = wy - eye.cy;
          if (Math.abs(dx) > 0.011 * H || Math.abs(dy) > 0.006 * H) continue;

          const pIdx = py * bw + px;
          const bi = pIdx * 4;
          const dIris = Math.hypot(dx / rxIris, dy / ryIris);

          if (dIris < 1.15) {
            const blend = 1 - smoothstep(0.76, 1.12, dIris);
            // Deep obsidian-black iris & pupil (darkest core, deep espresso-black limbal ring)
            const isCore = dIris < 0.62;
            let tr = isCore ? 10 : 20;
            let tg = isCore ? 10 : 16;
            let tb = isCore ? 14 : 18;
            // Subtle crisp specular catchlight on upper-right edge of iris so eyes look sharp & alive
            const dGlint = Math.hypot((dx - 0.0014 * H) / (0.0011 * H), (dy - 0.0011 * H) / (0.0011 * H));
            if (dGlint < 1.0) {
              const gMix = (1 - dGlint) * 0.65;
              tr = tr * (1 - gMix) + 215 * gMix;
              tg = tg * (1 - gMix) + 220 * gMix;
              tb = tb * (1 - gMix) + 230 * gMix;
            }
            bd[bi] = Math.round(bd[bi] * (1 - blend) + tr * blend);
            bd[bi + 1] = Math.round(bd[bi + 1] * (1 - blend) + tg * blend);
            bd[bi + 2] = Math.round(bd[bi + 2] * (1 - blend) + tb * blend);
            eyeTouched[pIdx] = 1;
          } else if (Math.abs(dx) < 0.009 * H && dy > 0.0022 * H && dy < 0.0046 * H && !eyeTouched[pIdx]) {
            // Crisp dark upper lashline framing the black iris cleanly
            const lashMix = (1 - Math.abs(dx) / (0.009 * H)) * 0.48;
            bd[bi] = Math.round(bd[bi] * (1 - lashMix) + 24 * lashMix);
            bd[bi + 1] = Math.round(bd[bi + 1] * (1 - lashMix) + 18 * lashMix);
            bd[bi + 2] = Math.round(bd[bi + 2] * (1 - lashMix) + 18 * lashMix);
          } else if (Math.abs(dx) < 0.0085 * H && Math.abs(dy) < 0.0026 * H && !eyeTouched[pIdx]) {
            // Clean natural warm sclera beside the jet-black iris (only non-warm-skin eye pixels)
            const r = bd[bi], g = bd[bi + 1], bVal = bd[bi + 2];
            const isWarmSkin = r > 125 && r - bVal > 28 && r > g * 1.14;
            if (!isWarmSkin) {
              bd[bi] = Math.round(r * 0.45 + 210 * 0.55);
              bd[bi + 1] = Math.round(g * 0.45 + 202 * 0.55);
              bd[bi + 2] = Math.round(bVal * 0.45 + 196 * 0.55);
            }
          }
        }
      }
    }
  }

  const outBaseBuf = await sharp(bd, { raw: { width: bw, height: bh, channels: 4 } })
    .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toBuffer();
  baseTex.setImage(new Uint8Array(outBaseBuf));
  baseTex.setMimeType('image/jpeg');

  if (mrRaw && mrTex) {
    const outMrBuf = await sharp(mrRaw.data, { raw: { width: mrRaw.info.width, height: mrRaw.info.height, channels: 4 } })
      .jpeg({ quality: 96, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toBuffer();
    mrTex.setImage(new Uint8Array(outMrBuf));
    mrTex.setMimeType('image/jpeg');
  }
}

function pruneAnimationsAndChannels(doc, keepClips) {
  const keepSet = new Set(keepClips);
  const kept = [];
  const removed = [];

  for (const anim of doc.getRoot().listAnimations()) {
    const name = anim.getName();
    if (!keepSet.has(name)) {
      removed.push(name);
      anim.dispose();
      continue;
    }
    kept.push(name);
    for (const ch of anim.listChannels()) {
      const targetNode = ch.getTargetNode();
      const targetName = targetNode ? targetNode.getName() : '';
      const targetPath = ch.getTargetPath();
      // Drop redundant scale tracks on bones and micro finger/end-effector channels (keeps all main limbs, spine, head, hips)
      if (targetPath === 'scale') {
        ch.dispose();
        continue;
      }
      if (FINGER_OR_END_RE.test(targetName)) {
        ch.dispose();
        continue;
      }
      // Drop non-Hips translation tracks (standard Mixamo bones rotate in place; Hips translation preserves hip sway/bob!)
      if (targetPath === 'translation' && !/hips/i.test(targetName)) {
        ch.dispose();
        continue;
      }
    }
  }

  const missing = keepClips.filter((c) => !kept.includes(c));
  return { kept, removed, missing };
}

function extractSubsetPrimitive(doc, srcPrim, keptTriIndices, offsetXYZ = [0, 0, 0]) {
  const srcIdx = srcPrim.getIndices();
  const vertMap = new Map();
  const usedVerts = [];
  const newIndices = [];

  for (const t of keptTriIndices) {
    for (let k = 0; k < 3; k++) {
      const oldV = srcIdx.getScalar(t * 3 + k);
      let newV = vertMap.get(oldV);
      if (newV === undefined) {
        newV = usedVerts.length;
        vertMap.set(oldV, newV);
        usedVerts.push(oldV);
      }
      newIndices.push(newV);
    }
  }

  const buffer = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const newPrim = doc.createPrimitive();
  newPrim.setMaterial(srcPrim.getMaterial());
  newPrim.setMode(srcPrim.getMode());

  const idxArr = usedVerts.length > 65535 ? new Uint32Array(newIndices) : new Uint16Array(newIndices);
  newPrim.setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(idxArr));

  for (const semantic of srcPrim.listSemantics()) {
    const srcAttr = srcPrim.getAttribute(semantic);
    const elemSize = srcAttr.getElementSize();
    const outArr = new Float32Array(usedVerts.length * elemSize);
    const tmp = new Array(elemSize).fill(0);
    for (let i = 0; i < usedVerts.length; i++) {
      srcAttr.getElement(usedVerts[i], tmp);
      if (semantic === 'POSITION') {
        tmp[0] -= offsetXYZ[0];
        tmp[1] -= offsetXYZ[1];
        tmp[2] -= offsetXYZ[2];
      }
      for (let c = 0; c < elemSize; c++) {
        outArr[i * elemSize + c] = tmp[c];
      }
    }
    const newAttr = doc.createAccessor().setBuffer(buffer).setType(srcAttr.getType()).setArray(outArr);
    newPrim.setAttribute(semantic, newAttr);
  }
  return newPrim;
}

function clusterTrianglesByIslands(prim) {
  const pos = prim.getAttribute('POSITION');
  const idx = prim.getIndices();
  const nVerts = pos.getCount();
  const nTris = idx.getCount() / 3;
  const parent = new Int32Array(nVerts);
  for (let i = 0; i < nVerts; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const posMap = new Map();
  const p = [0, 0, 0];
  for (let i = 0; i < nVerts; i++) {
    pos.getElement(i, p);
    const key = `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;
    const prev = posMap.get(key);
    if (prev !== undefined) union(i, prev);
    else posMap.set(key, i);
  }

  for (let t = 0; t < nTris; t++) {
    const a = idx.getScalar(t * 3);
    const b = idx.getScalar(t * 3 + 1);
    const c = idx.getScalar(t * 3 + 2);
    union(a, b);
    union(b, c);
  }

  const islands = new Map();
  for (let t = 0; t < nTris; t++) {
    const a = idx.getScalar(t * 3);
    const b = idx.getScalar(t * 3 + 1);
    const c = idx.getScalar(t * 3 + 2);
    const root = find(a);
    let isl = islands.get(root);
    if (!isl) {
      isl = { tris: [], min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
      islands.set(root, isl);
    }
    isl.tris.push(t);
    for (const v of [a, b, c]) {
      pos.getElement(v, p);
      for (let k = 0; k < 3; k++) {
        if (p[k] < isl.min[k]) isl.min[k] = p[k];
        if (p[k] > isl.max[k]) isl.max[k] = p[k];
      }
    }
  }
  for (const isl of islands.values()) {
    isl.center = [
      (isl.min[0] + isl.max[0]) * 0.5,
      (isl.min[1] + isl.max[1]) * 0.5,
      (isl.min[2] + isl.max[2]) * 0.5,
    ];
  }
  return [...islands.values()];
}

function boundsCenterOfIslands(islands) {
  const min = [1e9, 1e9, 1e9];
  const max = [-1e9, -1e9, -1e9];
  for (const isl of islands) {
    for (let k = 0; k < 3; k++) {
      if (isl.min[k] < min[k]) min[k] = isl.min[k];
      if (isl.max[k] > max[k]) max[k] = isl.max[k];
    }
  }
  return [(min[0] + max[0]) * 0.5, (min[1] + max[1]) * 0.5, (min[2] + max[2]) * 0.5];
}

function cleanWeaponGeometry(doc, spec) {
  if (spec.mode === 'single') return;
  const scene = doc.getRoot().listScenes()[0];
  const origNode = doc.getRoot().listNodes().find((n) => n.getMesh());
  const origMesh = origNode?.getMesh();
  const origPrim = origMesh?.listPrimitives()[0];
  if (!scene || !origNode || !origMesh || !origPrim) return;

  const islands = clusterTrianglesByIslands(origPrim);

  if (spec.mode === 'split_bow_arrow') {
    const bowIslands = islands.filter((isl) => isl.center[2] < 0);
    const arrowIslands = islands.filter((isl) => isl.center[2] >= 0);
    const bowTris = bowIslands.flatMap((isl) => isl.tris);
    const arrowTris = arrowIslands.flatMap((isl) => isl.tris);
    const bowCenter = boundsCenterOfIslands(bowIslands);
    const arrowCenter = boundsCenterOfIslands(arrowIslands);

    const bowMesh = doc.createMesh('bow_body').addPrimitive(extractSubsetPrimitive(doc, origPrim, bowTris, bowCenter));
    const arrowMesh = doc.createMesh('arrow').addPrimitive(extractSubsetPrimitive(doc, origPrim, arrowTris, arrowCenter));
    const bowNode = doc.createNode('bow_body').setMesh(bowMesh);
    const arrowNode = doc.createNode('arrow').setMesh(arrowMesh);

    origNode.setMesh(null);
    origMesh.dispose();
    scene.addChild(bowNode);
    scene.addChild(arrowNode);
    origNode.dispose();
  } else if (spec.mode === 'filter_quiver') {
    const kept = islands.filter((isl) => isl.center[2] < -0.08);
    const tris = kept.flatMap((isl) => isl.tris);
    const center = boundsCenterOfIslands(kept);
    const qMesh = doc.createMesh('quiver').addPrimitive(extractSubsetPrimitive(doc, origPrim, tris, center));
    origNode.setName('quiver').setMesh(qMesh);
    origMesh.dispose();
  } else if (spec.mode === 'filter_front_shield') {
    const kept = islands.filter((isl) => isl.center[0] < 0);
    const tris = kept.flatMap((isl) => isl.tris);
    const center = boundsCenterOfIslands(kept);
    const sMesh = doc.createMesh('shield_front').addPrimitive(extractSubsetPrimitive(doc, origPrim, tris, center));
    origNode.setName('shield_front').setMesh(sMesh);
    origMesh.dispose();
  }
}

async function optimizeWeaponTextures(doc) {
  const materials = doc.getRoot().listMaterials();
  const slotByTex = new Map();
  for (const mat of materials) {
    const bc = mat.getBaseColorTexture();
    const nm = mat.getNormalTexture();
    const mr = mat.getMetallicRoughnessTexture();
    if (bc) slotByTex.set(bc, 'base');
    if (nm) slotByTex.set(nm, 'normal');
    if (mr) slotByTex.set(mr, 'mr');
  }

  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage();
    if (!img) continue;
    const slot = slotByTex.get(tex) || 'base';
    if (slot === 'base') {
      const outBuf = await sharp(Buffer.from(img))
        .resize(512, 512, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
        .sharpen({ sigma: 0.55, m1: 0.6, m2: 1.25 })
        .jpeg({ quality: 84, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer();
      tex.setImage(new Uint8Array(outBuf));
      tex.setMimeType('image/jpeg');
    } else if (slot === 'normal') {
      const outBuf = await sharp(Buffer.from(img))
        .resize(256, 256, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
        .jpeg({ quality: 88, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer();
      tex.setImage(new Uint8Array(outBuf));
      tex.setMimeType('image/jpeg');
    } else {
      const outBuf = await sharp(Buffer.from(img))
        .resize(256, 256, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
        .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
        .toBuffer();
      tex.setImage(new Uint8Array(outBuf));
      tex.setMimeType('image/jpeg');
    }
  }
}

function verifyWeaponGlbStructure(glbBuf) {
  const magic = glbBuf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid weapon GLB magic header');
  const jsonLen = glbBuf.readUInt32LE(12);
  const json = JSON.parse(glbBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  if (!(json.meshes?.length > 0)) throw new Error('Weapon GLB contains zero meshes');
  for (const img of json.images || []) {
    if (img.uri) throw new Error(`External image URI not allowed in weapon GLB: ${img.uri}`);
  }
  for (const buf of json.buffers || []) {
    if (buf.uri) throw new Error(`External buffer URI not allowed in weapon GLB: ${buf.uri}`);
  }
  return {
    extensionsUsed: json.extensionsUsed || [],
    meshes: (json.meshes || []).length,
    materials: (json.materials || []).length,
    images: (json.images || []).length,
    nodes: (json.nodes || []).map((n) => n.name || ''),
  };
}

function verifyGlbStructure(glbBuf, expectedClips) {
  const magic = glbBuf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
  const jsonLen = glbBuf.readUInt32LE(12);
  const json = JSON.parse(glbBuf.subarray(20, 20 + jsonLen).toString('utf8'));
  const animNames = (json.animations || []).map((a) => a.name);
  for (const clip of expectedClips) {
    if (!animNames.includes(clip)) {
      throw new Error(`Missing expected clip "${clip}" after optimization`);
    }
  }
  const skinJoints = json.skins?.[0]?.joints?.length || 0;
  if (skinJoints < 20) throw new Error(`Expected >= 20 skin joints, got ${skinJoints}`);
  for (const img of json.images || []) {
    if (img.uri) throw new Error(`External image URI not allowed in runtime GLB: ${img.uri}`);
  }
  for (const buf of json.buffers || []) {
    if (buf.uri) throw new Error(`External buffer URI not allowed in runtime GLB: ${buf.uri}`);
  }
  return {
    extensionsUsed: json.extensionsUsed || [],
    extensionsRequired: json.extensionsRequired || [],
    meshes: (json.meshes || []).length,
    materials: (json.materials || []).length,
    images: (json.images || []).length,
    joints: skinJoints,
    clips: animNames,
  };
}

async function main() {
  const hasSourceResources = fs.existsSync(srcModelDir) && fs.existsSync(srcWeaponDir);
  if (!hasSourceResources) {
    const allRuntimeReady =
      RUNTIME_GLB_SPECS.every((s) => fs.existsSync(path.join(outModelDir, s.outputFile))) &&
      RUNTIME_WEAPON_SPECS.every((w) => fs.existsSync(path.join(outWeaponDir, w.outputFile)));
    if (allRuntimeReady) {
      console.log('[prepare:assets] 未检测到本地原始素材目录 resources/，已直接复用 src/assets/ 预压缩运行时资产。');
      return;
    }
    throw new Error('缺少原始素材目录 resources/，且 src/assets/ 运行时资产不完整。');
  }

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  fs.mkdirSync(outModelDir, { recursive: true });
  fs.mkdirSync(outWeaponDir, { recursive: true });

  await optimizeLogoAndFonts();

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
      'meshopt.decoder': MeshoptDecoder,
    });

  const report = {
    generatedAt: new Date().toISOString(),
    decoder: 'EXT_meshopt_compression (Three.js inline meshopt_decoder.module.js ~29 KB)',
    assets: [],
    weapons: [],
    totals: {
      sourceBytes: 0,
      runtimeBytes: 0,
      estimatedBase64Bytes: 0,
    },
  };

  for (const spec of RUNTIME_GLB_SPECS) {
    const srcPath = path.join(srcModelDir, spec.sourceFile);
    const outPath = path.join(outModelDir, spec.outputFile);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Source GLB missing: ${srcPath}`);
    }

    const srcBytes = fs.statSync(srcPath).size;
    const doc = await io.read(srcPath);

    // Fix DoubleSide default from Tripo export where unnecessary? Keep material PBR clean, let renderer manage faces.
    const clipAudit = pruneAnimationsAndChannels(doc, spec.keepClips);
    if (clipAudit.missing.length > 0) {
      throw new Error(`${spec.assetId}: missing required clips: ${clipAudit.missing.join(', ')}`);
    }

    await optimizeTextures(doc, spec.texMax);
    if (spec.assetId === 'char_zhaoyun') {
      await enhanceZhaoYunEyesAndFace(doc);
    }

    // Preserve 100% of original sculpted facial & armor vertices (zero destructive decimation / UV seam tearing);
    // rely on ultra-high-precision quantization (16-bit UV prevents fragmented facial UV island bleed)
    // + fine animation resampling + Meshopt high-level entropy compression.
    const transforms = [
      resample({ tolerance: 0.0005 }),
      dedup(),
      weld(),
      prune(),
      quantize({ quantizePosition: 16, quantizeNormal: 12, quantizeTexcoord: 16 }),
      meshopt({ encoder: MeshoptEncoder, level: 'high' }),
    ];
    await doc.transform(...transforms);

    const outU8 = await io.writeBinary(doc);
    const outBuf = Buffer.from(outU8);
    const verified = verifyGlbStructure(outBuf, spec.keepClips);
    fs.writeFileSync(outPath, outBuf);

    const base64Bytes = 4 * Math.ceil(outBuf.length / 3);
    report.totals.sourceBytes += srcBytes;
    report.totals.runtimeBytes += outBuf.length;
    report.totals.estimatedBase64Bytes += base64Bytes;

    report.assets.push({
      assetId: spec.assetId,
      sourceFile: spec.sourceFile,
      outputFile: spec.outputFile,
      users: spec.users,
      sourceBytes: srcBytes,
      runtimeBytes: outBuf.length,
      base64Bytes,
      ratio: Number((outBuf.length / srcBytes).toFixed(3)),
      keptClips: clipAudit.kept,
      removedClips: clipAudit.removed,
      missingClips: clipAudit.missing,
      joints: verified.joints,
      images: verified.images,
      extensionsUsed: verified.extensionsUsed,
    });

    console.log(
      `[GLB] ${spec.assetId} (${spec.outputFile}): ${(srcBytes / 1024).toFixed(0)} KB -> ${(outBuf.length / 1024).toFixed(0)} KB (${(
        (outBuf.length / srcBytes) *
        100
      ).toFixed(1)}%), clips=${clipAudit.kept.length}, joints=${verified.joints}`
    );
  }

  for (const wspec of RUNTIME_WEAPON_SPECS) {
    const srcPath = path.join(srcWeaponDir, wspec.sourceFile);
    const outPath = path.join(outWeaponDir, wspec.outputFile);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Source weapon GLB missing: ${srcPath}`);
    }

    const srcBytes = fs.statSync(srcPath).size;
    const doc = await io.read(srcPath);

    cleanWeaponGeometry(doc, wspec);

    if (wspec.metallicOverride !== undefined || wspec.roughnessOverride !== undefined) {
      for (const mat of doc.getRoot().listMaterials()) {
        if (wspec.metallicOverride !== undefined) mat.setMetallicFactor(wspec.metallicOverride);
        if (wspec.roughnessOverride !== undefined) mat.setRoughnessFactor(wspec.roughnessOverride);
      }
    }

    await optimizeWeaponTextures(doc);

    await doc.transform(
      dedup(),
      weld(),
      prune(),
      quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }),
      meshopt({ encoder: MeshoptEncoder, level: 'high' })
    );

    const outU8 = await io.writeBinary(doc);
    const outBuf = Buffer.from(outU8);
    const verified = verifyWeaponGlbStructure(outBuf);
    fs.writeFileSync(outPath, outBuf);

    const base64Bytes = 4 * Math.ceil(outBuf.length / 3);
    report.totals.sourceBytes += srcBytes;
    report.totals.runtimeBytes += outBuf.length;
    report.totals.estimatedBase64Bytes += base64Bytes;

    report.weapons.push({
      weaponGlbId: wspec.weaponGlbId,
      sourceFile: wspec.sourceFile,
      outputFile: wspec.outputFile,
      mode: wspec.mode,
      sourceBytes: srcBytes,
      runtimeBytes: outBuf.length,
      base64Bytes,
      ratio: Number((outBuf.length / srcBytes).toFixed(3)),
      meshes: verified.meshes,
      images: verified.images,
      nodes: verified.nodes,
      extensionsUsed: verified.extensionsUsed,
    });

    console.log(
      `[WPN] ${wspec.weaponGlbId} (${wspec.outputFile}): ${(srcBytes / 1024).toFixed(0)} KB -> ${(outBuf.length / 1024).toFixed(0)} KB (${(
        (outBuf.length / srcBytes) *
        100
      ).toFixed(1)}%), mode=${wspec.mode}, meshes=${verified.meshes}, nodes=[${verified.nodes.join(',')}]`
    );
  }

  fs.writeFileSync(
    path.join(outModelDir, 'asset-build-report.json'),
    JSON.stringify(report, null, 2),
    'utf8'
  );

  console.log('---');
  console.log(
    `Total GLB source: ${(report.totals.sourceBytes / 1_000_000).toFixed(2)} MB -> runtime: ${(
      report.totals.runtimeBytes / 1_000_000
    ).toFixed(2)} MB (Base64: ${(report.totals.estimatedBase64Bytes / 1_000_000).toFixed(2)} MB)`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[build-glb-runtime] FAILED:', err);
    process.exit(1);
  });
}
