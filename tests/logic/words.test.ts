/* The words: filling, the crimson key word, rupees, and what keeps the three languages in step. */
import { beforeAll, describe, expect, test } from 'vitest';
import { format, formatRupees, keepHyphens, plain, splitKey, stripKey, Words } from '../../src/lib/i18n.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { compareLanguage, flatten, isTextKey, splitWordsId, subLinesUnderHeadings, textKeys } from '../../src/lib/words-check.ts';
import { inLang, LANGS, read, siteAt } from './helpers.ts';

const bundles = {
  words: { en: { hello: 'Hello {name}', only: 'English only', list: ['a', 'b'], empty: 'Full' }, hi: { hello: 'नमस्ते {name}', empty: '  ' } },
  home: { en: { title: 'Two doctors, *one clinic*.' }, hi: { title: 'दो डॉक्टर, *एक क्लिनिक*।' } },
};

describe('a page’s words', () => {
  const hi = new Words({ lang: 'hi', bundles, vars: { name: 'सुनीता' }, allowFallback: false });
  const dev = new Words({ lang: 'hi', bundles, vars: { name: 'सुनीता' }, allowFallback: true });

  test('fills in the name; a value given for this one call wins', () => {
    expect(hi.t('hello')).toBe('नमस्ते सुनीता');
    expect(hi.t('hello', { name: 'रेखा' })).toBe('नमस्ते रेखा');
    expect(hi.t('hello')).toBe('नमस्ते सुनीता');
    hi.addVars({ name: 'सुनीता के.' });
    expect(hi.t('hello')).toBe('नमस्ते सुनीता के.');
    expect(hi.values.name).toBe('सुनीता के.');
  });
  test('a reader never meets a brace, a star or a silent switch to English: the build stops instead', () => {
    expect(() => new Words({ lang: 'en', bundles, allowFallback: false }).t('hello')).toThrow('"hello" uses {name}, which has no value');
    expect(() => hi.t('only')).toThrow('"only" has no hi text');
    expect(() => hi.t('empty')).toThrow('"empty" has no hi text');
    expect(() => hi.t('nothing')).toThrow('no English text for "nothing"');
    expect(() => hi.t('nowhere:title')).toThrow('no English text');
    expect(hi.t('home:title')).toBe('दो डॉक्टर, एक क्लिनिक।');
  });
  test('while the site is being built the English word stands in, and is noted', () => {
    expect(dev.t('only')).toBe('English only');
    expect([...dev.fallbacksUsed]).toEqual(['only']);
  });
  test('knows which words there are; a list is structure, not words', () => {
    expect([hi.has('only'), hi.has('list'), hi.has('nowhere:x')]).toEqual([true, false, false]);
    expect(hi.list(['एक', 'दो', 'तीन'])).toBe('एक, दो और तीन');
  });
  test('the key word is marked for its colour', () => {
    expect(hi.rich('home:title')).toEqual([{ text: 'दो डॉक्टर, ', key: false }, { text: 'एक क्लिनिक', key: true }, { text: '।', key: false }]);
    expect(splitKey('*All* of it, *twice*')).toEqual([{ text: 'All', key: true }, { text: ' of it, ', key: false }, { text: 'twice', key: true }]);
    expect(splitKey('')).toEqual([]);
    expect(stripKey('2 * 3')).toBe('2 * 3');
  });
});

describe('small signs', () => {
  test('no line breaks after a hyphen inside a word or before a middle dot; what leaves the page is without the invisible sign', () => {
    expect(keepHyphens('a follow-up · स्त्री-रोग')).toBe('a follow-\u2060up\u00a0· स्त्री-\u2060रोग');
    expect(keepHyphens('9-14, -5, a - b')).toBe('9-14, -5, a - b');
    expect(plain(keepHyphens('follow-up'))).toBe('follow-up');
  });
  test.each([[0, '₹0'], [50, '₹50'], [999, '₹999'], [1000, '₹1,000'], [10500, '₹10,500'], [100000, '₹1,00,000'], [1234567, '₹12,34,567'], [123456789, '₹12,34,56,789'], [699.6, '₹700']])('%d rupees are written %s', (n, s) => expect(formatRupees(n)).toBe(s));
  test('a brace nobody knows is named with its key', () => expect(() => format('{fee.physician}', {}, 'fees.x')).toThrow('"fees.x" uses {fee.physician}'));
});

describe('which keys are words', () => {
  test('nested files become paths; lists and numbers are left out', () => expect(flatten({ a: { b: 'x', c: ['y'], d: 3, e: null }, f: 'z' })).toEqual({ 'a.b': 'x', f: 'z' }));
  test.each([
    ['home', 'hero.title', true], ['finder', 'ui.careLink', true], ['finder', 'chips.pcos.label', true], ['finder', 'chips.pcos.care', false], ['finder', 'doors.women', false],
    ['questions', 'cost.q', true], ['questions', 'cost.parts.fees', true], ['questions', 'cost.when', false],
  ])('%s:%s', (ns, key, is) => expect(isTextKey(ns, key)).toBe(is));
  test('file names say the subject and the language', () => {
    expect(splitWordsId('pages/home/en')).toEqual({ namespace: 'home', lang: 'en' });
    expect(splitWordsId('articles/iron-and-tiredness/hi')).toEqual({ namespace: 'articles/iron-and-tiredness', lang: 'hi' });
    expect(splitWordsId('words/fr')).toBeNull();
  });
  test('missing, empty and left-over words are told apart', () =>
    expect(compareLanguage('home', 'hi', { a: 'A', b: 'B', c: 'C' }, { a: 'अ', b: ' ', d: 'द' })).toEqual({ namespace: 'home', lang: 'hi', missing: ['b', 'c'], extra: ['d'] }));
  test('a line under a heading is found by its name, beside a heading only', () => {
    expect(subLinesUnderHeadings('x', { 'a.title': 'T', 'a.lead': 'L', 'a.leadShort': 'L', 'b.intro': 'I', 'c.headlineTwo': 'H', 'c.statementTwo': 'S', 'c.leader': 'no', title: 'T', sub: 'S' })).toEqual(['a.lead', 'a.leadShort', 'c.statementTwo', 'sub']);
    expect(subLinesUnderHeadings('home', { 'visit.steps.title': 'T', 'visit.steps.lead': 'the owner’s exception', 'meta.title': 'T', 'meta.intro': 'I' })).toEqual([]);
  });
});

describe('the real files, language beside language', () => {
  const sites = {} as Record<(typeof LANGS)[number], SiteState>;
  beforeAll(async () => { for (const lang of LANGS) sites[lang] = await siteAt(inLang('/', lang)); });
  const braces = (text: string) => new Set([...text.matchAll(/\{([\w.-]+)\}/g)].map((m) => m[1]!));

  /** every text of every file: [namespace, key, English, the other language] */
  const pairs = (lang: 'hinglish' | 'hi') =>
    Object.entries(sites[lang].bundles).flatMap(([ns, files]) => {
      const en = flatten(files.en), other = flatten(files[lang]);
      return textKeys(ns, en).map((k) => ({ key: `${ns}:${k}`, en: en[k]!, other: other[k] ?? '' }));
    });

  test.each(['hinglish', 'hi'] as const)('%s: a brace that English has not would stop the page', (lang) => {
    const own = new Set(Object.keys(sites[lang].words.values));
    expect(pairs(lang).length).toBeGreaterThan(2000);
    expect(pairs(lang).filter((p) => [...braces(p.other)].some((b) => !own.has(b) && !braces(p.en).has(b))).map((p) => p.key)).toEqual([]);
  });
  test.each(['hinglish', 'hi'] as const)('%s: no value that English gives is lost', (lang) => {
    /* "Call us" at the start of a sentence is "tell us by phone" in the other two; the Hindi degree is written out */
    const same: Record<string, string> = { contactUs: 'channels' };
    const lost = pairs(lang).filter((p) => [...braces(p.en)].some((b) => !braces(p.other).has(b) && !braces(p.other).has(same[b] ?? '')));
    expect(lost.map((p) => p.key)).toEqual(lang === 'hi' ? ['doctor:gynaecologist.head.degree'] : []);
  });
  test.each(['hinglish', 'hi'] as const)('%s: a heading has its key word where English has one; digits are 0 to 9', (lang) => {
    const stars = (t: string) => (t.match(/\*[^*]+\*/g) ?? []).length;
    expect(pairs(lang).filter((p) => stars(p.en) !== stars(p.other) || /[०-९]/.test(p.other) || (p.other.match(/\*/g) ?? []).length % 2).map((p) => p.key)).toEqual([]);
  });
  test('Hinglish is written in Latin letters', () =>
    expect(pairs('hinglish').filter((p) => /[\u0900-\u0963]/.test(p.other) && !/[\u0900-\u0963]/.test(p.en)).map((p) => p.key)).toEqual([]));

  test('every word that needs nothing from its page can be said, in every language', () => {
    const wrong: string[] = [];
    for (const lang of LANGS) {
      const { words, bundles: files } = sites[lang];
      for (const [ns, f] of Object.entries(files)) for (const k of textKeys(ns, flatten(f.en))) {
        if ([...braces(words.raw(`${ns}:${k}`))].some((b) => !(b in words.values))) continue;
        const said = words.t(`${ns}:${k}`);
        if (/[{}*]|undefined|NaN/.test(said)) wrong.push(`${lang} ${ns}:${k}: ${read(said)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
  test('what people read says nothing of unfinished work', () => {
    const talk = /\b(lorem|ipsum|placeholder|coming soon|work in progress|dummy|todo|tbd|beta version)\b/i;
    expect(LANGS.flatMap((l) => Object.entries(sites[l].bundles).flatMap(([ns, f]) => Object.entries(flatten(f[l])).filter(([, v]) => talk.test(v)).map(([k]) => `${l} ${ns}:${k}`)))).toEqual([]);
  });
});
