// Finalize standalone single-file HTML:
// - Converts inline script tag to file:// double-click compatible classic script (IIFE)
// - Emits versioned dist/sanguo-pozhen-<version>-<YYYYMMDD-HHmmss>.html (leaving ONLY this artifact in dist/)
// - Copies exact identical bytes to docs/index.html
// - Enforces the unified 20,000,000-byte limit and reports exact bytes + SHA-256
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DIST_DIR,
  DOCS_HTML_PATH,
  assertArtifactByteLimit,
  buildArtifactFilename,
  sha256Buffer,
} from './dist-artifact.mjs';

const rawHtmlPath = path.join(DIST_DIR, 'index.html');
if (!existsSync(rawHtmlPath)) {
  console.error(`[finalize-single] 未找到中间产物 ${rawHtmlPath}，请先执行 vite build --config vite.single.config.ts`);
  process.exit(1);
}

let html = readFileSync(rawHtmlPath, 'utf8');

// Inline favicon cleanly as data URL so file:// double-click makes ZERO sidecar requests
const faviconBuf = readFileSync(path.join(path.dirname(DIST_DIR), 'src', 'assets', 'logo', 'favicon.png'));
const faviconDataUrl = `data:image/png;base64,${faviconBuf.toString('base64')}`;
html = html.replace(/<link\s+rel="icon"[^>]*>/i, `<link rel="icon" type="image/png" href="${faviconDataUrl}" />`);

// Ensure classic IIFE script runs cleanly under desktop file:// without CORS module restrictions
html = html
  .replace(/<script\s+type="module"\s+crossorigin>/g, '<script>')
  .replace(/<script\s+type="module">/g, '<script>')
  .replace(/\s+crossorigin(?=>|\s)/g, '');

const finalBuf = Buffer.from(html, 'utf8');
assertArtifactByteLimit(finalBuf.byteLength, '最终单文件离线 HTML');

// Clean everything inside dist/ so only the single versioned HTML artifact remains
for (const entry of readdirSync(DIST_DIR)) {
  rmSync(path.join(DIST_DIR, entry), { recursive: true, force: true });
}

const filename = buildArtifactFilename();
const outPath = path.join(DIST_DIR, filename);
writeFileSync(outPath, finalBuf);

// Mirror exact identical byte sequence to docs/index.html
mkdirSync(path.dirname(DOCS_HTML_PATH), { recursive: true });
writeFileSync(DOCS_HTML_PATH, finalBuf);

const hash = sha256Buffer(finalBuf);
console.log('=== [finalize-single] 离线单文件构建收尾完成 ===');
console.log(`  主制品: ${outPath}`);
console.log(`  Pages 副本: ${DOCS_HTML_PATH}`);
console.log(`  确切字节数: ${finalBuf.byteLength.toLocaleString('en-US')} bytes (${(finalBuf.byteLength / 1_000_000).toFixed(2)} MB / 上限 20.00 MB)`);
console.log(`  SHA-256: ${hash}`);
