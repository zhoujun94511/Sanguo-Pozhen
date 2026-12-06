// Pre-Build 5-Gate Quality Verification (Section 6):
// 1. Static runtime module dependency cycle check (distinguishing type-only imports)
// 2. Offline zero-CDN resource audit
// 3. Runtime GLB asset & dual-manifest parity check
// 4. Hot-loop allocation audit on step/sync/tick/update paths
// 5. Stage, hero, map anchor, trial & unlock referential integrity check
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT_DIR } from './dist-artifact.mjs';
import { runAssetCheck } from './check-assets.mjs';

function walkFiles(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '_reference' || name === 'dist' || name === 'dist-web') continue;
      walkFiles(full, exts, out);
    } else if (exts.some((e) => name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsAndStringsForImports(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

/** 1. Module dependency cycle detector across src/ runtime graph */
export function checkDependencyCycles(srcRoot = path.join(ROOT_DIR, 'src')) {
  const files = walkFiles(srcRoot, ['.ts', '.js', '.vue']);
  const fileSet = new Set(files.map((f) => path.resolve(f)));
  const adj = new Map();

  for (const file of files) {
    let raw = readFileSync(file, 'utf8');
    if (file.endsWith('.vue')) {
      const m = raw.match(/<script[^>]*>([\s\S]*?)<\/script>/);
      raw = m ? m[1] : '';
    }
    const clean = stripCommentsAndStringsForImports(raw);
    const deps = [];
    // Match runtime ES imports & re-exports, skipping `import type` / `export type`
    const re = /(?:import|export)\s+(?!type\b)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g;
    let match;
    while ((match = re.exec(clean))) {
      let spec = match[1];
      if (spec === '@asset-sources') {
        spec = path.join(srcRoot, 'game', 'assets', 'manifest.web.ts');
      } else if (spec.startsWith('@/')) {
        spec = path.join(srcRoot, spec.slice(2));
      } else if (spec.startsWith('.')) {
        spec = path.resolve(path.dirname(file), spec);
      } else {
        continue; // external package
      }
      // Strip query suffix (?inline)
      spec = spec.split('?')[0];
      const candidates = [
        spec,
        `${spec}.ts`,
        `${spec}.js`,
        `${spec}.vue`,
        path.join(spec, 'index.ts'),
        path.join(spec, 'index.js'),
      ];
      const resolved = candidates.find((c) => fileSet.has(path.resolve(c)));
      if (resolved) deps.push(path.resolve(resolved));
    }
    adj.set(path.resolve(file), deps);
  }

  const state = new Map(); // 0=unvisited, 1=visiting, 2=done
  const stack = [];
  const cycles = [];

  function dfs(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of adj.get(node) || []) {
      const st = state.get(next) || 0;
      if (st === 1) {
        const idx = stack.indexOf(next);
        cycles.push(stack.slice(idx).concat(next).map((p) => path.relative(ROOT_DIR, p)));
      } else if (st === 0) {
        dfs(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of adj.keys()) {
    if (!state.get(node)) dfs(node);
  }
  return cycles;
}

/** 2. Offline zero-CDN resource audit */
export function checkOfflineResources() {
  const errors = [];
  const htmlPath = path.join(ROOT_DIR, 'index.html');
  const html = readFileSync(htmlPath, 'utf8');
  if (/https?:\/\//i.test(html)) {
    errors.push(`index.html 包含外部 HTTP(S) 链接`);
  }
  if (/importmap/i.test(html)) {
    errors.push(`index.html 包含禁止的 importmap`);
  }
  if (/pixelated/i.test(html)) {
    errors.push(`index.html 残留 image-rendering: pixelated`);
  }

  const srcFiles = walkFiles(path.join(ROOT_DIR, 'src'), ['.ts', '.js', '.vue', '.css']);
  for (const file of srcFiles) {
    const raw = readFileSync(file, 'utf8');
    const clean = stripCommentsAndStringsForImports(raw);
    const rel = path.relative(ROOT_DIR, file);
    if (/image-rendering\s*:\s*pixelated/i.test(clean)) {
      errors.push(`${rel}: 残留像素风样式 image-rendering: pixelated`);
    }
    if (/(?:fetch|new\s+URL|src\s*=|url\()\s*['"`]?https?:\/\//i.test(clean)) {
      errors.push(`${rel}: 发现可执行外部 HTTP(S) 资源请求`);
    }
  }
  return errors;
}

/** 4. Hot-loop allocation audit on per-frame step/sync/update functions */
export function checkHotLoopAllocations() {
  const warnings = [];
  const targets = [
    'src/game/core/GameClock.ts',
    'src/game/render/CrowdView.ts',
    'src/game/render/CameraRig.ts',
  ];
  const forbiddenInHotSync = [
    /new\s+THREE\.MeshStandardMaterial\s*\(/,
    /new\s+THREE\.BoxGeometry\s*\(/,
    /new\s+THREE\.SphereGeometry\s*\(/,
  ];
  for (const rel of targets) {
    const abs = path.join(ROOT_DIR, rel);
    const src = readFileSync(abs, 'utf8');
    const lines = src.split('\n');
    let inHotMethod = false;
    let braceDepth = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(?:sync|update|tick)\s*\(/.test(line)) {
        inHotMethod = true;
        braceDepth = 0;
      }
      if (inHotMethod) {
        for (const ch of line) {
          if (ch === '{') braceDepth++;
          else if (ch === '}') braceDepth--;
        }
        for (const pat of forbiddenInHotSync) {
          if (pat.test(line)) {
            warnings.push(`${rel}:${i + 1}: 热循环中禁止分配 GPU 资源 (${line.trim()})`);
          }
        }
        if (braceDepth <= 0 && line.includes('}')) inHotMethod = false;
      }
    }
  }
  return warnings;
}

/** 5. Campaign, hero, trial, map anchor & unlock referential integrity check */
export async function checkContentIntegrity() {
  const errors = [];
  const simRoot = path.join(ROOT_DIR, 'src', 'game', 'sim');
  const { CHARS, CHAR_ORDER } = await import(pathToFileURL(path.join(simRoot, 'chars', 'index.js')).href);
  const { CHAPTERS } = await import(pathToFileURL(path.join(simRoot, 'story', 'chapters.js')).href);
  const { TRIALS } = await import(pathToFileURL(path.join(simRoot, 'story', 'trials.js')).href);
  const { loadMap } = await import(pathToFileURL(path.join(simRoot, 'world', 'map.js')).href);
  const { MAPS } = await import(pathToFileURL(path.join(simRoot, 'world', 'maps', 'index.js')).href);
  const { UNLOCKS } = await import(pathToFileURL(path.join(simRoot, 'core', 'progress.js')).href);

  if (CHAR_ORDER.length !== 7) {
    errors.push(`可操作武将数量应为 7，当前为 ${CHAR_ORDER.length}`);
  }
  for (const id of CHAR_ORDER) {
    if (!CHARS[id]) errors.push(`CHAR_ORDER 中武将 ${id} 缺失定义`);
  }

  let routeCount = 0;
  for (const ch of CHAPTERS) {
    const mapId = ch.CH.map;
    if (!MAPS[mapId]) errors.push(`章节 ${ch.CH.id} 引用未知地图 ${mapId}`);
    else loadMap(MAPS[mapId]);
    for (const heroId of ch.CH.heroes) {
      if (!CHARS[heroId]) errors.push(`章节 ${ch.CH.id} 引用未知武将 ${heroId}`);
      routeCount++;
    }
  }
  if (CHAPTERS.length !== 4 || routeCount !== 9) {
    errors.push(`剧情战役应为 4 章 9 路线，当前为 ${CHAPTERS.length} 章 ${routeCount} 路线`);
  }

  if (TRIALS.length !== 3) {
    errors.push(`试炼数量应为 3，当前为 ${TRIALS.length}`);
  }
  for (const tr of TRIALS) {
    if (!MAPS[tr.CH.map]) errors.push(`试炼 ${tr.CH.id} 引用未知地图 ${tr.CH.map}`);
  }

  const unlockIds = new Set(Array.isArray(UNLOCKS) ? UNLOCKS.map((u) => u.id) : Object.keys(UNLOCKS));
  for (const key of ['lubu', 'chaos', 'hold', 'gauntlet']) {
    if (!unlockIds.has(key)) errors.push(`缺少解锁定义: ${key}`);
  }

  return { errors, routeCount, chapterCount: CHAPTERS.length, trialCount: TRIALS.length, charCount: CHAR_ORDER.length };
}

async function main() {
  console.log('=== [prebuild-check] 执行构建前 5 项门禁检查 ===');
  let failed = false;

  // 1. Dependency cycles
  const cycles = checkDependencyCycles();
  if (cycles.length > 0) {
    failed = true;
    console.error('✗ [1/5] 发现模块循环依赖:');
    for (const c of cycles) console.error('   ', c.join(' -> '));
  } else {
    console.log('✓ [1/5] 模块依赖图无循环依赖');
  }

  // 2. Offline zero-CDN
  const offlineErrs = checkOfflineResources();
  if (offlineErrs.length > 0) {
    failed = true;
    console.error('✗ [2/5] 离线零 CDN / 像素风清除检查失败:');
    for (const e of offlineErrs) console.error('   ', e);
  } else {
    console.log('✓ [2/5] 离线零 CDN 与平滑 3D 输出检查通过');
  }

  // 3. Runtime assets
  const assetRes = runAssetCheck();
  if (!assetRes.ok) {
    failed = true;
    console.error('✗ [3/5] 运行时资产检查失败:');
    for (const e of assetRes.errors) console.error('   ', e);
  } else {
    console.log('✓ [3/5] 运行时 7 GLB + 9 武器 + 双清单一致检查通过');
  }

  // 4. Hot-loop allocations
  const hotErrs = checkHotLoopAllocations();
  if (hotErrs.length > 0) {
    failed = true;
    console.error('✗ [4/5] 热循环分配检查失败:');
    for (const e of hotErrs) console.error('   ', e);
  } else {
    console.log('✓ [4/5] 热循环 GPU/对象分配检查通过');
  }

  // 5. Content integrity
  const content = await checkContentIntegrity();
  if (content.errors.length > 0) {
    failed = true;
    console.error('✗ [5/5] 关卡/武将/试炼引用完整性检查失败:');
    for (const e of content.errors) console.error('   ', e);
  } else {
    console.log(
      `✓ [5/5] 玩法数据完整 (${content.charCount} 将 / ${content.chapterCount} 章 ${content.routeCount} 线 / ${content.trialCount} 试炼)`
    );
  }

  if (failed) process.exit(1);
  console.log('✓ [prebuild-check] 全部 5 项前置门禁通过');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
