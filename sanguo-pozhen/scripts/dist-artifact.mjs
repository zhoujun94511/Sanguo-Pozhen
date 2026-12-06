// Centralized release artifact constants, naming, SHA-256 hashing, and 20,000,000-byte limit check.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');
export const DIST_WEB_DIR = path.join(ROOT_DIR, 'dist-web');
export const DOCS_HTML_PATH = path.resolve(ROOT_DIR, '..', 'docs', 'index.html');
export const ARTIFACT_SLUG = 'sanguo-pozhen';

/** Unified decimal byte limit for the standalone offline HTML (20 MB = 20,000,000 bytes). */
export const MAX_SINGLE_HTML_BYTES = 20_000_000;

export function formatTimestamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-` +
    `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

export function getPackageVersion() {
  const pkg = JSON.parse(readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
  return pkg.version || '1.0.0';
}

export function buildArtifactFilename(version = getPackageVersion(), date = new Date()) {
  return `${ARTIFACT_SLUG}-${version}-${formatTimestamp(date)}.html`;
}

export function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export function sha256File(filePath) {
  return sha256Buffer(readFileSync(filePath));
}

export function assertArtifactByteLimit(byteLength, label = '离线 HTML') {
  if (byteLength > MAX_SINGLE_HTML_BYTES) {
    throw new Error(
      `${label} 超过 20 MB 限制: ${byteLength.toLocaleString('en-US')} > ${MAX_SINGLE_HTML_BYTES.toLocaleString('en-US')} 字节`
    );
  }
  return true;
}

export function findSingleArtifactPath() {
  const entries = readdirSync(DIST_DIR).filter(
    (name) => name.startsWith(`${ARTIFACT_SLUG}-`) && name.endsWith('.html')
  );
  if (entries.length !== 1) {
    throw new Error(
      `dist/ 目录必须仅保留唯一版本化单文件 HTML，当前找到 ${entries.length} 个: ${entries.join(', ') || '(空)'}`
    );
  }
  return path.join(DIST_DIR, entries[0]);
}

export function getFileByteSize(filePath) {
  return statSync(filePath).size;
}
