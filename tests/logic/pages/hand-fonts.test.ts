/* What the two doctors write by hand (his sheet, her cards and her note): each hand is cut down to the letters of its own lines,
   so a changed line may need a letter, or in Hindi a joined pair, that is not in the file. If a test here fails, run
   scripts/make-hand-fonts.py again. */
import { describe, expect, test } from 'vitest';
import joined from '../../../scripts/hand-fonts.json';
import { formatDayMonth, weekdayShort } from '../../../src/lib/clock.ts';
import { LANGS, type Lang } from '../../../src/lib/types.ts';
import { lettersOf } from '../letters.ts';
import { siteAt } from './site-words.ts';

const siteIn = (lang: Lang) => siteAt(lang === 'en' ? '/' : `/${lang}`);
const LINES: Record<'his' | 'hers', (lang: Lang) => Promise<string[]>> = {
  his: async (lang) => {
    const s = await siteIn(lang), lines = ['who', 'goal', 'bp', 'bpWhen', 'chol', 'cholWhen', 'walk'].map((k) => s.t(`doctor:physician.plan.${k}`));
    for (let m = 1; m <= 12; m += 1) lines.push(formatDayMonth(`2026-${String(m).padStart(2, '0')}-10`, lang));
    for (let d = 0; d < 7; d += 1) lines.push(weekdayShort(d, lang));
    return [...lines, '0123456789/,'];
  },
  hers: async (lang) => {
    const s = await siteIn(lang), t = (k: string) => s.t(`doctor:gynaecologist.${k}`);
    return [t('words.note'), ...['exam', 'company', 'private'].map((k) => t(`promises.${k}`)), ...[1, 2, 3, 4, 5, 6].flatMap((n) => [t(`ask.q${n}`), t(`ask.a${n}`)]),
      s.practice.doctors.find((d) => d.role === 'gynaecologist')!.name.full[lang]];
  },
};
const HINDI = /[\u0900-\u097f\u200c\u200d]/;
/** [the hand, the language, the file of its Latin letters and digits, the file of its Hindi letters] */
const HANDS = [
  ...LANGS.map((lang) => ['his', lang, 'plan-latin.woff2', 'plan-deva.woff2'] as const),
  ...LANGS.map((lang) => ['hers', lang, lang === 'hi' ? 'her-digits.woff2' : 'her-latin.woff2', 'her-deva.woff2'] as const),
];

describe('the hands', () => {
  test('a file holds its own letters and no others', () =>
    expect([lettersOf('plan-latin.woff2')('#'), lettersOf('plan-deva.woff2')('ॐ'), lettersOf('her-latin.woff2')('#'), lettersOf('her-deva.woff2')('ॐ')]).toEqual([false, false, false, false]));
  test.each(HANDS)('%s in %s holds every letter of its lines', async (who, lang, latin, deva) => {
    const inLatin = lettersOf(latin), inDeva = lettersOf(deva);
    expect([...new Set((await LINES[who](lang)).join(''))].filter((x) => !/\s|\u2060/.test(x) && !(HINDI.test(x) ? inDeva : inLatin)(x))).toEqual([]);
  });
  test.each([['his', 'plan-deva.woff2'], ['hers', 'her-deva.woff2']] as const)('%s: every Hindi word was checked letter by joined letter when its file was cut', async (who, file) => {
    const words = (await LINES[who]('hi')).join(' ').match(new RegExp(`${HINDI.source}+`, 'g'))!;
    expect(words.length).toBeGreaterThan(20);
    expect([...new Set(words)].filter((w) => !joined[file].includes(w))).toEqual([]);
  });
});
