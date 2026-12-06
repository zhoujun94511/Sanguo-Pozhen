// Runtime Asset Integrity & Contract Validator (Table 1, Table 2, Table 3 + GLB binary inspection).
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './dist-artifact.mjs';

const MODELS_DIR = path.join(ROOT_DIR, 'src', 'assets', 'models');
const WEAPONS_DIR = path.join(ROOT_DIR, 'src', 'assets', 'weapons');
const REPORT_PATH = path.join(MODELS_DIR, 'asset-build-report.json');

export const EXPECTED_GLBS = [
  { assetId: 'char_liubei', file: 'hero_liubei.glb', minClips: 10, requiredClips: ['wait.001', 'walk.001', 'run.001', 'slash.001', 'chop.001', 'hit_to_body_02.001'] },
  { assetId: 'char_guanyu', file: 'hero_guanyu.glb', minClips: 7, requiredClips: ['wait.001', 'run.001', 'chop.001', 'cast_a_spell.001', 'hit_to_body_01.001'] },
  { assetId: 'char_zhangfei', file: 'hero_zhangfei.glb', minClips: 9, requiredClips: ['wait.001', 'run.001', 'chop.001', 'slash.001', 'dive.001', 'hit_to_body_01.001'] },
  { assetId: 'char_zhaoyun', file: 'hero_zhaoyun.glb', minClips: 9, requiredClips: ['wait.001', 'dive.001', 'slash.001', 'chop.001', 'cast_a_spell.001', 'hit_to_body_01.001'] },
  { assetId: 'char_zhuge', file: 'hero_zhuge.glb', minClips: 8, requiredClips: ['wait.001', 'run.001', 'cast_a_spell.001', 'slash.001', 'hit_to_body_01.001'] },
  { assetId: 'char_lubu', file: 'boss_lubu.glb', minClips: 9, requiredClips: ['idle.001', 'slash.001', 'cast_a_spell.001', 'angry_01.001', 'hit_to_body_01.001'] },
  { assetId: 'char_minion', file: 'minion_base.glb', minClips: 4, requiredClips: ['idle', 'chop', 'hit_to_body_01', 'fall'] },
];

export const EXPECTED_WEAPON_GLBS = [
  { weaponGlbId: 'weapon_liubei', file: 'weapon_liubei.glb' },
  { weaponGlbId: 'weapon_guanyu', file: 'weapon_guanyu.glb' },
  { weaponGlbId: 'weapon_zhangfei', file: 'weapon_zhangfei.glb' },
  { weaponGlbId: 'weapon_zhaoyun', file: 'weapon_zhaoyun.glb' },
  { weaponGlbId: 'weapon_zhuge', file: 'weapon_zhuge.glb' },
  { weaponGlbId: 'weapon_lubu', file: 'weapon_lubu.glb' },
  { weaponGlbId: 'weapon_huangzhong', file: 'weapon_huangzhong.glb' },
  { weaponGlbId: 'weapon_huangzhong02', file: 'weapon_huangzhong02.glb' },
  { weaponGlbId: 'weapon_shield_minion', file: 'weapon_shield_minion.glb' },
];

export const EXPECTED_WEAPONS = [
  'wpn_dual_swords',
  'wpn_guandao',
  'wpn_spear_snake',
  'wpn_spear_silver',
  'wpn_fan',
  'wpn_halberd',
  'wpn_bow',
  'wpn_short_sword',
  'wpn_shield',
];

export function parseGlbHeaderJson(filePath) {
  const buf = readFileSync(filePath);
  if (buf.byteLength < 20) throw new Error(`${filePath}: GLB 文件过小`);
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`${filePath}: 非法 glTF 魔数 0x${magic.toString(16)}`);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a) throw new Error(`${filePath}: 首个块不是 JSON`);
  const jsonStr = buf.subarray(20, 20 + jsonLen).toString('utf8');
  return { json: JSON.parse(jsonStr), byteLength: buf.byteLength };
}

/** Validate a parsed glTF JSON clip list against required semantic clips. */
export function validateRequiredClips(assetId, clipNames, requiredClips) {
  const lower = new Set(clipNames.map((n) => n.toLowerCase()));
  const missing = [];
  for (const req of requiredClips) {
    const found =
      lower.has(req.toLowerCase()) ||
      [...lower].some((c) => c.includes(req.toLowerCase()) || (req === 'attack1' && (c.includes('attack') || c.includes('combo') || c.includes('slash') || c.includes('swing'))));
    if (!found) missing.push(req);
  }
  if (missing.length > 0) {
    return { ok: false, error: `${assetId} 缺少必需动作剪辑: ${missing.join(', ')} (现有: ${clipNames.join(', ')})` };
  }
  return { ok: true };
}

export function runAssetCheck() {
  const errors = [];
  const summary = [];

  if (!existsSync(REPORT_PATH)) {
    errors.push(`缺少构建报告 ${REPORT_PATH}，请先运行 npm run prepare:assets`);
  }

  let totalGlbBytes = 0;

  for (const item of EXPECTED_GLBS) {
    const fp = path.join(MODELS_DIR, item.file);
    if (!existsSync(fp)) {
      errors.push(`缺失表 1 正式运行时 GLB: ${item.assetId} -> ${item.file}`);
      continue;
    }

    try {
      const { json, byteLength } = parseGlbHeaderJson(fp);
      totalGlbBytes += byteLength;

      // Check zero external buffer or image URIs
      for (const b of json.buffers || []) {
        if (b.uri && !b.uri.startsWith('data:')) {
          errors.push(`${item.file}: 发现外置 buffer URI: ${b.uri}`);
        }
      }
      for (const img of json.images || []) {
        if (img.uri && !img.uri.startsWith('data:')) {
          errors.push(`${item.file}: 发现外置 image URI: ${img.uri}`);
        }
      }

      // Check skeleton / skin presence
      const skins = json.skins || [];
      const joints = skins.reduce((sum, s) => sum + (s.joints?.length || 0), 0);
      if (skins.length === 0 || joints < 10) {
        errors.push(`${item.file}: 缺少有效蒙皮骨架 (skins=${skins.length}, joints=${joints})`);
      }

      // Check animation clips
      const clips = (json.animations || []).map((a) => a.name || '');
      if (clips.length < item.minClips) {
        errors.push(`${item.file}: 动画剪辑数不足 (${clips.length} < ${item.minClips})`);
      }
      const clipRes = validateRequiredClips(item.assetId, clips, item.requiredClips);
      if (!clipRes.ok) errors.push(clipRes.error);

      // Check extensions supported natively by Three.js GLTFLoader + bundled offline MeshoptDecoder
      const usedExt = json.extensionsRequired || [];
      const supportedExt = new Set([
        'EXT_meshopt_compression',
        'KHR_mesh_quantization',
        'KHR_texture_transform',
        'KHR_materials_pbrSpecularGlossiness',
      ]);
      for (const ext of usedExt) {
        if (!supportedExt.has(ext)) {
          errors.push(`${item.file}: 使用了未配套离线解码器的扩展 ${ext}`);
        }
      }

      summary.push({
        assetId: item.assetId,
        file: item.file,
        bytes: byteLength,
        joints,
        clips: clips.length,
        extensions: usedExt.join(',') || 'none',
      });
    } catch (err) {
      errors.push(`${item.file}: 解析失败 - ${err.message}`);
    }
  }

  // Verify manifest.web.ts & manifest.single.ts reference the exact same 7 character GLBs + 9 weapon GLBs
  const webManifest = readFileSync(path.join(ROOT_DIR, 'src', 'game', 'assets', 'manifest.web.ts'), 'utf8');
  const singleManifest = readFileSync(path.join(ROOT_DIR, 'src', 'game', 'assets', 'manifest.single.ts'), 'utf8');
  for (const item of EXPECTED_GLBS) {
    if (!webManifest.includes(item.file)) {
      errors.push(`manifest.web.ts 未引用 ${item.file}`);
    }
    if (!singleManifest.includes(`${item.file}?inline`)) {
      errors.push(`manifest.single.ts 未内联引用 ${item.file}?inline`);
    }
  }
  for (const wItem of EXPECTED_WEAPON_GLBS) {
    const wfp = path.join(WEAPONS_DIR, wItem.file);
    if (!existsSync(wfp)) {
      errors.push(`缺失表 3 美术武器 GLB: ${wItem.weaponGlbId} -> ${wItem.file}`);
      continue;
    }
    try {
      const { json, byteLength } = parseGlbHeaderJson(wfp);
      totalGlbBytes += byteLength;
      for (const b of json.buffers || []) {
        if (b.uri && !b.uri.startsWith('data:')) errors.push(`${wItem.file}: 发现外置 buffer URI: ${b.uri}`);
      }
      for (const img of json.images || []) {
        if (img.uri && !img.uri.startsWith('data:')) errors.push(`${wItem.file}: 发现外置 image URI: ${img.uri}`);
      }
      if (!(json.meshes?.length > 0)) errors.push(`${wItem.file}: 武器 GLB 不含网格`);
    } catch (err) {
      errors.push(`${wItem.file}: 解析失败 - ${err.message}`);
    }
    if (!webManifest.includes(wItem.file)) {
      errors.push(`manifest.web.ts 未引用武器 ${wItem.file}`);
    }
    if (!singleManifest.includes(`${wItem.file}?inline`)) {
      errors.push(`manifest.single.ts 未内联引用武器 ${wItem.file}?inline`);
    }
  }

  // Verify Table 3 9 weapon IDs registered in weaponFactory.ts & manifest.ts
  const manifestTs = readFileSync(path.join(ROOT_DIR, 'src', 'game', 'assets', 'manifest.ts'), 'utf8');
  const weaponFactoryTs = readFileSync(path.join(ROOT_DIR, 'src', 'game', 'assets', 'weaponFactory.ts'), 'utf8');
  for (const wpnId of EXPECTED_WEAPONS) {
    if (!manifestTs.includes(wpnId) || !weaponFactoryTs.includes(wpnId)) {
      errors.push(`表 3 武器 ${wpnId} 未在 manifest.ts 与 weaponFactory.ts 中成对登记`);
    }
  }

  // Verify local font & logo assets exist
  const requiredStatic = [
    'src/assets/fonts/brush.woff2',
    'src/assets/logo/emblem.png',
    'src/assets/logo/wordmark.png',
    'src/assets/logo/favicon.png',
  ];
  for (const rel of requiredStatic) {
    const abs = path.join(ROOT_DIR, rel);
    if (!existsSync(abs) || statSync(abs).size === 0) {
      errors.push(`缺少本地静态资源: ${rel}`);
    }
  }

  return { ok: errors.length === 0, errors, summary, totalGlbBytes };
}

// Run when invoked directly via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const res = runAssetCheck();
  console.log('=== [check:assets] 表 1/2/3 运行时资产验收 ===');
  for (const row of res.summary) {
    console.log(
      `  ✓ ${row.assetId.padEnd(13)} ${row.file.padEnd(18)} ${(row.bytes / 1024).toFixed(1).padStart(7)} KB  joints=${String(row.joints).padStart(2)}  clips=${String(row.clips).padStart(2)}  ext=${row.extensions}`
    );
  }
  const totalFiles = res.summary.length + EXPECTED_WEAPON_GLBS.length;
  console.log(`  合计 ${totalFiles} 份运行时 GLB（${res.summary.length} 角色 + ${EXPECTED_WEAPON_GLBS.length} 武器）: ${(res.totalGlbBytes / (1024 * 1024)).toFixed(2)} MB (${res.totalGlbBytes.toLocaleString('en-US')} bytes)`);
  if (!res.ok) {
    console.error('\n[check:assets] 失败项:');
    for (const e of res.errors) console.error('  ✗', e);
    process.exit(1);
  }
  console.log('✓ [check:assets] 全部通过');
}
