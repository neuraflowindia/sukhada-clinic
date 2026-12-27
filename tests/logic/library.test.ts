/* The health library: which articles stand, how one is put together (and what stops it), its facts and the fasts to come. */
import { beforeAll, describe, expect, test } from 'vitest';
import { articleBySlug, articlePath, articlesFor, articlesOf, asksOf, curveOf, headingsOf, linesOf, minutes, nextFast, partsOf, publishedAt, sourcesOf, wordsOf, writtenOn, type Article } from '../../src/lib/articles.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { BLOOD_RANGE } from '../../src/components/library/figure-data-blood-scale.ts';
import { TRAYS, sayingsOf } from '../../src/components/library/figure-data-sayings.ts';
import { inLang, LANGS, off, read, siteAt, siteWith } from './helpers.ts';

let site: SiteState;
beforeAll(async () => { site = await siteAt('/'); });
const slugs = (s: SiteState) => articlesOf(s).map((a) => a.slug);

describe('which articles stand', () => {
  test('all, or one doctor’s, or a problem’s, in their order', () => {
    expect(slugs(site)).toEqual(site.articles.map((a) => a.slug));
    expect(articlesOf(site, 'gynaecologist').every((a) => a.author === 'gynaecologist')).toBe(true);
    expect(articlesFor(site, 'gynaecologist.periods').map((a) => a.slug)).toEqual(['iron-and-tiredness', 'first-period-guide']);
    expect(articlesFor(site, 'gynaecologist.menopause')).toEqual([]);
  });
  test('none while the library is off, none by a hidden doctor, none without words', async () => {
    const closed = await siteWith(off('library'));
    expect([slugs(closed), articleBySlug(closed, 'platelets-in-dengue'), articlesFor(closed, 'physician.fever')]).toEqual([[], undefined, []]);
    expect(articlesOf(await siteWith(off('show.physician'))).map((a) => a.author)).not.toContain('physician');
    expect(slugs({ ...site, articles: [...site.articles, { ...site.articles[0]!, slug: 'not-written' }] })).not.toContain('not-written');
  });
  test('an article’s address is in the page’s language', async () => {
    const hi = await siteAt('/hi');
    expect(articlePath(hi, articleBySlug(hi, 'platelets-in-dengue')!)).toBe('/hi/health-library/platelets-in-dengue');
  });
});

describe('an article is put together', () => {
  test.each(LANGS)('%s: every article shows each of its paragraphs once, its figure once, its sections in order', async (lang) => {
    const s = await siteAt(inLang('/', lang));
    for (const { slug } of articlesOf(s)) {
      const parts = partsOf(s, slug);
      const said = parts.flatMap((p) => (p.kind === 'figure' ? [] : [...p.before, ...p.beside, ...p.after].flatMap((x) => (x.kind === 'list' ? x.keys : [x.key])).concat(p.note ?? [])));
      const sections = (s.bundles[wordsOf(slug)]!.en as { sections: Record<string, Record<string, string>> }).sections;
      const titled = parts.flatMap((p) => (p.kind === 'figure' && p.titled ? [`${wordsOf(slug)}:sections.${p.section}.title`] : []));
      expect([...said, ...titled].sort(), slug).toEqual(Object.entries(sections).flatMap(([id, w]) => Object.keys(w).map((k) => `${wordsOf(slug)}:sections.${id}.${k}`)).sort());
      expect(parts.filter((p) => p.kind === 'figure'), slug).toHaveLength(1);
      // a note stands beside its paragraph, or right under the figure it speaks of
      parts.forEach((p, i) => { if (p.kind === 'run' && p.note) expect(p.beside.length > 0 || parts[i - 1]?.kind === 'figure', slug).toBe(true); });
      for (const p of parts) if (p.kind === 'run') expect(p.beside.some((x) => x.kind === 'title'), `${slug}: no title beside a note`).toBe(false);
      const heads = headingsOf(s, slug);
      expect(heads.map((h) => h.id), slug).toEqual(Object.keys(sections).sort((a, b) => heads.findIndex((h) => h.id === a) - heads.findIndex((h) => h.id === b)));
      expect(heads.map((h) => h.text).join(), slug).not.toMatch(/[*{}]/);
    }
  });

  const long = 'A long line of quiet words that goes on for a good while. '.repeat(8), short = 'A short line.';
  /** the library with one article whose English file is this */
  const withFile = (en: unknown): SiteState => {
    const words = (en as { sections?: Record<string, Record<string, string>> }).sections ?? {};
    return { ...site, bundles: { 'articles/a': { en } }, t: (key: string) => key.split('sections.')[1]?.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], words) as string } as SiteState;
  };
  const one = (blocks: unknown[], words: Record<string, string>) => withFile({ layout: [{ id: 'x', blocks }], sections: { x: { title: 'X', ...words } } });

  test.each([
    ['no layout', { sections: {} }, '`layout` or `sections` is missing'],
    ['a section without a title', { layout: [{ id: 'x', blocks: ['p1'] }], sections: { x: { p1: 'a' } } }, 'section "x" has no title'],
    ['a section that is not written', { layout: [{ id: 'y', blocks: ['p1'] }], sections: {} }, 'section "y" has no title'],
    ['a section twice', { layout: [{ id: 'x', blocks: ['figure', 'p1'] }, { id: 'x', blocks: ['p1'] }], sections: { x: { title: 'X', p1: 'a' } } }, 'section "x" stands twice'],
    ['an empty section', { layout: [{ id: 'x', blocks: [] }], sections: { x: { title: 'X' } } }, 'section "x" has no blocks'],
    ['a paragraph that is not written', { layout: [{ id: 'x', blocks: ['p1', 'p2'] }], sections: { x: { title: 'X', p1: 'a' } } }, '"p2" has no words or is used twice'],
    ['a paragraph twice', { layout: [{ id: 'x', blocks: ['p1', ['p1']] }], sections: { x: { title: 'X', p1: 'a' } } }, '"p1" has no words or is used twice'],
    ['a note without a paragraph', { layout: [{ id: 'x', blocks: [{ nte: 'p1' }] }], sections: { x: { title: 'X', p1: 'a' } } }, '"undefined" has no words'],
    ['a paragraph left out', { layout: [{ id: 'x', blocks: ['figure', 'p1'] }], sections: { x: { title: 'X', p1: 'a', p2: 'b' } } }, 'p2 stand in the words but not in `layout`'],
    ['a section left out', { layout: [{ id: 'x', blocks: ['figure'] }], sections: { x: { title: 'X' }, y: { title: 'Y' } } }, 'section y is not in `layout`'],
    ['no figure', { layout: [{ id: 'x', blocks: ['p1'] }], sections: { x: { title: 'X', p1: 'a' } } }, '`figure` stands 0 times'],
    ['two figures', { layout: [{ id: 'x', blocks: ['figure', 'p1', 'figure'] }], sections: { x: { title: 'X', p1: 'a' } } }, '`figure` stands 2 times'],
  ])('%s stops the build, with the article’s name', (_, en, message) => expect(() => partsOf(withFile(en), 'a')).toThrow(new RegExp(`Article "a": .*${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)));
  test('an article nobody wrote stops the build', () => expect(() => partsOf(site, 'nothing')).toThrow('Article "nothing"'));

  test('a note stands beside its own paragraph, and takes one more only where that is too short for it', () => {
    const keys = (p: ReturnType<typeof partsOf>[number]) => (p.kind === 'run' ? [p.before, p.beside, p.after].map((l) => l.map((x) => ('key' in x ? x.key : x.keys.join()).split('.').pop())) : p.kind);
    expect(keys(partsOf(one(['p1', 'p2', { note: 'n' }, 'figure'], { p1: long, p2: long, n: short }), 'a')[0]!)).toEqual([['title', 'p1'], ['p2'], []]);
    expect(keys(partsOf(one(['p1', 'p2', { note: 'n' }, 'figure'], { p1: long, p2: short, n: long }), 'a')[0]!)).toEqual([['title'], ['p1', 'p2'], []]);
    // what follows the note in its section runs beside it too
    expect(keys(partsOf(one(['p1', 'p2', { note: 'n' }, 'p3', 'figure'], { p1: long, p2: short, p3: long, n: short }), 'a')[0]!)).toEqual([['title', 'p1'], ['p2'], ['p3']]);
  });
  test('two notes make two stretches', () => {
    const parts = partsOf(one(['p1', { note: 'n1' }, 'p2', { note: 'n2' }, 'figure'], { p1: long, n1: short, p2: long, n2: short }), 'a');
    expect(parts.map((p) => (p.kind === 'run' ? p.note?.split('.').pop() : p.kind))).toEqual(['n1', 'n2', 'figure']);
  });
  test('a scale stands where the layout puts it, once, and does not make the reading longer', () => {
    const at = (blocks: unknown[]) => partsOf(one([...blocks, 'figure'], { p1: long, hb: { yours: 'Your number' } as unknown as string }), 'a')[0]!;
    expect(at(['p1', { scale: 'hb' }])).toMatchObject({ kind: 'run', before: [{ kind: 'title' }, { kind: 'text' }, { kind: 'scale', key: 'articles/a:sections.x.hb' }] });
    expect(() => at([{ scale: 'hb' }, 'p1', { scale: 'hb' }])).toThrow('"hb" has no words or is used twice');
    expect(() => at(['p1', { scale: 'none' }])).toThrow('"none" has no words or is used twice');
  });
  test('a figure at the head of a section carries its title', () => expect(partsOf(one(['figure', 'p1'], { p1: short }), 'a')[0]).toEqual({ kind: 'figure', section: 'x', titled: true }));
});

describe('the questions on the library\u2019s page', () => {
  /** the places an article has: its headings, its scale, and the sayings, each by its name */
  const places = (s: SiteState, a: Article): string[] => [
    ...headingsOf(s, a.slug).map((h) => h.id), ...(partsOf(s, a.slug).some((p) => p.kind === 'run' && [...p.before, ...p.beside, ...p.after].some((x) => x.kind === 'scale')) ? ['number'] : []),
    ...(a.figure === 'sayings' ? TRAYS.flatMap((t) => sayingsOf((s.bundles[wordsOf(a.slug)]!.en as { figure: Record<string, unknown> }).figure, t.verdict)).map((id) => `say-${id}`) : []),
  ];
  test.each(LANGS)('%s: four or five of them, each to a place its article has', async (lang) => {
    const s = await siteAt(inLang('/', lang)), asks = asksOf(s);
    expect(asks.length).toBeGreaterThanOrEqual(4);
    expect(asks.length).toBeLessThanOrEqual(5);
    expect(new Set(asks.map((x) => x.text)).size).toBe(asks.length);
    for (const { text, href } of asks) { expect(text).not.toMatch(/[*{}]/); expect(href).toMatch(new RegExp(`^${lang === 'en' ? '' : `/${lang}`}/health-library/[a-z-]+(\\?number=\\d+)?#[a-z-]+$`)); }
    for (const a of articlesOf(s)) for (const x of a.asks ?? []) expect(places(s, a), `${a.slug}: ${x.to}`).toContain(x.to);
  });
  test('a number lies on its scale, and in the row its words speak of', () => {
    const [ask] = articleBySlug(site, 'iron-and-tiredness')!.asks!;
    expect(ask!.number).toBeGreaterThanOrEqual(BLOOD_RANGE.min);
    expect(ask!.number).toBeLessThanOrEqual(BLOOD_RANGE.max);
    expect(site.t(`library:list.asks.${ask!.ask}`)).toContain(String(ask!.number));
  });
  test('what is switched off is not asked', async () => {
    const his = await siteWith(off('show.gynaecologist')), closed = await siteWith(off('library'));
    expect(asksOf(his).map((x) => x.href).join()).not.toMatch(/iron|pregnancy/);
    expect(asksOf(his)).toHaveLength(2);
    expect(asksOf(closed)).toEqual([]);
  });
});

describe('the facts of an article', () => {
  test('its small lists, and a list nobody wrote', () => {
    expect(linesOf(site, 'platelets-in-dengue', 'now').length).toBeGreaterThan(1);
    expect(() => linesOf(site, 'nothing', 'come')).toThrow('no words in `come`');
  });
  test.each(LANGS)('%s: every article names what it rests on, each with its year where it has one', async (lang) => {
    const s = await siteAt(inLang('/', lang));
    for (const { slug } of articlesOf(s)) {
      const list = sourcesOf(s, articleBySlug(s, slug)!);
      expect(list.length, slug).toBeGreaterThan(0);
      for (const { name, by, url } of list) {
        expect(name.length, `${slug}: a full name, two lines on a phone`).toBeGreaterThan(14);
        expect(name.length, name).toBeLessThanOrEqual(100);
        expect(by.trim(), name).not.toBe('');
        expect(`${name} ${by}`).not.toMatch(/https?:|[*{}]/);
        expect(new URL(url).protocol, name).toBe('https:');
      }
      expect(new Set(list.map((x) => x.url)).size, slug).toBe(list.length);
    }
  });
  test('a name without an address, or an address without a name, stops the build', () => {
    const a = articleBySlug(site, 'iron-and-tiredness')!;
    expect(() => sourcesOf(site, { ...a, sources: a.sources.slice(1) })).toThrow('Article "iron-and-tiredness": more names than addresses');
    expect(() => sourcesOf(site, { ...a, sources: [...a.sources, 'https://a.example/'] })).toThrow('sources.s5.name');
  });
  test('the dengue chart has one number a day in each line', () => {
    const lengths = Object.values(curveOf(site, 'platelets-in-dengue')).map((c) => c.length);
    expect(new Set(lengths).size).toBe(1);
    expect(() => curveOf(site, 'iron-and-tiredness')).toThrow('`curve` is missing');
  });
  test('the minutes it takes: more for more words, never fewer than three', () => {
    for (const { slug } of articlesOf(site)) expect(minutes(site, slug)).toBeGreaterThanOrEqual(3);
    const wordy = { ...site, t: (k: string) => `${site.t(k)} ${'word '.repeat(60)}` } as SiteState;
    expect(minutes(wordy, 'platelets-in-dengue')).toBeGreaterThan(minutes(site, 'platelets-in-dengue') + 3);
    expect(minutes({ ...site, t: () => 'word' } as unknown as SiteState, 'platelets-in-dengue')).toBe(3);
  });
  test('the day it was written, in each language, with digits from 0 to 9', async () => {
    const a = { ...site.articles[0]!, written: '2026-12-22' };
    expect(writtenOn(site, a)).toBe('22 December 2026');
    expect(writtenOn(await siteAt('/hinglish'), a)).toBe('22 December 2026');
    expect(writtenOn(await siteAt('/hi'), a)).toBe('22 दिसंबर 2026');
    expect(publishedAt(a)).toBe('2026-12-22T09:00:00+05:30');
  });
});

describe('the next fast', () => {
  const figure = 'articles/fasting-with-diabetes:figure';
  const on = (now: string, lang = 'en', fasts?: Article['fasts']) => {
    const s = { ...sites[lang]!, now: new Date(`${now}+05:30`) };
    const f = nextFast(s, { ...s.articles[0]!, ...(fasts && { fasts }) }, figure);
    return f && { ...f, line: read(f.line) };
  };
  const sites: Record<string, SiteState> = {};
  beforeAll(async () => { for (const l of LANGS) sites[l] = await siteAt(inLang('/', l)); });

  test('is named with its first day, and by when to come: six weeks before', () => {
    const f = on('2026-12-22T10:00:00')!;
    expect(f.fast).toBe('ramzan');
    expect(f.line).toContain('8 February 2027');
    expect(f.line).toContain('28 December');
  });
  test('the last day to come is still in time; from the day after it, no missed date stands, but why it is this week', () => {
    expect(on('2026-12-28T23:59:00')!.line).toContain('28 December');
    for (const day of ['2026-12-29T00:00:00', '2027-02-07T23:59:00']) expect(on(day)!.line).toBe('Next: Ramzan, around 8 February 2027. Less than six weeks left: come this week.');
    expect(on('2026-12-29T00:00:00', 'hinglish')!.line).toMatch(/6 hafte se kam bache hain: isi hafte aa jaayein\.$/);
    expect(on('2026-12-29T00:00:00', 'hi')!.line).toMatch(/6 हफ़्ते से कम बचे हैं: इसी हफ़्ते आ जाएँ।$/);
  });
  test('while the fast is on, nobody is told how many weeks are left', () => expect(on('2027-02-08T00:00:00')!.line).toBe('Ramzan is on now. Come this week.'));
  test('while it is on, no first day is promised; after its last day the next one stands, on India’s midnight', () => {
    expect(on('2027-02-08T00:00:00')!.line).not.toMatch(/2027/);
    expect(on('2027-03-09T23:59:00')!.fast).toBe('ramzan');
    expect(on('2027-03-10T00:00:00')).toMatchObject({ fast: 'navratri', line: expect.stringContaining('7 April 2027') });
  });
  test('once the dates are used up nothing is said', () => {
    expect(on('2030-01-01T00:00:00')).toBeUndefined();
    expect(on('2026-12-22T10:00:00', 'en', [])).toBeUndefined();
    expect(nextFast(site, site.articles[1]!, figure)).toBeUndefined();
  });
  test('Hindi says it in Hindi', () => expect(on('2026-12-22T10:00:00', 'hi')!.line).toMatch(/8 फ़रवरी 2027|8 फरवरी 2027/));
});
