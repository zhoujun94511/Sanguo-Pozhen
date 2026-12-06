/**
 * i18n 多语言健康与硬编码检测工具（基于 TypeScript 编译器 AST，适配 Vue 3 + TS + 三国双语架构）
 *
 * 校验项：
 *   [1/5] UI_TEXT 词典完整性校验（参考语言 zh 与所有目标语言 key 对齐、值类型/非空一致、英文词条禁混汉字）
 *   [2/5] 运行时 t()/tText() 引用合法性（禁止引用未定义 key）与未使用词条统计（--verbose 查看清单）
 *   [3/5] Vue 组件 / Store / 运行时 裸硬编码中文检测（缺英文分支或未走双语结构，必报失败）
 *   [4/5] Vue 组件 内联字面量三元（locale === 'en' ? '...' : '...'）绕过 UI_TEXT 检测
 *   [5/5] 模拟层与数据层双语对象（{ zh, en }）完整性校验（缺 en / 空串 / en 混入汉字）
 *
 * 用法：
 *   node scripts/check-i18n.mjs
 *   node scripts/check-i18n.mjs --verbose
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const I18N_FILE = path.join(SRC_DIR, 'game', 'i18n', 'i18n.ts');
const REFERENCE_LOCALE = 'zh';
const CJK_RE = /[\u4e00-\u9fff]/;

/** 允许在英文词条中出现中文自称的白名单 key */
const ALLOWED_CJK_IN_EN_KEYS = new Set(['setLangZh']);

/** 允许在源码中作为语言自称/3D旗帜篆文/正则匹配保留的中文片段（通过文件+精确字面量白名单管控） */
const ALLOWED_LITERALS_BY_FILE = {
  'src/components/game/TitleScreen.vue': new Set(['简中', '切换为简体中文']),
  'src/components/game/SelectScreen.vue': new Set(['中', '切换为简体中文']),
  'src/game/core/BattleRuntime.ts': new Set(['汉']),
};

/** 模拟层允许仅有 zh 而无 en 的键（例如角色中文徽记单字 seal，英文 UI 另有处理） */
const SIM_IGNORE_ZH_ONLY_PARENTS = new Set(['seal']);

function relPath(absPath) {
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (['node_modules', '_reference', 'dist', 'dist-web', 'docs', 'assets'].includes(name)) continue;
      walkFiles(full, exts, out);
    } else if (exts.some((ext) => name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function getPropName(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode) || ts.isNumericLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function extractStringLiteral(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return null;
}

function lineOf(sourceFile, pos) {
  return sourceFile.getLineAndCharacterOfPosition(pos).line + 1;
}

/** [1/5] 解析 src/game/i18n/i18n.ts 中的 UI_TEXT 词典 */
function parseUiTextDictionary() {
  if (!fs.existsSync(I18N_FILE)) {
    throw new Error(`未找到 i18n 词典文件: ${relPath(I18N_FILE)}`);
  }
  const code = fs.readFileSync(I18N_FILE, 'utf8');
  const sf = ts.createSourceFile(I18N_FILE, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const locales = {};

  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'UI_TEXT' && node.initializer) {
      let expr = node.initializer;
      while (ts.isAsExpression(expr) || ts.isSatisfiesExpression(expr) || ts.isParenthesizedExpression(expr)) {
        expr = expr.expression;
      }
      if (!ts.isObjectLiteralExpression(expr)) {
        throw new Error('UI_TEXT 必须是对象字面量');
      }
      for (const locProp of expr.properties) {
        if (!ts.isPropertyAssignment(locProp)) continue;
        const locName = getPropName(locProp.name);
        if (!locName || !ts.isObjectLiteralExpression(locProp.initializer)) continue;
        const map = new Map();
        for (const entry of locProp.initializer.properties) {
          if (!ts.isPropertyAssignment(entry)) continue;
          const k = getPropName(entry.name);
          if (!k) continue;
          const strVal = extractStringLiteral(entry.initializer);
          const type = strVal !== null ? 'string' : ts.SyntaxKind[entry.initializer.kind];
          map.set(k, {
            type,
            value: strVal,
            line: lineOf(sf, entry.getStart(sf)),
          });
        }
        locales[locName] = map;
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);

  if (!locales[REFERENCE_LOCALE]) {
    throw new Error(`UI_TEXT 中未找到参考语言 "${REFERENCE_LOCALE}"`);
  }
  return locales;
}

function checkUiTextParity(locales) {
  const errors = [];
  const refMap = locales[REFERENCE_LOCALE];
  const localeNames = Object.keys(locales);

  for (const [k, info] of refMap) {
    if (info.type !== 'string' || !info.value || !info.value.trim()) {
      errors.push(`[UI_TEXT.${REFERENCE_LOCALE}] ${k} (L${info.line}) 值必须为非空字符串`);
    }
  }

  for (const loc of localeNames) {
    if (loc === REFERENCE_LOCALE) continue;
    const map = locales[loc];
    for (const [k, refInfo] of refMap) {
      if (!map.has(k)) {
        errors.push(`[UI_TEXT.${loc}] 缺失词条: ${k}`);
        continue;
      }
      const locInfo = map.get(k);
      if (locInfo.type !== refInfo.type) {
        errors.push(`[UI_TEXT.${loc}] ${k} 类型不一致: ${REFERENCE_LOCALE}=${refInfo.type}, ${loc}=${locInfo.type}`);
      } else if (!locInfo.value || !locInfo.value.trim()) {
        errors.push(`[UI_TEXT.${loc}] ${k} (L${locInfo.line}) 词条内容为空`);
      } else if (loc === 'en' && CJK_RE.test(locInfo.value) && !ALLOWED_CJK_IN_EN_KEYS.has(k)) {
        errors.push(`[UI_TEXT.en] ${k} (L${locInfo.line}) 英文词条混入中文: "${locInfo.value}"`);
      }
    }
    for (const [k, locInfo] of map) {
      if (!refMap.has(k)) {
        errors.push(`[UI_TEXT.${loc}] 多余词条（${REFERENCE_LOCALE} 中不存在）: ${k} (L${locInfo.line})`);
      }
    }
  }

  return errors;
}

/** 提取 Vue SFC 的 <template> 与 <script> 块及精确起始行号 */
function extractVueBlocks(raw) {
  const blocks = { template: null, script: null };
  const tplMatch = raw.match(/<template\b[^>]*>([\s\S]*?)<\/template>/);
  if (tplMatch) {
    const startIdx = tplMatch.index + tplMatch[0].indexOf('>') + 1;
    const startLine = raw.slice(0, startIdx).split('\n').length;
    blocks.template = { content: tplMatch[1], startLine };
  }
  const scriptMatch = raw.match(/<script\b[^>]*>([\s\S]*?)<\/script>/);
  if (scriptMatch) {
    const startIdx = scriptMatch.index + scriptMatch[0].indexOf('>') + 1;
    const startLine = raw.slice(0, startIdx).split('\n').length;
    blocks.script = { content: scriptMatch[1], startLine };
  }
  return blocks;
}

/** [2/5] 检查所有 t('key') / tText(locale, 'key') 引用合法性及未使用 key */
function checkKeyReferences(locales) {
  const refKeys = new Set(locales[REFERENCE_LOCALE].keys());
  const usedKeys = new Set();
  const errors = [];
  const files = walkFiles(SRC_DIR, ['.vue', '.ts', '.js']);

  // Also scan i18n.ts internal helpers (difficultyLabel / modeLabel / qualityLabel)
  const tCallRe = /\b(?:store\.t|t)\(\s*['"]([A-Za-z0-9_]+)['"]\s*\)/g;
  const tTextRe = /\btText\(\s*[^,]+,\s*['"]([A-Za-z0-9_]+)['"]\s*\)/g;
  const mapValRe = /:\s*['"]([A-Za-z0-9_]+)['"]/g;

  for (const file of files) {
    const rel = relPath(file);
    const raw = fs.readFileSync(file, 'utf8');
    // Remove HTML and JS comments before scanning references
    const clean = raw
      .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
      .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');

    if (file === I18N_FILE) {
      // Mark keys referenced in helper maps inside i18n.ts (e.g., difficultyLabel)
      const afterExport = clean.indexOf('export type UiTextKey');
      if (afterExport !== -1) {
        const helperCode = clean.slice(afterExport);
        let m;
        while ((m = tTextRe.exec(helperCode))) {
          if (refKeys.has(m[1])) usedKeys.add(m[1]);
          else errors.push(`[无效词条引用] ${rel}: tText('${m[1]}') 未在 UI_TEXT 中定义`);
        }
        while ((m = mapValRe.exec(helperCode))) {
          if (refKeys.has(m[1])) usedKeys.add(m[1]);
        }
      }
      continue;
    }

    let m;
    while ((m = tCallRe.exec(clean))) {
      const key = m[1];
      const line = clean.slice(0, m.index).split('\n').length;
      if (refKeys.has(key)) {
        usedKeys.add(key);
      } else {
        errors.push(`[无效词条引用] ${rel}:${line} t('${key}') 未在 UI_TEXT 中定义`);
      }
    }
    while ((m = tTextRe.exec(clean))) {
      const key = m[1];
      const line = clean.slice(0, m.index).split('\n').length;
      if (refKeys.has(key)) {
        usedKeys.add(key);
      } else {
        errors.push(`[无效词条引用] ${rel}:${line} tText(..., '${key}') 未在 UI_TEXT 中定义`);
      }
    }
  }

  const unusedKeys = [...refKeys].filter((k) => !usedKeys.has(k));
  return { errors, usedCount: usedKeys.size, unusedKeys };
}

/** 检查表达式节点是否判定 locale === 'en' 或 locale === 'zh' */
function isLocaleCondition(cond) {
  const txt = cond.getText();
  return /\blocale\b/.test(txt) && (/['"]en['"]/.test(txt) || /['"]zh['"]/.test(txt));
}

/** 判断表达式是否属于纯字面量（字符串/模板字符串且含文本） */
function isLiteralTextExpr(node) {
  if (!node) return false;
  if (ts.isParenthesizedExpression(node)) return isLiteralTextExpr(node.expression);
  if (ts.isConditionalExpression(node)) {
    return isLiteralTextExpr(node.whenTrue) && isLiteralTextExpr(node.whenFalse);
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
  if (ts.isTemplateExpression(node)) {
    const staticText = node.head.text + node.templateSpans.map((s) => s.literal.text).join('');
    return /[A-Za-z\u4e00-\u9fff]/.test(staticText);
  }
  return false;
}

/** 判断节点是否位于合法双语上下文（{ zh, en }、pickBi(...)、console/throw、或 locale 条件分支） */
function isInBilingualOrNonUiContext(node, sourceFile, rel) {
  let cur = node.parent;
  while (cur) {
    // 1. Property `{ zh: '...', en: '...' }` or `reasonZh` / `titleZh` / `nameZh` / `labelZh` / `objectiveZh` / `factionZh`
    if (ts.isPropertyAssignment(cur)) {
      const propName = getPropName(cur.name);
      if (propName && (/^(zh|en|lockRuleZh|stage|copy|seal)$/.test(propName) || /Zh$/.test(propName))) {
        // Verify sibling En property exists if object literal has Zh property
        if (propName === 'zh' || /Zh$/.test(propName)) {
          const obj = cur.parent;
          if (ts.isObjectLiteralExpression(obj)) {
            const enName = propName === 'zh' ? 'en' : propName.replace(/Zh$/, 'En');
            const hasEn = obj.properties.some((p) => ts.isPropertyAssignment(p) && getPropName(p.name) === enName);
            if (hasEn) return { ok: true, kind: 'bilingual-obj' };
          }
        } else if (propName === 'stage' && rel.endsWith('BattleRuntime.ts')) {
          return { ok: true, kind: 'bilingual-obj' };
        }
      }
    }
    // 2. Call to pickBi(locale, zh, en) / emitLoad(pct, zh, en) / console.* / new Error(...)
    if (ts.isCallExpression(cur)) {
      const callee = cur.expression.getText(sourceFile);
      if (
        callee === 'pickBi' ||
        callee === 'emitLoad' ||
        callee.startsWith('console.') ||
        callee === 'RegExp'
      ) {
        return { ok: true, kind: 'bilingual-call' };
      }
    }
    if (ts.isNewExpression(cur)) {
      const callee = cur.expression.getText(sourceFile);
      if (callee === 'Error' || callee === 'TypeError' || callee === 'RangeError') {
        return { ok: true, kind: 'error-msg' };
      }
    }
    // 3. Inside `locale === 'en' ? ... : ...` or `en ? ... : ...`
    if (ts.isConditionalExpression(cur)) {
      const condText = cur.condition.getText(sourceFile);
      if (isLocaleCondition(cur.condition) || /\b(?:en|isEn|isZh)\b/.test(condText)) {
        return { ok: true, kind: 'locale-ternary', ternary: cur };
      }
    }
    // 4. Inside `if (locale === 'en') ... else ...`
    if (ts.isIfStatement(cur)) {
      const condText = cur.expression.getText(sourceFile);
      if (isLocaleCondition(cur.expression) || /\b(?:en|isEn|isZh)\b/.test(condText)) {
        return { ok: true, kind: 'locale-if' };
      }
    }
    // 5. Inside `zh: Record<string, string>` paired with `en: Record<string, string>` (handled by inline check)
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name) && cur.name.text === 'zh') {
      return { ok: true, kind: 'bilingual-var' };
    }
    cur = cur.parent;
  }
  return { ok: false, kind: 'bare' };
}

/** 扫描一段 JS/TS 代码中的：裸硬编码中文 + 组件内联字面量 locale 三元 */
function scanJsOrTsBlock(code, rel, baseLine, opts) {
  const sf = ts.createSourceFile(rel, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const bareHardcoded = [];
  const inlineBypass = [];
  const allowedLiterals = ALLOWED_LITERALS_BY_FILE[rel] || new Set();

  function visit(node) {
    // Check inline literal ternary bypassing UI_TEXT in Vue components
    if (opts.checkInlineTernary && ts.isConditionalExpression(node)) {
      const condText = node.condition.getText(sf);
      const isLoc = isLocaleCondition(node.condition) || /^(?:en|isEn|isZh)$/.test(condText.trim());
      if (isLoc && isLiteralTextExpr(node.whenTrue) && isLiteralTextExpr(node.whenFalse)) {
        const tTrue = node.whenTrue.getText(sf);
        const tFalse = node.whenFalse.getText(sf);
        const rawTrue = extractStringLiteral(node.whenTrue);
        const rawFalse = extractStringLiteral(node.whenFalse);
        const isAllowedSelf =
          (rawTrue && allowedLiterals.has(rawTrue)) || (rawFalse && allowedLiterals.has(rawFalse));
        const hasText = CJK_RE.test(tTrue) || CJK_RE.test(tFalse);
        if (hasText && !isAllowedSelf) {
          inlineBypass.push({
            file: rel,
            line: baseLine + lineOf(sf, node.getStart(sf)) - 1,
            snippet: node.getText(sf).replace(/\s+/g, ' ').slice(0, 96),
          });
        }
      }
    }

    // Check bare hardcoded CJK string literals / template literals
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const text = node.text;
      if (CJK_RE.test(text) && !allowedLiterals.has(text.trim())) {
        const ctx = isInBilingualOrNonUiContext(node, sf, rel);
        if (!ctx.ok) {
          bareHardcoded.push({
            file: rel,
            line: baseLine + lineOf(sf, node.getStart(sf)) - 1,
            snippet: text.replace(/\s+/g, ' ').slice(0, 80),
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sf);
  return { bareHardcoded, inlineBypass };
}

/** 扫描 Vue <template> 中的裸硬编码中文、静态英文属性漏译、及内联三元绕过 */
function scanVueTemplate(tplContent, rel, startLine) {
  const bareHardcoded = [];
  const inlineBypass = [];
  const allowedLiterals = ALLOWED_LITERALS_BY_FILE[rel] || new Set();

  // Strip HTML comments while preserving line numbers
  const stripped = tplContent.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

  // 1. Scan Mustache {{ ... }} expressions via TS AST
  const mustacheRe = /\{\{([\s\S]*?)\}\}/g;
  let m;
  while ((m = mustacheRe.exec(stripped))) {
    const exprLine = startLine + stripped.slice(0, m.index).split('\n').length - 1;
    const res = scanJsOrTsBlock(`(${m[1]})`, rel, exprLine, { checkInlineTernary: true });
    bareHardcoded.push(...res.bareHardcoded);
    inlineBypass.push(...res.inlineBypass);
  }

  // 2. Scan Vue dynamic attribute bindings (:title="...", :aria-label="...", :placeholder="...")
  const dynAttrRe = /(?::|v-bind:)(title|aria-label|placeholder|alt)\s*=\s*"([^"]*)"/g;
  while ((m = dynAttrRe.exec(stripped))) {
    const attrLine = startLine + stripped.slice(0, m.index).split('\n').length - 1;
    const res = scanJsOrTsBlock(`(${m[2]})`, rel, attrLine, { checkInlineTernary: true });
    bareHardcoded.push(...res.bareHardcoded);
    inlineBypass.push(...res.inlineBypass);
  }

  // 3. Scan static attributes (title="...", aria-label="...", placeholder="...") containing bare CJK
  const staticAttrRe = /(?<![:\w-])(title|aria-label|placeholder|alt)\s*=\s*"([^"]*)"/g;
  while ((m = staticAttrRe.exec(stripped))) {
    const val = m[2].trim();
    if (CJK_RE.test(val) && !allowedLiterals.has(val)) {
      const attrLine = startLine + stripped.slice(0, m.index).split('\n').length - 1;
      bareHardcoded.push({
        file: rel,
        line: attrLine,
        snippet: `${m[1]}="${val.slice(0, 60)}"`,
      });
    }
  }

  // 4. Scan raw text nodes between `>` and `<` (after blanking out {{ ... }} expressions)
  const noMustache = stripped.replace(/\{\{[\s\S]*?\}\}/g, (blk) => blk.replace(/[^\n]/g, ' '));
  const textNodeRe = />([^<]+)</g;
  while ((m = textNodeRe.exec(noMustache))) {
    const rawText = m[1];
    const trimmed = rawText.trim();
    if (!trimmed) continue;
    if (CJK_RE.test(trimmed) && !allowedLiterals.has(trimmed)) {
      const nodeLine = startLine + noMustache.slice(0, m.index + 1).split('\n').length - 1;
      bareHardcoded.push({
        file: rel,
        line: nodeLine,
        snippet: trimmed.replace(/\s+/g, ' ').slice(0, 80),
      });
    }
  }

  return { bareHardcoded, inlineBypass };
}

/** [3/5 & 4/5] 扫描 Vue 组件、Store、核心运行时与会话层 */
function checkFrontendHardcoding() {
  const bareHardcoded = [];
  const inlineBypass = [];

  const vueFiles = [
    path.join(SRC_DIR, 'App.vue'),
    ...walkFiles(path.join(SRC_DIR, 'components'), ['.vue']),
  ].filter((f) => fs.existsSync(f));

  for (const file of vueFiles) {
    const rel = relPath(file);
    const raw = fs.readFileSync(file, 'utf8');
    const blocks = extractVueBlocks(raw);
    if (blocks.template) {
      const tRes = scanVueTemplate(blocks.template.content, rel, blocks.template.startLine);
      bareHardcoded.push(...tRes.bareHardcoded);
      inlineBypass.push(...tRes.inlineBypass);
    }
    if (blocks.script) {
      const sRes = scanJsOrTsBlock(blocks.script.content, rel, blocks.script.startLine, {
        checkInlineTernary: true,
      });
      bareHardcoded.push(...sRes.bareHardcoded);
      inlineBypass.push(...sRes.inlineBypass);
    }
  }

  // Scan stores, runtime core, and battle session (bare CJK without English counterpart;
  // runtime core also enforces UI_TEXT over inline locale ternaries)
  const tsScanDirs = [
    { dir: path.join(SRC_DIR, 'stores'), checkInlineTernary: false },
    { dir: path.join(SRC_DIR, 'game', 'core'), checkInlineTernary: true },
    { dir: path.join(SRC_DIR, 'game', 'session'), checkInlineTernary: false },
  ];
  for (const { dir, checkInlineTernary } of tsScanDirs) {
    for (const file of walkFiles(dir, ['.ts'])) {
      const rel = relPath(file);
      const raw = fs.readFileSync(file, 'utf8');
      const res = scanJsOrTsBlock(raw, rel, 1, { checkInlineTernary });
      bareHardcoded.push(...res.bareHardcoded);
      inlineBypass.push(...res.inlineBypass);
    }
  }

  return { bareHardcoded, inlineBypass };
}

/** [5/5] 模拟层与数据层双语对象（{ zh, en }）完整性检查 */
function checkSimBilingualData() {
  const errors = [];
  const simDir = path.join(SRC_DIR, 'game', 'sim');
  const files = walkFiles(simDir, ['.js', '.ts']);
  let checkedPairs = 0;

  for (const file of files) {
    const rel = relPath(file);
    const raw = fs.readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(rel, raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

    function visit(node) {
      if (ts.isObjectLiteralExpression(node)) {
        const props = new Map();
        for (const p of node.properties) {
          if (ts.isPropertyAssignment(p)) {
            const k = getPropName(p.name);
            if (k) props.set(k, p);
          }
        }
        if (props.has('zh')) {
          const parentProp =
            ts.isPropertyAssignment(node.parent) ? getPropName(node.parent.name) : null;
          if (!parentProp || !SIM_IGNORE_ZH_ONLY_PARENTS.has(parentProp)) {
            checkedPairs++;
            const zhProp = props.get('zh');
            const zhLine = lineOf(sf, zhProp.getStart(sf));
            if (!props.has('en')) {
              errors.push(`[模拟层缺英文] ${rel}:${zhLine} 对象包含 zh 但缺失 en`);
            } else {
              const enProp = props.get('en');
              const enStr = extractStringLiteral(enProp.initializer);
              if (enStr !== null) {
                if (!enStr.trim()) {
                  errors.push(`[模拟层空英文] ${rel}:${lineOf(sf, enProp.getStart(sf))} en 值为空字符串`);
                } else if (CJK_RE.test(enStr)) {
                  errors.push(`[模拟层英文含汉字] ${rel}:${lineOf(sf, enProp.getStart(sf))} en="${enStr.slice(0, 60)}"`);
                }
              } else if (ts.isArrayLiteralExpression(enProp.initializer)) {
                for (const el of enProp.initializer.elements) {
                  const s = extractStringLiteral(el);
                  if (s !== null && CJK_RE.test(s)) {
                    errors.push(`[模拟层英文数组含汉字] ${rel}:${lineOf(sf, el.getStart(sf))} "${s.slice(0, 60)}"`);
                  }
                }
              }
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sf);
  }

  return { errors, checkedPairs };
}

export function runI18nCheck(options = {}) {
  const verbose = options.verbose === true;
  const allowInline = options.allowInline === true;

  const locales = parseUiTextDictionary();
  const parityErrors = checkUiTextParity(locales);
  const refCheck = checkKeyReferences(locales);
  const frontCheck = checkFrontendHardcoding();
  const simCheck = checkSimBilingualData();

  const allBlocking = [
    ...parityErrors,
    ...refCheck.errors,
    ...frontCheck.bareHardcoded.map((h) => `[裸硬编码中文] ${h.file}:${h.line} "${h.snippet}"`),
    ...(allowInline
      ? []
      : frontCheck.inlineBypass.map((h) => `[内联三元绕过UI_TEXT] ${h.file}:${h.line} ${h.snippet}`)),
    ...simCheck.errors,
  ];

  return {
    ok: allBlocking.length === 0,
    locales: Object.keys(locales),
    totalKeys: locales[REFERENCE_LOCALE].size,
    usedCount: refCheck.usedCount,
    unusedKeys: refCheck.unusedKeys,
    simPairs: simCheck.checkedPairs,
    parityErrors,
    refErrors: refCheck.errors,
    bareHardcoded: frontCheck.bareHardcoded,
    inlineBypass: frontCheck.inlineBypass,
    simErrors: simCheck.errors,
    allBlocking,
    verbose,
  };
}

function main() {
  const verbose = process.argv.includes('--verbose') || process.argv.includes('--list-unused');
  const allowInline = process.argv.includes('--allow-inline');

  console.log(`=== [check-i18n] 三国·破阵 多语言健康与硬编码检测 (reference: ${REFERENCE_LOCALE}) ===\n`);

  const res = runI18nCheck({ verbose, allowInline });

  if (!res.ok) {
    console.log('--- 检查未通过 ---\n');
    if (res.parityErrors.length) {
      console.log(`[1/5] UI_TEXT 词典对齐问题 (${res.parityErrors.length}):`);
      res.parityErrors.forEach((e) => console.log(`  - ${e}`));
      console.log('');
    }
    if (res.refErrors.length) {
      console.log(`[2/5] 无效 t() 词条引用 (${res.refErrors.length}):`);
      res.refErrors.forEach((e) => console.log(`  - ${e}`));
      console.log('');
    }
    if (res.bareHardcoded.length) {
      console.log(`[3/5] 裸硬编码中文（缺少英文分支）(${res.bareHardcoded.length}):`);
      res.bareHardcoded.forEach((h) => console.log(`  - ${h.file}:${h.line}  "${h.snippet}"`));
      console.log('');
    }
    if (!allowInline && res.inlineBypass.length) {
      console.log(`[4/5] Vue 内联字面量三元绕过 UI_TEXT (${res.inlineBypass.length}):`);
      res.inlineBypass.forEach((h) => console.log(`  - ${h.file}:${h.line}  ${h.snippet}`));
      console.log('');
    }
    if (res.simErrors.length) {
      console.log(`[5/5] 模拟层双语对象缺失/异常 (${res.simErrors.length}):`);
      res.simErrors.forEach((e) => console.log(`  - ${e}`));
      console.log('');
    }
    console.log(`Summary: 失败（共 ${res.allBlocking.length} 项待修复）`);
    process.exit(1);
  }

  console.log('✓ [1/5] UI_TEXT 词典中英 key、类型、非空与纯英文校验全部通过');
  console.log(`✓ [2/5] 运行时 t()/tText() 引用全部合法（已引用 ${res.usedCount}/${res.totalKeys} 条）`);
  console.log('✓ [3/5] Vue / Store / Runtime 零裸硬编码中文');
  console.log(
    allowInline
      ? `ℹ [4/5] 内联三元绕过检测已放行（当前 ${res.inlineBypass.length} 处）`
      : '✓ [4/5] Vue 组件零内联字面量三元绕过 UI_TEXT'
  );
  console.log(`✓ [5/5] 模拟层 ${res.simPairs} 组 { zh, en } 双语数据完整无缺漏`);

  if (res.unusedKeys.length) {
    console.log(`\n--- 可能未使用的 UI_TEXT key: ${res.unusedKeys.length} 个（仅供参考）---`);
    if (verbose) {
      res.unusedKeys.forEach((k) => console.log(`  ${k}`));
    } else {
      console.log('  使用 node scripts/check-i18n.mjs --verbose 查看完整列表');
    }
  }

  console.log('\nSummary: 成功');
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main();
}
