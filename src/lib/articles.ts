/* articles.ts — the health library (T8; chunk 13 plan §11): which articles stand on which desk, which one leads, how
   one article is put together, and the few facts around it. The data is src/data/articles.yaml (`site.articles`), the words are
   src/content/articles/<slug>/<lang>.yaml, read as site.t('articles/<slug>:title').

   `layout` in an article's English file is its structure: the sections in order, each with its blocks:
     p1              a paragraph
     [l1, l2, l3]    a bullet list
     { note: p1 }    a sentence the doctor says on a slip of their pad, beside the paragraph before it
     { scale: hb }   a scale the reader sets to their own number; `hb` is the group of its words (components/library/Pieces)
     figure          where the article's one figure stands (exactly once)
   partsOf() turns it into what the page draws and stops the build, naming the article, when an id has no words, a
   paragraph is used twice or not at all, or the figure is missing. */
import { india } from './clock.ts';
import type { Article } from './source/articles.ts';
import type { SiteState } from './site-state.ts';
import type { Role } from './types.ts';

export type { Article };

/** The word prefix of an article: "articles/fasting-with-diabetes". */
export const wordsOf = (slug: string) => `articles/${slug}`;

/** The articles a visitor may read, in the order of the data: none while `library` is off, none by a hidden doctor or
    without words. `role`: one doctor's. */
export function articlesOf(site: SiteState, role?: Role): Article[] {
  if (!site.switches.library) return [];
  return site.articles.filter((a) => site.switches[`show.${a.author}`] && (!role || a.author === role) && site.has(`${wordsOf(a.slug)}:title`));
}

export const articleBySlug = (site: SiteState, slug: string): Article | undefined => articlesOf(site).find((a) => a.slug === slug);

/** The articles that belong to a problem: "physician.sugar", "gynaecologist.periods" (keys as in lib/problems.ts). */
export const articlesFor = (site: SiteState, problem: string): Article[] => articlesOf(site).filter((a) => a.problems.includes(problem));

/** The article's address in the page's language. */
export const articlePath = (site: SiteState, a: Article): string => site.routes.path(`article:${a.slug}`, site.lang);

/** The questions on the library's page, in the order of the articles: their words and the way to the answer. Only of articles that
    stand, so nothing switched off is ever named. */
export const asksOf = (site: SiteState): Array<{ text: string; href: string }> =>
  articlesOf(site).flatMap((a) => (a.asks ?? []).map((x) => ({ text: site.t(`library:list.asks.${x.ask}`), href: `${articlePath(site, a)}${x.number === undefined ? '' : `?number=${x.number}`}#${x.to}` })));

/* ---------- an article's parts ---------- */
export type Piece =
  /** a section's title; `id` is its anchor on the page */
  | { kind: 'title'; id: string; key: string }
  | { kind: 'text'; key: string }
  | { kind: 'list'; keys: string[] }
  /** a scale the reader sets; `key` is its group of words */
  | { kind: 'scale'; key: string };
/** A stretch of the sheet. The doctor's note, if any, stands once, beside `beside`: its own paragraph, which is the last of
    them, and as many before it in the same section as the slip is tall. On phones it follows them. */
export interface Run {
  kind: 'run';
  before: Piece[];
  note: string | null;
  beside: Piece[];
  after: Piece[];
}
/** The figure lies across the sheet. `titled`: it opens its section, so the section's title is the board's own. */
export interface FigurePlace {
  kind: 'figure';
  section: string;
  titled: boolean;
}
export type Part = Run | FigurePlace;

type Token = Piece | { kind: 'note'; key: string } | FigurePlace;

/** Reads and checks `layout`. */
export function partsOf(site: SiteState, slug: string): Part[] {
  const w = wordsOf(slug);
  const fail = (what: string): never => { throw new Error(`Article "${slug}": ${what} (src/content/articles/${slug}/en.yaml)`); };
  const file = site.bundles[w]?.en as { layout?: unknown; sections?: Record<string, Record<string, unknown>> } | undefined;
  if (!file || !Array.isArray(file.layout) || !file.sections) return fail('`layout` or `sections` is missing');
  const layout = file.layout as Array<{ id: string; blocks: unknown[] }>;
  const tokens: Token[] = [];
  const seenSections = new Set<string>();
  let figures = 0;

  for (const { id, blocks } of layout) {
    const words = file.sections[id];
    if (!words || typeof words.title !== 'string') fail(`section "${id}" has no title`);
    if (seenSections.has(id)) fail(`section "${id}" stands twice`);
    seenSections.add(id);
    if (!Array.isArray(blocks) || blocks.length === 0) fail(`section "${id}" has no blocks`);
    const left = new Set(Object.keys(words!).filter((k) => k !== 'title'));
    const take = (key: unknown): string => {
      if (typeof key !== 'string' || !left.delete(key)) fail(`section "${id}": "${String(key)}" has no words or is used twice`);
      return `${w}:sections.${id}.${key as string}`;
    };
    const titled = blocks[0] === 'figure';
    if (!titled) tokens.push({ kind: 'title', id, key: `${w}:sections.${id}.title` });
    for (const b of blocks) {
      if (b === 'figure') { figures += 1; tokens.push({ kind: 'figure', section: id, titled }); }
      else if (Array.isArray(b)) tokens.push({ kind: 'list', keys: b.map(take) });
      else if (b && typeof b === 'object' && 'scale' in b) tokens.push({ kind: 'scale', key: take(b.scale) });
      else if (b && typeof b === 'object') tokens.push({ kind: 'note', key: take((b as { note?: unknown }).note) });
      else tokens.push({ kind: 'text', key: take(b) });
    }
    if (left.size) fail(`section "${id}": ${[...left].join(', ')} stand in the words but not in \`layout\``);
  }
  const unused = Object.keys(file.sections).filter((id) => !seenSections.has(id));
  if (unused.length) fail(`section ${unused.join(', ')} is not in \`layout\``);
  if (figures !== 1) fail(`\`figure\` stands ${figures} times, it must stand once`);

  /* About how tall a slip and the lines beside it are on a laptop, in pixels: the slip hangs over the sheet's right edge and
     the text runs round it, so it may begin a paragraph before its own rather than hang into the next section. */
  const lines = (keys: string[], per: number) => keys.reduce((n, k) => n + Math.ceil(site.t(k).length / per), 0);
  const height = (list: Piece[]) => list.reduce((h, x) => h + (x.kind === 'title' ? 90 : x.kind === 'scale' ? 400 : x.kind === 'text' ? 19 + 33 * lines([x.key], 40) : 10 + 9 * x.keys.length + 33 * lines(x.keys, 37)), 0);
  const slip = (key: string) => 112 + 27 * lines([key], 29);

  const empty = (): Run => ({ kind: 'run', before: [], note: null, beside: [], after: [] });
  const parts: Part[] = [];
  let run = empty();
  const close = () => { if (run.before.length || run.note) parts.push(run); run = empty(); };
  tokens.forEach((t, i) => {
    if (t.kind === 'figure') { close(); parts.push(t); }
    else if (t.kind === 'note') {
      const from = run.note ? run.after : run.before;
      const next = tokens.slice(i + 1);
      const ends = next.findIndex((x) => x.kind === 'title' || x.kind === 'figure' || x.kind === 'note');
      const rest = height((ends < 0 ? next : next.slice(0, ends)) as Piece[]);
      const beside: Piece[] = [];
      while (from.length && from[from.length - 1]!.kind !== 'title' && (!beside.length || height(beside) + rest < slip(t.key))) beside.unshift(from.pop()!);
      if (run.note) close();
      run.note = t.key;
      run.beside = beside;
    } else (run.note ? run.after : run.before).push(t);
  });
  close();
  return parts;
}

/** The article's headings in order, for the column beside the sheet: the anchor and the plain text of each. */
export const headingsOf = (site: SiteState, slug: string): Array<{ id: string; text: string }> =>
  (site.bundles[wordsOf(slug)]!.en as { layout: Array<{ id: string }> }).layout
    .map(({ id }) => ({ id, text: site.rich(`${wordsOf(slug)}:sections.${id}.title`).map((x) => x.text).join('') }));

/** The keys `c1`, `c2` … or `n1`, `n2` … of a small numbered group, in order: linesOf(site, slug, 'come'). */
export function linesOf(site: SiteState, slug: string, group: 'short' | 'come' | 'now'): string[] {
  const letter = { short: 's', come: 'c', now: 'n' }[group];
  const out: string[] = [];
  for (let i = 1; site.has(`${wordsOf(slug)}:${group}.${letter}${i}`); i += 1) out.push(`${wordsOf(slug)}:${group}.${letter}${i}`);
  if (!out.length) throw new Error(`Article "${slug}": no words in \`${group}\``);
  return out;
}

/** The guidelines an article rests on: each one's full name and who published it (`sources.s1` … in the words) with its address
    (`sources` in data/articles.yaml), in the same order. */
export function sourcesOf(site: SiteState, a: Article): Array<{ name: string; by: string; url: string }> {
  const w = `${wordsOf(a.slug)}:sources`;
  if (site.has(`${w}.s${a.sources.length + 1}.name`)) throw new Error(`Article "${a.slug}": more names than addresses in \`sources\``);
  return a.sources.map((url, i) => ({ url, name: site.t(`${w}.s${i + 1}.name`), by: site.t(`${w}.s${i + 1}.by`) }));
}

/** The dengue chart's three lines, one value a day (structure, so it stands in the English file only). */
export function curveOf(site: SiteState, slug: string): Record<string, number[]> {
  const curve = (site.bundles[wordsOf(slug)]?.en as { curve?: Record<string, number[]> } | undefined)?.curve;
  if (!curve) throw new Error(`Article "${slug}": \`curve\` is missing`);
  return curve;
}

/* ---------- the facts beside the title ---------- */
const WORDS_A_MINUTE = 180;
/** Minutes to read it, counted from its own text in the page's language; three at least. */
export function minutes(site: SiteState, slug: string): number {
  const keys = [
    ...linesOf(site, slug, 'short'), ...linesOf(site, slug, 'come'), ...linesOf(site, slug, 'now'),
    ...partsOf(site, slug).flatMap((p) => (p.kind === 'run' ? [...p.before, ...p.beside, ...p.after].flatMap((x) => (x.kind === 'list' ? x.keys : x.kind === 'scale' ? [] : [x.key])).concat(p.note ?? []) : [])),
  ];
  const words = keys.reduce((n, key) => n + site.t(key).split(/\s+/).filter(Boolean).length, 0);
  return Math.max(3, Math.round(words / WORDS_A_MINUTE));
}

const DATE_LOCALE = { en: 'en-IN', hinglish: 'en-IN', hi: 'hi-IN-u-nu-latn' } as const;
/** "22 December 2026", "22 दिसंबर 2026" */
export const writtenOn = (site: SiteState, a: Article): string =>
  new Intl.DateTimeFormat(DATE_LOCALE[site.lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${a.written}T00:00:00Z`));

/** The fast that is on or comes next, on the drawn day in India, and what to say about it: its name, its first day and by when
    to come: six weeks before; once that day has passed, and while the fast is on, this week. Undefined once the dates in articles.yaml are used up. `w`: the figure's words. */
export function nextFast(site: SiteState, a: Article, w: string): { fast: 'navratri' | 'ramzan'; line: string } | undefined {
  const today = india(site.now).dateKey;
  const next = a.fasts?.find((x) => x.to >= today);
  if (!next) return undefined;
  const noon = (day: string) => new Date(`${day}T12:00:00Z`);
  const say = (d: Date, year: boolean) => new Intl.DateTimeFormat(DATE_LOCALE[site.lang], { day: 'numeric', month: 'long', ...(year && { year: 'numeric' as const }), timeZone: 'UTC' }).format(d);
  const by = noon(next.from);
  by.setUTCDate(by.getUTCDate() - 42);
  const fast = site.t(`${w}.${next.fast}.name`);
  const what = next.from <= today ? site.t(`${w}.next.on`, { fast }) : site.t(`${w}.next.${next.about ? 'about' : 'from'}`, { fast, date: say(noon(next.from), true) });
  const come = by.toISOString().slice(0, 10) >= today ? site.t(`${w}.next.comeBy`, { date: say(by, false) }) : site.t(`${w}.next.${next.from <= today ? 'comeNow' : 'late'}`);
  return { fast: next.fast, line: `${what} ${come}` };
}

/* ---------- the article that stands first in the library ---------- */
export interface Lead {
  article: Article;
  /** the reason, in one line: "For Ramzan, from around 8 February"; null when the calendar has none */
  why: string | null;
  /** what the desk calendar beside it shows: a date to come, or the month it is */
  page: { month: string; day: string | null };
}
/** Days before a fast from which its article leads: Ramzan is a month of whole days without food or water, and the visit for it
    belongs six weeks before; Navratri needs less. */
const AHEAD = { ramzan: 49, navratri: 21 } as const;
const L = 'library:list.lead';

/** The article for this time of the year, by India's date: a fast that is near or on, then the season, then simply the first
    one. Only articles that stand can lead, so nothing switched off is ever named. Undefined with no article at all. */
export function leadArticle(site: SiteState): Lead | undefined {
  const all = articlesOf(site), today = india(site.now).dateKey, day = today.slice(5);
  const noon = (key: string) => new Date(`${key}T12:00:00Z`);
  const part = (key: string, f: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(DATE_LOCALE[site.lang], { ...f, timeZone: 'UTC' }).format(noon(key));
  const show = (key: string, dated: boolean): Lead['page'] => ({ month: part(key, { month: 'long' }), day: dated ? part(key, { day: 'numeric' }) : null });
  const said = (key: string) => part(key, { day: 'numeric', month: 'long' });

  for (const article of all) {
    const near = article.fasts?.find((f) => f.to >= today);
    if (!near) continue;
    const from = noon(near.from);
    from.setUTCDate(from.getUTCDate() - AHEAD[near.fast]);
    if (from.toISOString().slice(0, 10) > today) continue;
    const fast = site.t(`${L}.${near.fast}`), on = near.from <= today;
    return { article, why: on ? site.t(`${L}.on`, { fast }) : site.t(`${L}.${near.about ? 'about' : 'from'}`, { fast, date: said(near.from) }), page: on ? show(today, false) : show(near.from, true) };
  }
  for (const article of all) {
    const now = article.leads?.find((x) => x.from <= day && day <= x.to);
    if (!now) continue;
    const key = now.day && `${today.slice(0, 5)}${now.day}`;
    return { article, why: site.t(`${L}.${now.why}`, key ? { date: said(key) } : {}), page: show(key ?? today, Boolean(key)) };
  }
  return all[0] && { article: all[0], why: null, page: show(today, false) };
}

/** The moment it was published, for search engines: nine in the morning of that day, in India. */
export const publishedAt = (a: Article): string => `${a.written}T09:00:00+05:30`;
