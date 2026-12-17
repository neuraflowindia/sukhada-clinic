/* check-lines.mjs — no decorative line art (decision D-045; chunk 05 plan §6.1).
   Run from the website folder:  node scripts/check-lines.mjs
   Fails (exit code 1) when a component or stylesheet draws a line in an artery or vein colour:
     - an SVG <path>, <line> or <polyline> whose stroke (attribute or inline style) is an artery or vein colour;
     - a CSS `stroke` in an artery or vein colour (how most inline SVG lines are coloured);
     - a CSS border, outline or column rule in an artery or vein colour;
     - a hairline edge drawn with box-shadow (a 0-blur shadow of 1–3 px) in an artery or vein colour;
     - any gradient (background, mask, border-image, custom property) that uses an artery or vein colour.
   The colours: every `--artery*` and `--vein*` token, `--deep-life` (the artery colour on the deep grounds), the
   seams' old `--seam-a` / `--seam-v`, and every hex value those tokens take in tokens.css (day and night), also when
   written as rgb(). Not counted as a colour: `--vein-deep` (the deep field's ground, also the ink of every shadow),
   and any of the colours at less than 20% opacity (a hairline that faint reads as a neutral edge).
   A gradient or a plain background counts only where it draws a line: in a border image, or on an element 4 px thin
   or less (a coloured top edge, a rule, a drawn vessel), its size read from the same rule or from a base rule in the
   same file; filled faces (buttons), dots, glows and pools are surfaces, not lines.
   Not counted: the body picture (`src/components/art/Body*`) and the map (`src/components/art/ChartMap*`,
   `src/data/map/`), whose lines are artwork and a route; focus rings (rules for :focus, :focus-visible,
   :focus-within), invalid fields (:invalid, [aria-invalid]) and text selection, which are functional; and any line
   that carries the marker `line-ok:` with its reason in a comment (a functional line, for example a chosen tab's
   underline). Text colour, icon colour (`color`) and underlines of links are not lines in this sense. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'src');
const rel = (p) => relative(root, p).replace(/\\/g, '/');

const EXEMPT = [/^src\/components\/art\/Body/, /^src\/components\/art\/ChartMap/, /^src\/data\/map\//];

/* ---------- the colours ---------- */
const tokens = readFileSync(join(src, 'styles/tokens.css'), 'utf8');
const hexes = new Set();
for (const m of tokens.matchAll(/--(artery|vein)([\w-]*)\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) if (m[2] !== '-deep') hexes.add(m[3].toLowerCase());
for (const m of tokens.matchAll(/--deep-life\s*:\s*(#[0-9a-fA-F]{3,8})\b/g)) hexes.add(m[1].toLowerCase());
const rgbOf = (hex) => {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const colourRes = [
  /var\(\s*--(?:artery|vein(?!-deep\b))[\w-]*/i,
  /var\(\s*--deep-life\b/i,
  /var\(\s*--seam-[av]\b/i,
  ...[...hexes].flatMap((hex) => {
    const [r, g, b] = rgbOf(hex);
    return [new RegExp(`${hex}(?![0-9a-f])`, 'i'), new RegExp(`rgba?\\(\\s*${r}[\\s,]+${g}[\\s,]+${b}\\b(?![^)]*[/,]\\s*(0?\\.[01]\\d*|0)\\s*\\))`)];
  }),
];
const hasColour = (text) => colourRes.some((re) => re.test(text));
/* the rule's own size: a gradient on a thin element (≤ 4 px) is a drawn line */
const thin = (rule) => /(?:^|;)\s*(?:height|width|block-size|inline-size)\s*:\s*(?:[0-4](?:\.\d+)?px|0)\s*(?:;|$)/i.test(rule);

/* ---------- a small CSS reader: declarations with their selector chain and line ---------- */
function* declarations(css, firstLine = 1) {
  const stack = [];
  let buf = '';
  let bufLine = firstLine;
  let line = firstLine;
  let depth = 0; // parentheses
  let quote = null;
  let block = 0;
  const ids = [];
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '\n') line++;
    if (quote) {
      buf += ch;
      if (ch === quote && css[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const comment = css.slice(i, end < 0 ? css.length : end + 2);
      line += (comment.match(/\n/g) ?? []).length;
      if (/line-ok:/.test(comment)) buf += ' /*line-ok*/ ';
      i = end < 0 ? css.length : end + 1;
      continue;
    }
    if (!buf.trim()) bufLine = line;
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === '{') { stack.push(buf.trim()); ids.push(++block); buf = ''; continue; }
    if (depth === 0 && (ch === ';' || ch === '}')) {
      if (buf.trim() && stack.length) yield { decl: buf.trim(), selectors: [...stack], line: bufLine, block: ids[ids.length - 1] };
      buf = '';
      if (ch === '}') { stack.pop(); ids.pop(); }
      continue;
    }
    buf += ch;
  }
}

/* functional: focus rings, invalid fields, selection, and the states a control shows while it is pointed at, pressed,
   chosen or current (a ring that says "this one"), never a still decoration */
const FUNCTIONAL_SELECTOR = /:focus|:invalid|\[aria-invalid|::selection|:hover|:active|:checked|\[aria-(?:pressed|expanded|current|selected|checked)|\.is-chosen/;
function cssProblems(css, firstLine) {
  const out = [];
  const all = [...declarations(css, firstLine)];
  const blockText = new Map();
  const blockSel = new Map();
  for (const d of all) {
    blockText.set(d.block, `${blockText.get(d.block) ?? ''}${d.decl};`);
    blockSel.set(d.block, d.selectors[d.selectors.length - 1]);
  }
  /* selectors whose element is drawn 4 px thin or less somewhere in this file (sizes often sit in a base rule) */
  const parts = (sel) => sel.split(/,(?![^(]*\))/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const thinSel = new Set();
  for (const [b, text] of blockText) if (thin(text)) parts(blockSel.get(b)).forEach((x) => thinSel.add(x));
  const isThin = (block) => {
    if (thin(blockText.get(block) ?? '')) return true;
    return parts(blockSel.get(block) ?? '').some((x) => {
      const base = x.replace(/--[\w-]+/g, '');
      return [...thinSel].some((t) => x === t || base === t || x.startsWith(`${t} `));
    });
  };
  for (const { decl, selectors, line, block } of all) {
    const colon = decl.indexOf(':');
    if (colon < 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const value = decl.slice(colon + 1);
    if (!hasColour(value)) continue;
    if (decl.includes('/*line-ok*/') || selectors[selectors.length - 1].includes('/*line-ok*/')) continue;
    if (selectors.some((s) => FUNCTIONAL_SELECTOR.test(s))) continue;
    let kind = null;
    if (/gradient\(/i.test(value)) kind = prop.startsWith('border-image') || isThin(block) ? 'gradient line' : null;
    else if (/^background(-color)?$/.test(prop)) kind = isThin(block) ? 'filled line (thin)' : null;
    else if (prop.startsWith('--')) kind = null;
    else if (/^(border|outline|column-rule)(-|$)/.test(prop)) kind = prop;
    else if (prop === 'stroke') kind = 'stroke';
    else if (prop === 'box-shadow' && /(^|,)\s*(inset\s+)?(-?\d+(\.\d+)?px|0)\s+(-?\d+(\.\d+)?px|0)\s+(0|0px)\s+(\d(\.\d+)?px)?\s*(?=[^,]*(var\(|#|rgb))/i.test(value)) {
      /* a hairline: offsets, zero blur and a spread of 0–3 px, in the colour */
      const parts = value.split(/,(?![^(]*\))/).filter((p) => hasColour(p));
      if (parts.some((p) => /^\s*(inset\s+)?(-?[\d.]+px|0)\s+(-?[\d.]+px|0)\s+(0|0px)(\s+[0-3](\.\d+)?px)?\s+(var\(|#|rgb)/i.test(p))) kind = 'hairline box-shadow';
    }
    if (kind) out.push({ line, kind, text: `${selectors[selectors.length - 1].replace(/\/\*line-ok\*\//g, '').trim()} { ${decl.replace(/\s+/g, ' ').slice(0, 140)} }` });
  }
  return out;
}

/* ---------- markup: SVG lines with a coloured stroke ---------- */
function svgProblems(text) {
  const out = [];
  for (const m of text.matchAll(/<(path|line|polyline)\b[^>]*>/gi)) {
    const tag = m[0];
    const stroke = /\bstroke\s*=\s*["'{]([^"'}]*)/i.exec(tag)?.[1] ?? '';
    const style = /\bstyle\s*=\s*["']([^"']*)/i.exec(tag)?.[1] ?? '';
    const styleStroke = /(?:^|;)\s*stroke\s*:\s*([^;]*)/i.exec(style)?.[1] ?? '';
    if ((hasColour(stroke) || hasColour(styleStroke)) && !/line-ok:/.test(tag)) {
      const line = text.slice(0, m.index).split('\n').length;
      out.push({ line, kind: `svg <${m[1]}>`, text: tag.replace(/\s+/g, ' ').slice(0, 140) });
    }
  }
  return out;
}

/* ---------- walk ---------- */
function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(astro|css|tsx|svg)$/.test(f) ? [p] : [];
  });
}

const hits = [];
for (const file of walk(src)) {
  const name = rel(file);
  if (EXEMPT.some((re) => re.test(name))) continue;
  const text = readFileSync(file, 'utf8');
  const found = [];
  if (file.endsWith('.css')) found.push(...cssProblems(text, 1));
  else {
    for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      const start = text.slice(0, m.index + m[0].indexOf('>') + 1).split('\n').length;
      found.push(...cssProblems(m[1], start));
    }
    found.push(...svgProblems(text));
  }
  for (const f of found) hits.push({ file: name, ...f });
}

console.log(`Line check (D-045): artery and vein colours ${[...hexes].join(' ')} and their tokens`);
if (!hits.length) {
  console.log('  No decorative lines in artery or vein colours.');
} else {
  const byFile = new Map();
  for (const h of hits) byFile.set(h.file, [...(byFile.get(h.file) ?? []), h]);
  for (const [file, list] of byFile) {
    console.log(`\n  ${file}`);
    for (const h of list.sort((a, b) => a.line - b.line)) console.log(`    ${String(h.line).padStart(4)}  ${h.kind.padEnd(20)} ${h.text}`);
  }
  console.log(`\n${hits.length} line(s) in ${byFile.size} file(s). Remove them, or mark a functional line with a "line-ok: <reason>" comment.`);
  globalThis.process.exitCode = 1;
}
