/* The health library: which articles stand, how one is put together (and what stops it), its facts and the fasts to come. */
import { beforeAll, describe, expect, test } from 'vitest';
import { articleBySlug, articlePath, articlesFor, articlesOf, curveOf, headingsOf, linesOf, minutes, nextFast, partsOf, publishedAt, wordsOf, writtenOn, type Article } from '../../src/lib/articles.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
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
  test('a figure at the head of a section carries its title', () => expect(partsOf(one(['figure', 'p1'], { p1: short }), 'a')[0]).toEqual({ kind: 'figure', section: 'x', titled: true }));
});

describe('the facts of an article', () => {
  test('its small lists, and a list nobody wrote', () => {
    expect(linesOf(site, 'platelets-in-dengue', 'now').length).toBeGreaterThan(1);
    expect(() => linesOf(site, 'nothing', 'come')).toThrow('no words in `come`');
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
  test('the last day to come is still in time; the day after it is "come now"', () => {
    expect(on('2026-12-28T23:59:00')!.line).toContain('28 December');
    expect(on('2026-12-29T00:00:00')!.line).not.toContain('December');
  });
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
