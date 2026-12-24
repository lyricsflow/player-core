#!/usr/bin/env node
/**
 * LyricsFlow — i18n Hardcoded Text Finder & Language Coverage Auditor
 *
 * Scans `/main` and `/main/vendor/yourlyrics/src/renderer` for:
 *  1. Untranslated HTML text nodes and attributes (placeholder, title, aria-label, alt)
 *  2. Hardcoded JS UI strings (.textContent, .innerHTML, toasts, dialogs, HTML templates)
 *  3. Missing or unused translation keys across all languages in `main/js/i18n.js`
 *
 * Usage:
 *   node main/scripts/i18n-audit.mjs
 *   node main/scripts/i18n-audit.mjs --scope main|vendor|all
 *   node main/scripts/i18n-audit.mjs --json i18n-report.json
 *   node main/scripts/i18n-audit.mjs --md i18n-report.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MAIN_ROOT = path.resolve(__dirname, '..');
const VENDOR_RENDERER_ROOT = path.join(MAIN_ROOT, 'vendor', 'yourlyrics', 'src', 'renderer');
const I18N_FILE = path.join(MAIN_ROOT, 'js', 'i18n.js');

// Parse CLI flags
const args = process.argv.slice(2);
let scope = 'all'; // 'main' | 'vendor' | 'all'
let jsonOut = null;
let mdOut = null;
let strictMode = false;

for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--scope' && args[i + 1]) {
    scope = args[++i].toLowerCase();
  } else if (args[i] === '--json' && args[i + 1]) {
    jsonOut = args[++i];
  } else if (args[i] === '--md' && args[i + 1]) {
    mdOut = args[++i];
  } else if (args[i] === '--strict' || args[i] === '--check') {
    strictMode = true;
  }
}

const SKIP_JS_FILES = new Set([
  'i18n.js',
  'decode-audio.js',
  'spline.js',
  'spring.js',
  'is-rtl.js',
  'amp-parser.js',
  'arabic-metadata.js',
]);

const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', 'temp', 'images', 'icons', 'fonts', 'favicon', 'm3u8', 'css']);

function walkFiles(dir, exts, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walkFiles(full, exts, results);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!exts.has(ext)) continue;
      if (ext === '.js' && SKIP_JS_FILES.has(entry.name)) continue;
      results.push(full);
    }
  }
  return results;
}

function isLikelyHumanText(str) {
  if (!str) return false;
  const cleaned = str
    .replace(/\$\{[^}]*\}/g, ' ')
    .replace(/&[a-zA-Z0-9#]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2) return false;
  // Must contain at least two letters (Latin, Arabic, CJK, Cyrillic, etc.)
  const letters = cleaned.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0600-\u06FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g);
  if (!letters || letters.length < 2) return false;

  // Exclude URLs, paths, MIME types, CSS selectors/blocks, code snippets, hex/SVG
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|#|data:|blob:|mailto:|rgba?\(|var\(--)/i.test(cleaned)) return false;
  if (/^[a-z0-9_./:-]+$/i.test(cleaned) && (cleaned.includes('/') || cleaned.includes('_') || cleaned.includes(':'))) return false;
  if (/^[A-Z0-9_]+$/.test(cleaned) && cleaned.includes('_')) return false;
  if (/^[a-z]+([A-Z][a-z0-9]+)+$/.test(cleaned)) return false; // camelCase identifier
  if (/^[a-z]+(-[a-z0-9]+)+$/.test(cleaned) && cleaned.split('-').length >= 2 && !/^(up-next|sign-in|log-in|log-out|add-to)$/i.test(cleaned)) return false; // kebab-case CSS class
  if (/^[\d\s.,:%+\-×x/()[\]{}|•·—–…!@#$^&*=<>?~`]+$/.test(cleaned)) return false;
  // Reject CSS rules, properties, gradients, keyframes, inline styles
  if (/[{}].*:.*;|@media\b|@keyframes\b|var\(--|linear-gradient\(|radial-gradient\(|cubic-bezier\(|translate3d\(|calc\(|!important\b/i.test(cleaned)) return false;
  if (/^[.#][a-zA-Z_-][\w-]*(\s+[.#a-zA-Z_>~+:,[\]="\s-]+)?$/.test(cleaned)) return false;
  if (/\b(?:px|rem|em|vh|vw|deg|ms)\s*;/.test(cleaned)) return false;
  // Reject JS code expressions, SVG path data, MIME/codec strings, HTTP headers
  if (/=>|\bfunction\s*\(|===|!==|&&|\|\||^\s*M\s*-?\d/.test(cleaned)) return false;
  if (/^(?:audio|video|image|text|application)\/[a-z0-9.+-]+/i.test(cleaned)) return false;
  if (/^(?:Content-Type|Authorization|Accept|Bearer\b|Cache-Control|X-)/i.test(cleaned)) return false;
  // Reject common single-word technical/DOM tokens (all lowercase)
  if (/^(?:click|change|input|keydown|keyup|mousedown|mouseup|pointerdown|pointerup|focus|blur|scroll|resize|load|error|abort|ended|play|pause|playing|waiting|timeupdate|loadedmetadata|canplay|none|auto|block|flex|grid|inline|hidden|visible|active|open|closed|true|false|null|undefined|string|number|boolean|object|function|utf-?8|anonymous|lazy|eager|button|submit|reset|text|range|checkbox|radio|canvas|video|audio|iframe|script|style|div|span|img|svg|path|get|post|put|delete|patch|head|options|cors|same-origin|no-referrer|default|inherit|initial|unset|ltr|rtl|dark|light|system)$/i.test(cleaned)) return false;

  return true;
}

function suggestKey(fileRel, text) {
  const base = path.basename(fileRel, path.extname(fileRel))
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  const slug = text
    .replace(/\$\{[^}]*\}/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join('_');
  return `${base}_${slug || 'label'}`;
}

function lineNumberAt(content, index) {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function scanHtmlFile(filePath, rootLabel) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(MAIN_ROOT, filePath).replace(/\\/g, '/');
  const findings = [];

  // Mask <script>, <style>, <svg>, and HTML comments with spaces/newlines to keep line numbers exact
  const masked = content.replace(
    /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<svg\b[^>]*>[\s\S]*?<\/svg>/gi,
    (m) => m.replace(/[^\n]/g, ' ')
  );

  // 1. Check user-facing HTML attributes lacking matching data-i18n-*
  const tagRe = /<([a-zA-Z][a-zA-Z0-9-]*)(\s+[^>]*?)?>/g;
  let tagMatch;
  while ((tagMatch = tagRe.exec(masked)) !== null) {
    const tagName = tagMatch[1].toLowerCase();
    const attrs = tagMatch[2] || '';
    if (tagName === 'meta' || tagName === 'link' || tagName === 'script' || tagName === 'style') continue;

    for (const attrName of ['placeholder', 'title', 'aria-label', 'alt']) {
      const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
      const m = attrs.match(attrRe);
      if (!m) continue;
      const val = (m[1] ?? m[2] ?? '').trim();
      if (!isLikelyHumanText(val)) continue;
      const i18nAttr = `data-i18n-${attrName}`;
      if (new RegExp(`\\b${i18nAttr}\\s*=`, 'i').test(attrs)) continue;
      // Also allow data-i18n on same tag if it covers title/alt? No, i18n.js checks data-i18n-{attr}
      const line = lineNumberAt(content, tagMatch.index);
      const suggested = suggestKey(rel, val);
      findings.push({
        scope: rootLabel,
        file: rel,
        line,
        kind: `html-attr:${attrName}`,
        text: val,
        suggestedKey: suggested,
        action: `Add ${i18nAttr}="${suggested}" and define "${suggested}" in main/js/i18n.js`,
      });
    }
  }

  // 2. Check visible text between tags where opening tag lacks data-i18n
  const textNodeRe = /<([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>([^<]+)<\/\1>/g;
  let tnMatch;
  while ((tnMatch = textNodeRe.exec(masked)) !== null) {
    const tagName = tnMatch[1].toLowerCase();
    const attrs = tnMatch[2] || '';
    const inner = tnMatch[3].replace(/\s+/g, ' ').trim();
    if (tagName === 'option' && /\bdata-i18n\b/i.test(attrs)) continue;
    if (/\bdata-i18n\b/i.test(attrs)) continue;
    if (!isLikelyHumanText(inner)) continue;

    const line = lineNumberAt(content, tnMatch.index);
    const suggested = suggestKey(rel, inner);
    findings.push({
      scope: rootLabel,
      file: rel,
      line,
      kind: `html-text:<${tagName}>`,
      text: inner,
      suggestedKey: suggested,
      action: `Add data-i18n="${suggested}" to <${tagName}> and define "${suggested}" in main/js/i18n.js`,
    });
  }

  return findings;
}

function scanJsFile(filePath, rootLabel) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(MAIN_ROOT, filePath).replace(/\\/g, '/');
  const findings = [];
  const seenAtLine = new Set();

  // Strip block comments and single-line comments (preserving newlines)
  const masked = content
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, (m, prefix) => prefix + ' '.repeat(m.length - prefix.length));

  const addFinding = (index, kind, rawText) => {
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!isLikelyHumanText(text)) return;
    const line = lineNumberAt(content, index);
    const dedupeKey = `${line}:${text}`;
    if (seenAtLine.has(dedupeKey)) return;
    seenAtLine.add(dedupeKey);
    const suggested = suggestKey(rel, text);
    findings.push({
      scope: rootLabel,
      file: rel,
      line,
      kind,
      text: text.length > 100 ? `${text.slice(0, 97)}...` : text,
      suggestedKey: suggested,
      action: `Replace with t('${suggested}') and add "${suggested}" to main/js/i18n.js`,
    });
  };

  // Helper: ignore lines that are clearly non-UI (logging, errors, selectors, storage, imports, style injection)
  const getLineAt = (index) => {
    const start = masked.lastIndexOf('\n', index - 1) + 1;
    const endIdx = masked.indexOf('\n', index);
    return masked.slice(start, endIdx === -1 ? masked.length : endIdx);
  };
  const isNonUiLine = (line) =>
    /\b(console\.(log|warn|error|info|debug)|throw\s+new\s+Error|import\s+|from\s+['"]|querySelector|getElementById|getElementsBy|addEventListener|removeEventListener|localStorage|sessionStorage|classList\.|style\.|createElement|dataset\.|RegExp)\b/.test(line);

  // Pattern A: DOM text/attr assignments like .textContent = '...', .title = "...", .placeholder = `...`, createTextNode('...')
  const domAssignRe = /\.(textContent|innerText|placeholder|title|ariaLabel|alt|label)\s*=\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/g;
  let m;
  while ((m = domAssignRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    // Skip injected <style> element CSS assignments (e.g. style.textContent = '.foo { ... }')
    const line = getLineAt(m.index);
    if (m[1] === 'textContent' && /\bstyle\w*\s*\.textContent\b/i.test(line)) continue;
    addFinding(m.index, `js-dom:.${m[1]}`, val);
  }

  const createTextNodeRe = /\.createTextNode\(\s*(['"`])((?:\\.|(?!\1)[^\\])*?)\1\s*\)/g;
  while ((m = createTextNodeRe.exec(masked)) !== null) {
    const val = m[2];
    if (/\bt\s*\(/.test(val)) continue;
    addFinding(m.index, 'js-dom:createTextNode', val);
  }

  // Pattern B: setAttribute('title'|'placeholder'|'aria-label'|'alt', '...')
  const setAttrRe = /\.setAttribute\(\s*['"](title|placeholder|aria-label|alt)['"]\s*,\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2\s*\)/g;
  while ((m = setAttrRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    addFinding(m.index, `js-attr:${m[1]}`, val);
  }

  // Pattern C: UI dialogs & toast notifications
  const dialogRe = /\b(showToast|aeroAlert|aeroConfirm|aeroPrompt|alert|confirm|prompt)\s*\(\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/g;
  while ((m = dialogRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    addFinding(m.index, `js-dialog:${m[1]}`, val);
  }

  // Mask embedded <style> and <script> blocks inside JS HTML templates so CSS/JS inside templates isn't flagged
  const maskedHtml = masked.replace(
    /<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>/gi,
    (blk) => blk.replace(/[^\n]/g, ' ')
  );

  // Pattern D: Hardcoded visible text inside HTML template literals (>Text<)
  const htmlChunkRe = />([^<>${}`\n][^<>{}`\n]*)</g;
  while ((m = htmlChunkRe.exec(maskedHtml)) !== null) {
    const val = m[1].trim();
    if (!val) continue;
    // Ignore obvious JS comparison operators like `a > b < c`
    const before = maskedHtml.slice(Math.max(0, m.index - 40), m.index);
    if (!/<[a-zA-Z][^>]*$/.test(before)) continue;
    addFinding(m.index, 'js-template-html', val);
  }

  // Pattern D2: Hardcoded user-facing HTML attributes inside JS template literals (placeholder, title, aria-label, alt)
  const tplTagRe = /<([a-zA-Z][a-zA-Z0-9-]*)(\s+[^>]*?)>/g;
  while ((m = tplTagRe.exec(maskedHtml)) !== null) {
    const tagName = m[1].toLowerCase();
    const attrs = m[2] || '';
    if (tagName === 'meta' || tagName === 'link' || tagName === 'script' || tagName === 'style' || tagName === 'svg' || tagName === 'path') continue;
    for (const attrName of ['placeholder', 'title', 'aria-label', 'alt']) {
      const attrRe = new RegExp(`\\b${attrName}\\s*=\\s*"([^"]*)"`, 'i');
      const am = attrs.match(attrRe);
      if (!am) continue;
      const val = am[1].trim();
      if (!val || /\bt\s*\(/.test(val)) continue;
      if (new RegExp(`\\bdata-i18n-${attrName}\\s*=`, 'i').test(attrs)) continue;
      addFinding(m.index, `js-template-attr:${attrName}`, val);
    }
  }

  // Pattern E: Hardcoded UI text in frontend object properties
  const objPropRe = /\b(eyebrow|title|subtitle|sub|label|desc|description|message|heading|header|badge|tag|reason|cta|buttonText|emptyText|emptyTitle|emptyDesc|confirmText|cancelText|okText|actionLabel|placeholder|tooltip|text|caption|hint|summary)\s*:\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/g;
  while ((m = objPropRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    const line = getLineAt(m.index);
    if (isNonUiLine(line)) continue;
    if (/^\s*\{?\s*[a-zA-Z0-9_.]+\s*:\s*t\s*\(/.test(line)) continue;
    addFinding(m.index, `js-obj-prop:${m[1]}`, val);
  }

  // Pattern F: Hardcoded UI strings in return / ternary / fallback expressions
  const exprStrRe = /(?:(\breturn)\s+|(\?|:|\|\||\?\?)\s*)(['"`])((?:\\.|(?!\3)[^\\])*?)\3/g;
  while ((m = exprStrRe.exec(masked)) !== null) {
    const op = m[1] || m[2];
    const val = m[4];
    if (/\bt\s*\(/.test(val)) continue;
    // Skip `t('key') || 'Fallback'` since that key is already i18n-wired
    const before = masked.slice(Math.max(0, m.index - 45), m.index);
    if ((op === '||' || op === '??') && /\bt\s*\([^)]*\)\s*$/.test(before)) continue;
    // Skip object key colons like `key: 'value'` (handled by Pattern E)
    if (op === ':' && /[a-zA-Z0-9_'"\]]\s*$/.test(before) && !/\?[^:\n]*$/.test(before)) continue;
    const line = getLineAt(m.index);
    if (isNonUiLine(line)) continue;
    // Require space or sentence punctuation for expression strings to avoid single-word code tokens
    if (!/\s/.test(val) && !/^[A-Z][a-z]{3,}[.!?…]?$/.test(val)) continue;
    addFinding(m.index, `js-expr:${op}`, val);
  }

  // Pattern G: Assignments to UI-named variables (reason = '...', stationName = `...`, etc.)
  const varAssignRe = /\b(reason|label|title|subtitle|badge|eyebrow|status|stationName|displayTitle|heading|message|emptyMsg)\s*=\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/g;
  while ((m = varAssignRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    const line = getLineAt(m.index);
    if (isNonUiLine(line)) continue;
    addFinding(m.index, `js-var:${m[1]}`, val);
  }

  return findings;
}

function parseTranslationsObject(src) {
  const match = src.match(/const\s+TRANSLATIONS\s*=\s*(\{[\s\S]*?\r?\n\});/);
  if (!match) return null;
  try {
    return new Function(`return (${match[1]});`)();
  } catch {
    return null;
  }
}

function auditI18nDictionary() {
  if (!fs.existsSync(I18N_FILE)) {
    return { error: `i18n.js not found at ${I18N_FILE}` };
  }
  const src = fs.readFileSync(I18N_FILE, 'utf8');

  // Extract supported language codes
  const langCodes = [];
  const langRe = /\{\s*code:\s*['"]([^'"]+)['"]/g;
  let lm;
  while ((lm = langRe.exec(src)) !== null) {
    langCodes.push(lm[1]);
  }

  // Parse TRANSLATIONS object so we can inspect both keys and actual string values
  const parsedTranslations = parseTranslationsObject(src);
  const valuesByLang = {};
  const keysByLang = {};

  if (parsedTranslations) {
    for (const code of langCodes) {
      const dict = parsedTranslations[code] && typeof parsedTranslations[code] === 'object'
        ? parsedTranslations[code]
        : {};
      valuesByLang[code] = dict;
      keysByLang[code] = new Set(Object.keys(dict));
    }
  } else {
    // Fallback regex parser if TRANSLATIONS cannot be evaluated
    for (const code of langCodes) {
      const startPattern = new RegExp(`['"]${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]\\s*:\\s*\\{`);
      const startMatch = startPattern.exec(src);
      if (!startMatch) {
        valuesByLang[code] = {};
        keysByLang[code] = new Set();
        continue;
      }
      let idx = startMatch.index + startMatch[0].length;
      let depth = 1;
      while (idx < src.length && depth > 0) {
        const ch = src[idx];
        if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        idx += 1;
      }
      const block = src.slice(startMatch.index + startMatch[0].length, idx - 1);
      const dict = {};
      const keyValRe = /^\s*([a-zA-Z0-9_]+)\s*:\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/gm;
      let km;
      while ((km = keyValRe.exec(block)) !== null) {
        dict[km[1]] = km[3];
      }
      valuesByLang[code] = dict;
      keysByLang[code] = new Set(Object.keys(dict));
    }
  }

  // Find which keys are actually referenced in main/ and vendor/
  const usedKeys = new Set();
  const allFiles = [
    ...walkFiles(MAIN_ROOT, new Set(['.html', '.js'])),
    ...walkFiles(VENDOR_RENDERER_ROOT, new Set(['.html', '.js'])),
  ];
  const refRe = /\bt\(\s*['"]([a-zA-Z0-9_]+)['"]|data-i18n(?:-[a-z-]+)?\s*=\s*['"]([a-zA-Z0-9_]+)['"]/g;
  for (const f of allFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    let rm;
    while ((rm = refRe.exec(txt)) !== null) {
      usedKeys.add(rm[1] || rm[2]);
    }
  }

  // Master key set = union of all keys across all languages + all referenced keys
  const allKeys = new Set(usedKeys);
  for (const code of langCodes) {
    for (const k of (keysByLang[code] || [])) {
      allKeys.add(k);
    }
  }

  const baseKeys = keysByLang['en-US'] || new Set();
  const missingByLang = {};
  const emptyByLang = {};
  const withoutTextByLang = {};
  const coverageByLang = {};

  for (const code of langCodes) {
    const dict = valuesByLang[code] || {};
    const langSet = keysByLang[code] || new Set();
    const missing = [...allKeys].filter((k) => !langSet.has(k));
    const empty = [...langSet].filter((k) => typeof dict[k] !== 'string' || dict[k].trim() === '');
    const withoutText = [...new Set([...missing, ...empty])];
    const total = allKeys.size;
    const translated = Math.max(0, total - withoutText.length);
    const pct = total > 0 ? Math.round((translated / total) * 1000) / 10 : 100;

    missingByLang[code] = missing;
    emptyByLang[code] = empty;
    withoutTextByLang[code] = withoutText;
    coverageByLang[code] = {
      total,
      translated,
      missing: missing.length,
      empty: empty.length,
      withoutText: withoutText.length,
      percent: pct,
    };
  }

  const missingInBase = [...usedKeys].filter((k) => !baseKeys.has(k));
  const unusedKeys = [...allKeys].filter((k) => !usedKeys.has(k));

  return {
    languages: langCodes,
    totalMasterKeys: allKeys.size,
    baseKeyCount: baseKeys.size,
    missingByLang,
    emptyByLang,
    withoutTextByLang,
    coverageByLang,
    missingInBase,
    unusedKeys,
  };
}

function collectTargets() {
  const targets = [];
  if (scope === 'all' || scope === 'main') {
    // Top-level HTML in /main
    for (const entry of fs.readdirSync(MAIN_ROOT, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.html')) {
        targets.push({ file: path.join(MAIN_ROOT, entry.name), label: 'main' });
      }
    }
    // JS in /main/js
    for (const f of walkFiles(path.join(MAIN_ROOT, 'js'), new Set(['.js']))) {
      targets.push({ file: f, label: 'main' });
    }
  }
  if (scope === 'all' || scope === 'vendor') {
    for (const f of walkFiles(VENDOR_RENDERER_ROOT, new Set(['.html', '.js']))) {
      targets.push({ file: f, label: 'vendor' });
    }
  }
  return targets;
}

function buildMarkdownReport(findings, dictAudit) {
  const lines = [];
  lines.push('# LyricsFlow i18n Audit Report');
  lines.push('');
  lines.push(`- **Hardcoded UI strings found:** ${findings.length}`);
  lines.push(`- **Base (\`en-US\`) keys in \`main/js/i18n.js\`:** ${dictAudit.baseKeyCount ?? 0}`);
  lines.push(`- **Referenced keys missing from \`en-US\`:** ${(dictAudit.missingInBase || []).length}`);
  lines.push('');

  lines.push('## Language Coverage in `main/js/i18n.js`');
  lines.push('');
  lines.push('| Language | Missing Keys | Empty/No-Text Keys | Total Without Text | Coverage |');
  lines.push('| --- | ---: | ---: | ---: | ---: |');
  for (const lang of (dictAudit.languages || [])) {
    const cov = dictAudit.coverageByLang?.[lang];
    if (!cov) continue;
    lines.push(`| \`${lang}\` | ${cov.missing} | ${cov.empty} | ${cov.withoutText} | ${cov.percent}% (${cov.translated}/${cov.total}) |`);
  }
  lines.push('');

  const langsWithGaps = (dictAudit.languages || []).filter((lang) => (dictAudit.withoutTextByLang?.[lang]?.length || 0) > 0);
  if (langsWithGaps.length) {
    lines.push('## Strings Without Text Per Language');
    lines.push('');
    for (const lang of langsWithGaps) {
      const missing = dictAudit.missingByLang?.[lang] || [];
      const empty = dictAudit.emptyByLang?.[lang] || [];
      lines.push(`### \`${lang}\` (${missing.length} missing, ${empty.length} empty)`);
      lines.push('');
      for (const k of missing) {
        lines.push(`- [ ] \`${k}\` *(missing key)*`);
      }
      for (const k of empty) {
        lines.push(`- [ ] \`${k}\` *(empty/blank value)*`);
      }
      lines.push('');
    }
  }

  if (dictAudit.missingInBase?.length) {
    lines.push('## Referenced Keys Missing from `en-US`');
    lines.push('');
    for (const k of dictAudit.missingInBase) {
      lines.push(`- [ ] \`${k}\``);
    }
    lines.push('');
  }

  lines.push('## Hardcoded Text To Convert to i18n');
  lines.push('');
  const byFile = new Map();
  for (const f of findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }

  for (const [file, items] of byFile.entries()) {
    lines.push(`### \`${file}\` (${items.length})`);
    lines.push('');
    for (const item of items) {
      lines.push(`- [ ] **L${item.line}** \`${item.kind}\`: \`${item.text.replace(/`/g, "'")}\` -> ${item.action}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function main() {
  const targets = collectTargets();
  const findings = [];

  for (const { file, label } of targets) {
    if (file.endsWith('.html')) {
      findings.push(...scanHtmlFile(file, label));
    } else if (file.endsWith('.js')) {
      findings.push(...scanJsFile(file, label));
    }
  }

  const dictAudit = auditI18nDictionary();

  // Group findings by file for terminal summary
  const byFile = new Map();
  for (const f of findings) {
    if (!byFile.has(f.file)) byFile.set(f.file, []);
    byFile.get(f.file).push(f);
  }

  console.log('\n============================================================');
  console.log(' LyricsFlow i18n Audit Summary');
  console.log('============================================================');
  console.log(` Scope: ${scope}`);
  console.log(` Files scanned: ${targets.length}`);
  console.log(` Hardcoded UI text findings: ${findings.length}`);
  console.log(` Master key count (all langs + referenced): ${dictAudit.totalMasterKeys ?? 0}`);
  console.log(` Base en-US keys in main/js/i18n.js: ${dictAudit.baseKeyCount ?? 0}`);

  if (dictAudit.coverageByLang) {
    console.log('\n--- Strings Without Text Per Language (All Languages) ---');
    for (const lang of (dictAudit.languages || [])) {
      const cov = dictAudit.coverageByLang[lang];
      const noText = dictAudit.withoutTextByLang?.[lang] || [];
      const sample = noText.slice(0, 5).join(', ');
      console.log(
        `  ${lang.padEnd(8)} : ${String(cov.missing).padStart(4)} missing, ${String(cov.empty).padStart(3)} empty | ${String(cov.percent).padStart(5)}% (${cov.translated}/${cov.total})${sample ? ` (e.g. ${sample})` : ''}`
      );
    }
  }

  if (dictAudit.missingInBase?.length) {
    console.log(`\n--- Referenced Keys Missing From en-US (${dictAudit.missingInBase.length}) ---`);
    console.log(`  ${dictAudit.missingInBase.slice(0, 20).join(', ')}`);
  }

  console.log('\n--- Hardcoded Text By File ---');
  for (const [file, items] of [...byFile.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n  ${file} (${items.length} items)`);
    for (const item of items.slice(0, 8)) {
      console.log(`    L${String(item.line).padEnd(4)} [${item.kind}] "${item.text}"`);
      console.log(`          -> ${item.action}`);
    }
    if (items.length > 8) {
      console.log(`    ... and ${items.length - 8} more (use --md or --json to view all)`);
    }
  }

  if (jsonOut) {
    const outPath = path.resolve(process.cwd(), jsonOut);
    fs.writeFileSync(outPath, JSON.stringify({ scope, totalFindings: findings.length, dictAudit, findings }, null, 2), 'utf8');
    console.log(`\n[Saved JSON report] ${outPath}`);
  }

  if (mdOut) {
    const outPath = path.resolve(process.cwd(), mdOut);
    fs.writeFileSync(outPath, buildMarkdownReport(findings, dictAudit), 'utf8');
    console.log(`\n[Saved Markdown report] ${outPath}`);
  }

  console.log('');

  if (strictMode) {
    const totalWithoutText = Object.values(dictAudit.withoutTextByLang || {}).reduce((acc, arr) => acc + arr.length, 0);
    if (totalWithoutText > 0) {
      console.error(`[strict] Failing: ${totalWithoutText} missing/empty translation entries detected across languages.`);
      process.exitCode = 1;
    }
  }
}

main();
