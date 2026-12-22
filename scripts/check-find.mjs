/* check-find.mjs — proves the find box of /questions on the real files: every line of check-find-list.yaml is typed on the
   English, the Hinglish and the Hindi page, and must bring its answer. Prints the misses; exits with code 1 if there is one.
   Run from the website folder:  node scripts/check-find.mjs            the list
                                 node scripts/check-find.mjs "kharcha" "फीस"  what these bring, on all three pages
   The page's own code runs here (lib/site-state.ts, components/questions/book.ts and find.ts): only Astro's file reader is
   replaced by a plain one. The women's care page is counted as built, so that the quiet row after a loss is proved too. */
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const yaml = (p) => parse(readFileSync(join(root, p), 'utf8'));

/* Astro's content reader, from the same files */
globalThis.__read = {
  async getEntry(_, id) { try { return { id, data: yaml(`src/data/${id}.yaml`) }; } catch (e) { if (e.code === 'ENOENT') return undefined; throw e; } },
  async getCollection() {
    const files = readdirSync(join(root, 'src/content'), { recursive: true }).map(String).filter((f) => f.endsWith('.yaml'));
    return files.map((f) => {
      const id = f.replace(/\\/g, '/').replace(/\.yaml$/, ''), data = yaml(`src/content/${f}`) ?? {};
      if (id.startsWith('pages/condition/') && data.general && !data.women) data.women = data.general;
      return { id, data };
    });
  },
};
registerHooks({
  resolve: (name, ctx, next) => (name === 'astro:content' ? { url: 'data:text/javascript,export const {getEntry,getCollection}=globalThis.__read', shortCircuit: true } : next(name, ctx)),
  load(url, ctx, next) {
    const got = next(url, ctx);
    return url.endsWith('/site-state.ts') ? { ...got, source: String(got.source).replaceAll('import.meta.env.DEV', 'false') } : got;
  },
});

const { getSiteState } = await import('../src/lib/site-state.ts');
const { askGroups, askProblems, findLists, findRows } = await import('../src/components/questions/book.ts');
const { makeFind } = await import('../src/components/questions/find.ts');

const PAGES = { en: '/questions', hinglish: '/hinglish/questions', hi: '/hi/questions' };
const finders = {};
for (const [lang, path] of Object.entries(PAGES)) {
  const site = await getSiteState({ url: new URL(`http://localhost${path}`), cookies: { get: () => undefined } });
  const groups = askGroups(site), problems = askProblems(site);
  finders[lang] = { find: makeFind(findRows(groups, problems), findLists(site)), groups, problems };
}
const name = (h) => (h.kind === 'problem' ? `problem:${h.id}` : h.id);

/* one search, looked at closely */
for (const one of process.argv.slice(2)) {
  console.log(`"${one}"`);
  for (const lang of Object.keys(PAGES)) {
    const f = finders[lang].find(one);
    console.log(`  ${lang.padEnd(9)} ${f.empty ? 'nothing yet' : f.hits.map(name).join(', ') || 'no row'}${f.weak ? '  (ask us first)' : f.close ? '  (close)' : ''}${f.alarm ? `  line: ${f.alarm}` : ''}${f.loss ? '  quiet row' : ''}`);
  }
}
if (process.argv.length > 2) process.exit(0);

let tried = 0, misses = 0;
const began = performance.now();
const typedAll = new Set();
for (const row of yaml('scripts/check-find-list.yaml')) {
  for (const typed of row.typed) {
    typedAll.add(typed);
    for (const lang of Object.keys(PAGES)) {
      tried++;
      const f = finders[lang].find(typed), got = f.hits.map(name), wrong = [];
      if (row.nothing) { if (!f.empty) wrong.push('something happens'); }
      else {
        if (f.empty) wrong.push('nothing happens');
        if (row.first && !row.first.split(' | ').includes(got[0])) wrong.push(`first is not ${row.first}`);
        for (const w of row.with ?? []) if (!got.includes(w)) wrong.push(`without ${w}`);
        for (const w of row.not ?? []) if (got.includes(w)) wrong.push(`with ${w}`);
        const ask = !f.alarm && !f.loss && (f.weak || !got.length);
        if (!!row.ask !== ask && !row.line) wrong.push(row.ask ? 'not "Ask us" first' : '"Ask us" first');
        if (!!row.close !== (f.close && !f.weak)) wrong.push(row.close ? 'not "Close to your question"' : '"Close to your question"');
        if (!!row.quiet !== f.loss) wrong.push(row.quiet ? 'without the quiet row' : 'the quiet row');
        if (row.quiet === 'alone' && got.length) wrong.push('rows beside the quiet row');
      }
      if ((row.line ?? null) !== f.alarm) wrong.push(`line: ${f.alarm ?? 'none'}`);
      if (wrong.length) { misses++; console.log(`  MISS ${lang.padEnd(8)} "${typed}": ${wrong.join('; ')}  [${got.join(', ')}]`); }
    }
  }
}
/* a warning never flashes up on the way to a harmless word: every beginning of every search without a line stays without one */
for (const row of yaml('scripts/check-find-list.yaml')) {
  if (row.line) continue;
  for (const typed of row.typed) for (let n = 1; n < typed.length; n++) {
    const f = finders.en.find(typed.slice(0, n));
    if (f.alarm) { misses++; console.log(`  MISS "${typed.slice(0, n)}" on the way to "${typed}" brings the line: ${f.alarm}`); }
  }
}
console.log(`${typedAll.size} things typed on 3 pages: ${tried - misses} of ${tried} right, ${misses} missed (${((performance.now() - began) / tried).toFixed(1)} ms each, with every beginning)`);
process.exit(misses ? 1 : 0);
