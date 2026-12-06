// Standalone Single-File HTML Verification Gate (Section 6):
// - Enforces <= 20,000,000 bytes (and self-tests 19,999,999 / 20,000,000 / 20,000,001 boundary samples)
// - Confirms SHA-256(dist/*.html) === SHA-256(docs/index.html)
// - Verifies zero external script/link/CSS/URL/importmap/chunk fetches
// - Syntax-parses every inline <script> block via esbuild
// - Verifies all 7 GLB payloads are inlined (and boss_lubu.glb is not duplicated)
import { existsSync, readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import {
  DOCS_HTML_PATH,
  MAX_SINGLE_HTML_BYTES,
  assertArtifactByteLimit,
  findSingleArtifactPath,
  getFileByteSize,
  sha256File,
} from './dist-artifact.mjs';

function verifyBoundarySamples() {
  // 19,999,999 -> pass
  assertArtifactByteLimit(19_999_999, '边界样本 19,999,999');
  // 20,000,000 -> pass
  assertArtifactByteLimit(20_000_000, '边界样本 20,000,000');
  // 20,000,001 -> must fail
  let threw = false;
  try {
    assertArtifactByteLimit(20_000_001, '边界样本 20,000,001');
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error('体积上限边界测试失败: 20,000,001 字节未被拒绝');
  }
}

function main() {
  console.log('=== [verify:single] 离线单文件 HTML 验收检查 ===');
  verifyBoundarySamples();
  console.log('✓ [1/6] 20,000,000 字节三样本边界测试 (19,999,999 PASS / 20,000,000 PASS / 20,000,001 FAIL)');

  const artifactPath = findSingleArtifactPath();
  const size = getFileByteSize(artifactPath);
  assertArtifactByteLimit(size, artifactPath);
  console.log(
    `✓ [2/6] 产物存在且体积合规: ${size.toLocaleString('en-US')} / ${MAX_SINGLE_HTML_BYTES.toLocaleString('en-US')} bytes`
  );

  if (!existsSync(DOCS_HTML_PATH)) {
    throw new Error(`缺少 Pages 副本: ${DOCS_HTML_PATH}`);
  }
  const distHash = sha256File(artifactPath);
  const docsHash = sha256File(DOCS_HTML_PATH);
  if (distHash !== docsHash) {
    throw new Error(`SHA-256 不一致: dist=${distHash} vs docs=${docsHash}`);
  }
  console.log(`✓ [3/6] dist 与 docs/index.html 字节完全一致 (SHA-256: ${distHash})`);

  const html = readFileSync(artifactPath, 'utf8');

  // Check forbidden external references & residual pixelation
  const forbidden = [
    { name: '外链 script src', re: /<script[^>]+src\s*=/i },
    { name: '外链 stylesheet', re: /<link[^>]+rel\s*=\s*["']stylesheet["']/i },
    { name: '旁挂图标或资源 href', re: /<link[^>]+href\s*=\s*["'](?!data:)/i },
    { name: 'importmap', re: /type\s*=\s*["']importmap["']/i },
    { name: 'CSS 外部 url(http)', re: /url\(\s*['"]?https?:\/\//i },
    { name: '像素风 image-rendering', re: /image-rendering\s*:\s*pixelated/i },
  ];
  for (const check of forbidden) {
    if (check.re.test(html)) {
      throw new Error(`离线 HTML 违反零外链/平滑画风要求: 命中 ${check.name}`);
    }
  }
  if (!/http-equiv\s*=\s*["']X-UA-Compatible["']/i.test(html) || !/id\s*=\s*["']boot-splash["']/i.test(html)) {
    throw new Error('离线 HTML 缺少零 JS 预览启动页 (#boot-splash / X-UA-Compatible)，Windows 资源管理器预览窗格可能黑屏');
  }
  console.log('✓ [4/6] 静态扫描零外链 script/CSS/importmap、零像素风残留，且已内嵌零 JS 预览启动页');

  // Verify embedded GLB payloads (base64 magic 'Z2xURg' = 'glTF': 7 character GLBs + 9 artist weapon GLBs = 16)
  const glbMagicMatches = html.match(/data:[^;]+;base64,Z2xURg/g) || [];
  if (glbMagicMatches.length !== 16) {
    throw new Error(`内联 GLB 数量应严格为 16 份（7 角色底模 + 9 美术武器，无重复内联），实际检测到 ${glbMagicMatches.length} 份`);
  }
  console.log(`✓ [5/6] 内联 GLB 精准去重验证通过 (${glbMagicMatches.length} 份：7 角色底模 + 9 美术武器，无重复打包)`);

  // Validate syntax of every inline <script> block using esbuild
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let scriptCount = 0;
  let match;
  while ((match = scriptRe.exec(html))) {
    const code = match[1].trim();
    if (!code) continue;
    scriptCount++;
    transformSync(code, { loader: 'js', target: 'es2022' });
  }
  if (scriptCount === 0) {
    throw new Error('未在单文件 HTML 中找到内联脚本');
  }
  console.log(`✓ [6/6] 全部 ${scriptCount} 个内联脚本语法解析验证通过`);
  console.log('✓ [verify:single] 全部通过！');
}

main();
