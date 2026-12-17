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

for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--scope' && args[i + 1]) {
    scope = args[++i].toLowerCase();
  } else if (args[i] === '--json' && args[i + 1]) {
    jsonOut = args[++i];
  } else if (args[i] === '--md' && args[i + 1]) {
    mdOut = args[++i];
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

  // Exclude URLs, paths, MIME types, CSS selectors, code identifiers, hex/SVG
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|#|data:|blob:|mailto:|rgba?\(|var\(--)/i.test(cleaned)) return false;
  if (/^[a-z0-9_./:-]+$/i.test(cleaned) && (cleaned.includes('/') || cleaned.includes('_') || cleaned.includes(':'))) return false;
  if (/^[A-Z0-9_]+$/.test(cleaned) && cleaned.includes('_')) return false;
  if (/^[a-z]+([A-Z][a-z0-9]+)+$/.test(cleaned)) return false; // camelCase identifier
  if (/^[a-z]+(-[a-z0-9]+)+$/.test(cleaned) && cleaned.split('-').length >= 2 && !/^(up-next|sign-in|log-in|log-out|add-to)$/i.test(cleaned)) return false; // kebab-case CSS class
  if (/^[\d\s.,:%+\-×x/()[\]{}|•·—–…!@#$^&*=<>?~`]+$/.test(cleaned)) return false;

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

  // Pattern A: DOM text/attr assignments like .textContent = '...', .title = "...", .placeholder = `...`
  const domAssignRe = /\.(textContent|innerText|placeholder|title)\s*=\s*(['"`])((?:\\.|(?!\2)[^\\])*?)\2/g;
  let m;
  while ((m = domAssignRe.exec(masked)) !== null) {
    const val = m[3];
    if (/\bt\s*\(/.test(val)) continue;
    addFinding(m.index, `js-dom:.${m[1]}`, val);
  }

  // Pattern B: setAttribute('title'|'placeholder'|'aria-label', '...')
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

  // Pattern D: Hardcoded visible text inside HTML template literals (>Text<)
  const htmlChunkRe = />([^<>${}`\n][^<>{}`\n]*)</g;
  while ((m = htmlChunkRe.exec(masked)) !== null) {
    const val = m[1].trim();
    if (!val) continue;
    // Ignore obvious JS comparison operators like `a > b < c`
    const before = masked.slice(Math.max(0, m.index - 40), m.index);
    if (!/<[a-zA-Z][^>]*$/.test(before)) continue;
    addFinding(m.index, 'js-template-html', val);
  }

  return findings;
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

  // Extract keys per language block in TRANSLATIONS = { 'en-US': { ... }, 'ar': { ... } }
  const keysByLang = {};
  for (let i = 0; i < langCodes.length; i += 1) {
    const code = langCodes[i];
    const startPattern = new RegExp(`['"]${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]\\s*:\\s*\\{`);
    const startMatch = startPattern.exec(src);
    if (!startMatch) {
      keysByLang[code] = new Set();
      continue;
    }
    // Walk braces to find matching closing brace
    let idx = startMatch.index + startMatch[0].length;
    let depth = 1;
    while (idx < src.length && depth > 0) {
      const ch = src[idx];
      if (ch === '{') depth += 1;
      else if (ch === '}') depth -= 1;
      idx += 1;
    }
    const block = src.slice(startMatch.index + startMatch[0].length, idx - 1);
    const keySet = new Set();
    const keyRe = /^\s*([a-zA-Z0-9_]+)\s*:/gm;
    let km;
    while ((km = keyRe.exec(block)) !== null) {
      keySet.add(km[1]);
    }
    keysByLang[code] = keySet;
  }

  const baseKeys = keysByLang['en-US'] || new Set();
  const missingByLang = {};
  for (const code of langCodes) {
    if (code === 'en-US') continue;
    const langSet = keysByLang[code] || new Set();
    const missing = [...baseKeys].filter((k) => !langSet.has(k));
    missingByLang[code] = missing;
  }

  // Find which keys from en-US are actually referenced in main/ and vendor/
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

  const missingInBase = [...usedKeys].filter((k) => !baseKeys.has(k));
  const unusedKeys = [...baseKeys].filter((k) => !usedKeys.has(k));

  return {
    languages: langCodes,
    baseKeyCount: baseKeys.size,
    missingByLang,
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
  lines.push('| Language | Missing Keys |');
  lines.push('| --- | ---: |');
  for (const [lang, missing] of Object.entries(dictAudit.missingByLang || {})) {
    lines.push(`| \`${lang}\` | ${missing.length} |`);
  }
  lines.push('');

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
  console.log(` Base en-US keys in main/js/i18n.js: ${dictAudit.baseKeyCount ?? 0}`);

  if (dictAudit.missingByLang) {
    console.log('\n--- Missing Keys Per Language (vs en-US) ---');
    for (const [lang, missing] of Object.entries(dictAudit.missingByLang)) {
      const sample = missing.slice(0, 5).join(', ');
      console.log(`  ${lang.padEnd(8)} : ${String(missing.length).padStart(4)} missing${sample ? ` (e.g. ${sample})` : ''}`);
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
}

main();
