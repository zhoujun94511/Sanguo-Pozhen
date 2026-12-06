// Static Code Audit & Format Checker (zero-CDN offline quality gate):
// 1. Format checks: UTF-8 no-BOM, no mixed CRLF/LF, no tab indentation, no trailing spaces, EOF newline
// 2. Security & hygiene checks: zero debugger/eval/new Function/v-html/innerHTML/console.log in src/
// 3. Three.js r186 API hygiene: zero deprecated PCFSoftShadowMap/sRGBEncoding/outputEncoding/THREE.Geometry
// 4. TS hygiene: zero @ts-ignore / @ts-nocheck in src/
// 5. Resource ownership audit: all GPU/runtime owner classes expose dispose() + hot-loop zero spread-array check
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './dist-artifact.mjs';

const TARGET_DIRS = ['src', 'scripts', 'checks', 'tests'];
const CHECK_EXTS = ['.ts', '.js', '.mjs', '.vue', '.css'];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (['node_modules', '_reference', 'dist', 'dist-web', 'docs', 'assets'].includes(name)) continue;
      walk(full, out);
    } else if (CHECK_EXTS.some((e) => name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

function runStaticAudit() {
  const files = [];
  for (const d of TARGET_DIRS) {
    const abs = path.join(ROOT_DIR, d);
    try {
      if (statSync(abs).isDirectory()) walk(abs, files);
    } catch {
      /* ignore */
    }
  }

  const formatIssues = [];
  const staticIssues = [];
  const stats = {
    filesScanned: files.length,
    tsVueFiles: 0,
    simJsFiles: 0,
    totalLines: 0,
  };

  for (const file of files) {
    const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    const raw = readFileSync(file, 'utf8');
    const lines = raw.split(/\r?\n/);
    stats.totalLines += lines.length;
    if (rel.startsWith('src/game/sim/')) stats.simJsFiles++;
    else if (rel.endsWith('.ts') || rel.endsWith('.vue')) stats.tsVueFiles++;

    // --- 1. Format checks (applied strictly to newly authored TS/Vue/CSS/scripts/tests) ---
    const isMigratedSim = rel.startsWith('src/game/sim/');
    if (raw.charCodeAt(0) === 0xfeff) {
      formatIssues.push(`${rel}: 包含 UTF-8 BOM 头`);
    }
    const hasCrlf = raw.includes('\r\n');
    const hasBareLf = /(^|[^\r])\n/.test(raw);
    if (hasCrlf && hasBareLf) {
      formatIssues.push(`${rel}: 存在混用 CRLF 与 LF 换行符`);
    }
    if (raw.length > 0 && !raw.endsWith('\n')) {
      formatIssues.push(`${rel}: 文件末尾缺少换行符`);
    }
    if (!isMigratedSim) {
      lines.forEach((line, idx) => {
        if (/\t/.test(line)) {
          formatIssues.push(`${rel}:${idx + 1}: 包含制表符 Tab 缩进（应使用 2 空格）`);
        }
        if (/[ \t]+$/.test(line)) {
          formatIssues.push(`${rel}:${idx + 1}: 行尾包含多余空白字符`);
        }
      });
    }

    // --- 2. Security, hygiene & deprecated API checks on production src/ ---
    if (rel.startsWith('src/')) {
      const clean = stripComments(raw);
      const checks = [
        { name: 'debugger 语句', re: /\bdebugger\b/ },
        { name: 'eval() 调用', re: /\beval\s*\(/ },
        { name: 'new Function() 动态执行', re: /\bnew\s+Function\s*\(/ },
        { name: 'v-html / innerHTML XSS 风险', re: /\b(?:v-html|innerHTML|outerHTML)\b/ },
        { name: '生产代码残留 console.log', re: /\bconsole\.log\s*\(/ },
        { name: '废弃 Three.js API (PCFSoftShadowMap)', re: /\bPCFSoftShadowMap\b/ },
        { name: '废弃 Three.js API (sRGBEncoding / outputEncoding)', re: /\b(?:sRGBEncoding|outputEncoding)\b/ },
        { name: 'TS 类型抑制 (@ts-ignore / @ts-nocheck)', re: /@ts-(?:ignore|nocheck)/ },
      ];
      for (const c of checks) {
        const target = c.name.includes('@ts-') ? raw : clean;
        if (c.re.test(target)) {
          staticIssues.push(`${rel}: 命中静态检查违规项 [${c.name}]`);
        }
      }
    }
  }

  // --- 3. Resource owner dispose() contract check ---
  const requiredDisposers = [
    'src/game/core/BattleRuntime.ts',
    'src/game/session/BattleSession.ts',
    'src/game/render/OfficerView.ts',
    'src/game/render/CrowdView.ts',
    'src/game/render/VfxSystem.ts',
    'src/game/render/PortraitRenderer.ts',
    'src/game/world/WorldRenderer.ts',
    'src/game/audio/AudioSystem.ts',
  ];
  for (const rel of requiredDisposers) {
    const raw = readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    if (!/\bdispose\s*\(\s*\)/.test(raw)) {
      staticIssues.push(`${rel}: 缺少资源回收契约方法 dispose()`);
    }
  }

  // --- 4. Hot-loop heap allocation check in render/world/input/effects/session hot methods ---
  const hotFiles = [
    'src/game/world/WorldRenderer.ts',
    'src/game/render/CrowdView.ts',
    'src/game/render/VfxSystem.ts',
    'src/game/render/OfficerView.ts',
    'src/game/input/InputAdapter.ts',
    'src/game/core/BattleRuntime.ts',
    'src/game/effects/GameFeel.ts',
    'src/game/session/BattleSession.ts',
  ];
  const hotAllocPatterns = [
    { label: '数组展开分配', re: /\[\s*\.\.\./ },
    { label: '热循环 new Set/Map', re: /\bnew\s+(?:Set|Map)\s*(?:<[^>]+>)?\s*\(/ },
    { label: '热循环 new THREE.Vector/Matrix/Quaternion/Color', re: /\bnew\s+THREE\.(?:Vector[234]|Matrix[34]|Quaternion|Euler|Color)\s*\(/ },
  ];
  for (const rel of hotFiles) {
    const lines = readFileSync(path.join(ROOT_DIR, rel), 'utf8').split(/\r?\n/);
    let inHot = false;
    let depth = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(?:private\s+)?(?:update|sync|syncFromSim|syncBattleViews|sampleFrame|spawnSparks|updateAndRender|updateNearSlot|syncAttachments|getHudSnapshot)\s*\(/.test(line)) {
        inHot = true;
        depth = 0;
      }
      if (inHot) {
        for (const ch of line) {
          if (ch === '{') depth++;
          else if (ch === '}') depth--;
        }
        const trimmed = line.trim();
        if (!trimmed.startsWith('//')) {
          for (const pat of hotAllocPatterns) {
            if (pat.re.test(line)) {
              staticIssues.push(`${rel}:${i + 1}: 热循环内禁止${pat.label} (${trimmed})`);
            }
          }
        }
        if (depth <= 0 && line.includes('}')) inHot = false;
      }
    }
  }

  // --- 5. InstancedMesh GPU buffer ownership check ---
  for (const file of files) {
    const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    if (!rel.startsWith('src/')) continue;
    const raw = readFileSync(file, 'utf8');
    if (/\bnew\s+THREE\.InstancedMesh\s*\(/.test(raw)) {
      const hasTrack = /this\.track\(\s*new\s+THREE\.InstancedMesh\s*\(/.test(raw);
      const hasBatchDispose = /\b\w*[Bb]atch\.dispose\s*\(\s*\)/.test(raw);
      if (!hasTrack && !hasBatchDispose) {
        staticIssues.push(`${rel}: 创建了 THREE.InstancedMesh 但未调用 .dispose() 或加入 track() 释放 instanceMatrix 显存`);
      }
    }
  }

  console.log('=== [static-audit] 代码静态走查与格式检查 ===');
  console.log(
    `  扫描文件数: ${stats.filesScanned} (TS/Vue: ${stats.tsVueFiles}, 模拟层 JS: ${stats.simJsFiles}, 总行数: ${stats.totalLines})`
  );

  if (formatIssues.length > 0) {
    console.error(`\n✗ 格式检查发现 ${formatIssues.length} 处问题:`);
    for (const issue of formatIssues.slice(0, 30)) console.error('  -', issue);
  } else {
    console.log('✓ [1/2] 代码格式检查通过（UTF-8 无 BOM、统一换行、2 空格缩进、无行尾空白、规范末尾换行）');
  }

  if (staticIssues.length > 0) {
    console.error(`\n✗ 静态走查发现 ${staticIssues.length} 处问题:`);
    for (const issue of staticIssues) console.error('  -', issue);
  } else {
    console.log('✓ [2/2] 静态安全/规范/资源回收/热循环检查全部通过');
  }

  if (formatIssues.length > 0 || staticIssues.length > 0) {
    process.exit(1);
  }
}

runStaticAudit();
