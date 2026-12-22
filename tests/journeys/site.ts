/* What the journeys know about the website: its pages, its facts and its words, read from the same files as the site. */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { LANG_META } from '../../src/lib/i18n.ts';
import { allPages, path as pathOf } from '../../src/lib/routes.ts';
import { articlesSchema } from '../../src/lib/source/articles.ts';
import { toCare, toPractice } from '../../src/lib/source/convert.ts';
import { LANGS, type Lang } from '../../src/lib/types.ts';
import { splitKey } from '../../src/lib/i18n.ts';
import { flatten } from '../../src/lib/words-check.ts';

export { LANGS, LANG_META, type Lang };

const src = join(dirname(fileURLToPath(import.meta.url)), '../../src');
const data = (name: string): unknown => parse(readFileSync(join(src, 'data', `${name}.yaml`), 'utf8'));

export const practice = toPractice(data('practice'));
export const { articles } = articlesSchema.parse(data('articles'));
const ctx = { care: toCare(data('care')), practice, articles };

/** Every page's key: "home", "doctor:physician", "article:first-period-guide" … */
export const PAGES = allPages(ctx).map((p) => p.key);
export const at = (page: string, lang: Lang = 'en'): string => pathOf(ctx, page, lang);
export const LANGUAGE_OF = Object.fromEntries(LANGS.map((l) => [l, LANG_META[l].htmlLang])) as Record<Lang, string>;

/* ---------- words ---------- */
const files = new Map<string, Record<string, string>>();
for (const file of readdirSync(join(src, 'content'), { recursive: true, encoding: 'utf8' })) {
  if (!file.endsWith('.yaml')) continue;
  const folder = relative('.', dirname(file)).replace(/^(pages|words|finder|questions|problems)(\/|$)/, (_w, top: string, slash: string) => (top === 'pages' && slash ? '' : top));
  files.set(`${folder}:${basename(file, '.yaml')}`, flatten(parse(readFileSync(join(src, 'content', file), 'utf8'))) as Record<string, string>);
}
/** Every key a word can have. */
export const WORD_KEYS = new Set([...files.values()].flatMap((f) => Object.keys(f)));
/** One sentence of the site as its reader sees it: word('actions.book', 'hi'), word('booking:time.title'). */
export function word(key: string, lang: Lang = 'en', values: Record<string, string | number> = {}): string {
  const [folder, name] = key.includes(':') ? (key.split(':') as [string, string]) : ['words', key];
  const text = files.get(`${folder}:${lang}`)?.[name];
  if (text === undefined) throw new Error(`no words "${key}" in ${lang}`);
  return splitKey(text).map((s) => s.text).join('').replace(/\{([\w.-]+)\}/g, (_w, v: string) => {
    if (!(v in values)) throw new Error(`"${key}" needs {${v}}`);
    return String(values[v]);
  });
}
