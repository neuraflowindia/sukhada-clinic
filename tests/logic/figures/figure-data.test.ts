/* The figures of the library: what they draw must be what their article says, in all three languages. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { articleWords, boardTitle } from '../../../src/components/library/figure';
import { CHARTS, PHASES, USUAL, dayX, draw, share } from '../../../src/components/library/figure-data-dengue-days';
import { BLOOD_RANGE, BLOOD_ROWS, BLOOD_ROWS_PREGNANT } from '../../../src/components/library/figure-data-blood-scale';
import { FAST_DAYS, SUGAR_RANGE, SUGAR_ROWS } from '../../../src/components/library/figure-data-fasting-day';
import { ANSWERS, BLOCKS, DAY, GIVES, HELPS, TAGS, answerOf } from '../../../src/components/library/figure-data-iron-plate';
import { FRONT, THINGS } from '../../../src/components/library/figure-data-period-kit';
import { FROM, TRAYS, sayingsOf } from '../../../src/components/library/figure-data-sayings';
import { GROUPS, VACCINES, codeOf } from '../../../src/components/library/figure-data-vaccine-card';
import { pictureSet } from '../../../src/components/art/plates';
import type { SiteState } from '../../../src/lib/site-state';

type Tree = { [key: string]: Tree } & string;
const LANGS = ['en', 'hinglish', 'hi'] as const;
const file = (path: string): Tree => parse(readFileSync(new URL(`../../../src/content/${path}.yaml`, import.meta.url), 'utf8')) as Tree;
const words = (slug: string, lang: string): Tree => file(`articles/${slug}/${lang}`);
/** Every one of these places holds words, in every language. */
const spoken = (slug: string, keys: string[]): void => {
  for (const lang of LANGS) for (const key of keys) {
    const text = key.split('.').reduce<Tree | undefined>((at, k) => at?.[k], words(slug, lang).figure);
    expect(typeof text === 'string' && text.trim().length > 0, `${slug} · ${lang} · ${key}`).toBe(true);
  }
};

describe('ten days of dengue', () => {
  const curve = words('platelets-in-dengue', 'en').curve as unknown as Record<string, number[]>;
  /** The drawn line as points: 40 on each piece of the curve. */
  const walk = (d: string): [number, number][] => {
    const [head, ...parts] = d.split('C').map((s) => s.replace('M', '').trim().split(/\s+/).map(Number));
    let from = head as number[];
    return parts.flatMap((p) => {
      const [x1, y1, x2, y2, x, y] = p as [number, number, number, number, number, number], [x0, y0] = from as [number, number];
      from = [x, y];
      return Array.from({ length: 41 }, (_, i): [number, number] => {
        const t = i / 40, q = 1 - t, b = [q ** 3, 3 * q * q * t, 3 * q * t * t, t ** 3] as const;
        return [b[0] * x0 + b[1] * x1 + b[2] * x2 + b[3] * x, b[0] * y0 + b[1] * y1 + b[2] * y2 + b[3] * y];
      });
    });
  };
  test.each(CHARTS)('$key: the line meets every reading and never rises or falls past one', (c) => {
    const values = curve[c.key]!;
    expect(values).toHaveLength(10);
    for (const v of values) { expect(share(v, c)).toBeGreaterThanOrEqual(0); expect(share(v, c)).toBeLessThanOrEqual(1); }
    const { line, fill } = draw(values, c, 100), points = walk(line);
    values.forEach((v, i) => expect(points.some(([x, y]) => Math.abs(x - dayX(i + 1)) < 0.1 && Math.abs(y - share(v, c) * 100) < 0.1)).toBe(true));
    for (const [x, y] of points) {
      const i = Math.min(8, Math.max(0, Math.floor((x - 50) / 100))), ends = [share(values[i]!, c) * 100, share(values[i + 1]!, c) * 100];
      expect(y).toBeGreaterThanOrEqual(Math.min(...ends) - 0.2);
      expect(y).toBeLessThanOrEqual(Math.max(...ends) + 0.2);
    }
    expect(fill).toBe(`${line}L950.0 100L50.0 100Z`);
  });
  test('a level stretch is drawn level', () => {
    expect(walk(draw([5, 5, 9, 9, 1, 1, 1, 1, 1, 1], { from: 0, to: 10 }, 100).line).filter(([x]) => x <= 150).every(([, y]) => Math.abs(y - 50) < 1e-9)).toBe(true);
  });
  test('the platelets are lowest inside the days to watch, when the fever has gone', () => {
    const low = curve.platelets!.indexOf(Math.min(...curve.platelets!)) + 1;
    expect(PHASES[1].days).toContain(low);
    expect(curve.platelets![low - 1]!).toBeLessThan(USUAL);
    expect(curve.fever![low - 1]!).toBeLessThan(100);
  });
  test('all ten days have their line, once', () => {
    expect(PHASES.flatMap((p) => [...p.days])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    spoken('platelets-in-dengue', [...CHARTS.map((c) => c.key), ...PHASES.flatMap((p) => [`phases.${p.key}.name`, `phases.${p.key}.days`]), ...Array.from({ length: 10 }, (_, i) => [`days.d${i + 1}.name`, `days.d${i + 1}.watch`]).flat()]);
  });
});

describe('a fasting day', () => {
  test('every moment has its time, its food and its test, and nothing is left over', () => {
    spoken('fasting-with-diabetes', FAST_DAYS.flatMap((d) => [`${d.id}.name`, ...d.moments.flatMap((m) => ['time', 'eat', 'test'].map((k) => `${d.id}.${m.key}.${k}`))]));
    spoken('fasting-with-diabetes', ['title', 'yours', ...SUGAR_ROWS.flatMap((r) => [`${r.id}.when`, `${r.id}.do`]), 'sugar.title', 'sugar.s1', 'sugar.s2', 'sugar.s3', 'sugar.s3NoPhone', 'sugar.never', 'unwell.title', 'unwell.s1', 'unwell.s2'].map((k) => `limits.${k}`));
    const figure = words('fasting-with-diabetes', 'en').figure!;
    for (const d of FAST_DAYS) expect(Object.keys(figure[d.id]!).filter((k) => k !== 'name')).toEqual(d.moments.map((m) => m.key));
  });
  test('the plate and the tile show what the words say', () => {
    const figure = words('fasting-with-diabetes', 'en').figure!;
    for (const d of FAST_DAYS) for (const m of d.moments) {
      const said = figure[d.id]![m.key]!;
      expect(m.plate === 'empty', `${d.id} ${m.key}`).toBe(/^No food or water/.test(said.eat!));
      expect(m.test === 'ifUnwell', `${d.id} ${m.key}`).toBe(/unwell/.test(said.test!));
    }
  });
});

describe('how often to test', () => {
  const few = (id: string) => FAST_DAYS.find((d) => d.id === id)!.moments.filter((m) => m.few);
  test('on diet or metformin alone: twice a day, once of them after the evening meal; otherwise at every time that is due', () => {
    for (const d of FAST_DAYS) {
      expect(few(d.id), d.id).toHaveLength(2);
      expect(few(d.id).every((m) => m.test === 'due'), 'one of the times that are due').toBe(true);
      expect(few(d.id).at(-1)!.tone).toBe('evening');
      expect(d.moments.filter((m) => m.test === 'due').length).toBeGreaterThan(2);
    }
    expect(FAST_DAYS.map((d) => d.moments.filter((m) => m.test === 'due').length)).toEqual([4, 6]);
  });
  test.each(LANGS)('%s: the two answers name the medicines and the age, and the count has its place', (lang) => {
    const f = words('fasting-with-diabetes', lang).figure!;
    spoken('fasting-with-diabetes', ['which.label', 'which.many', 'which.few', 'testDay']);
    expect(f.testDay).toMatch(/, .*\{n\}/);
    for (const k of ['many', 'few']) expect(f.which![k], k).toContain('65');
  });
  test('where the clinic takes calls the number stands in the line, where it does not the line has none', () => {
    for (const lang of LANGS) {
      const sugar = words('fasting-with-diabetes', lang).figure!.limits!.sugar!;
      expect(sugar.s3).toContain('{phone}');
      for (const k of ['s3', 's3NoPhone']) expect(sugar[k]).toMatch(/\{emergency\}.*\{ambulance\}|112.*108/);
      expect(sugar.s3NoPhone).not.toContain('{phone}');
    }
  });
});

describe('the scales the reader sets', () => {
  /** What a row's words must name: its first and its last number; at the two ends the one border it has. */
  const borders = (rows: readonly { from: number }[], step: number, over: boolean): number[][] => rows.map((r, i) =>
    i === 0 ? [over ? r.from - step : r.from] : i === rows.length - 1 ? [rows[i - 1]!.from] : [r.from, Math.round((rows[i - 1]!.from - step) * 10) / 10]);
  const said = (group: Tree, rows: readonly { id: string }[]): number[][] => rows.map((r) => group[r.id]!.when!.match(/\d+(\.\d+)?/g)!.map(Number));
  test.each(LANGS)('%s: every row names the very numbers at which it begins and ends', (lang) => {
    const sugar = words('fasting-with-diabetes', lang).figure!.limits!, hb = words('iron-and-tiredness', lang).sections!.test!.hb!;
    expect(said(sugar, SUGAR_ROWS)).toEqual(borders(SUGAR_ROWS, SUGAR_RANGE.step, true));
    for (const rows of [BLOOD_ROWS, BLOOD_ROWS_PREGNANT]) {
      expect(said(hb, rows)).toEqual(borders(rows, BLOOD_RANGE.step, false));
      for (const r of rows) expect(hb[r.id]!.do!.trim().length).toBeGreaterThan(0);
    }
    expect(hb.yours && hb.pregnant).toBeTruthy();
  });
  test.each(LANGS)('%s: under the tube every row has its answer, with the number in it once; the lowest says today, and the hospital', (lang) => {
    const hb = words('iron-and-tiredness', lang).sections!.test!.hb!;
    for (const r of [...BLOOD_ROWS, ...BLOOD_ROWS_PREGNANT]) expect(hb[r.id]!.answer!.split('{n}'), r.id).toHaveLength(2);
    expect(hb.veryLow!.answer).toMatch(/today.*hospital|Aaj.*hospital|आज.*अस्पताल/);
  });
  test('they stand highest first and begin inside the scale', () => {
    for (const [rows, range] of [[SUGAR_ROWS, SUGAR_RANGE], [BLOOD_ROWS, BLOOD_RANGE], [BLOOD_ROWS_PREGNANT, BLOOD_RANGE]] as const) {
      const from = rows.map((r) => r.from as number);
      expect(from).toEqual([...from].sort((a, b) => b - a));
      expect([from.at(-1), from[0]! < range.max, range.start >= range.min && range.start <= range.max]).toEqual([range.min, true, true]);
    }
  });
});

describe('iron on the plate', () => {
  test('there are as many beads as milligrams in the words', () => {
    const gives = words('iron-and-tiredness', 'en').figure!.gives!;
    for (const { id, mg } of GIVES) expect(gives[id]!.iron).toContain(mg === 0.5 ? 'half a mg' : `${mg} mg`);
    expect(Object.keys(gives).filter((k) => !['title', 'need'].includes(k)).sort()).toEqual(GIVES.map((g) => g.id).sort());
    expect(GIVES.map((g) => g.mg)).toEqual([...GIVES.map((g) => g.mg)].sort((a, b) => b - a));
  });
  test('the day\u2019s need, and what the pictured plate gives of it, are the numbers in the words', () => {
    for (const lang of LANGS) expect(words('iron-and-tiredness', lang).figure!.gives!.need!.match(/\d+/g)!.map(Number), lang).toEqual([DAY.need, DAY.plate]);
    // the plate: ragi roti 3, saag 3, rajma 2, til 1.5
    const on = { saag: 'palak', rajma: 'dal', ragi: 'roti', til: 'til' } as Record<string, string>;
    const sum = TAGS.map((t) => GIVES.find((g) => g.id === (on[t.id] ?? t.id))!.mg).reduce((a, b) => a + b, 0);
    expect(Math.abs(sum - DAY.plate)).toBeLessThan(1);
  });
  test('every food, help and block has its words', () => {
    spoken('iron-and-tiredness', [...GIVES.flatMap(({ id }) => ['name', 'amount', 'iron'].map((k) => `gives.${id}.${k}`)), ...HELPS.flatMap((id) => [`helps.${id}.name`, `helps.${id}.how`]), ...BLOCKS.flatMap((id) => [`blocks.${id}.name`, `blocks.${id}.how`])]);
    for (const lang of LANGS) { const own = file(`pages/figures/${lang}`).iron!; for (const k of ANSWERS) expect(own[k]).toBeTruthy(); for (const t of TAGS) expect(own.onPlate![t.id]!.length).toBeLessThanOrEqual(12); }
  });
  test('each good choice brings one step more', () => {
    expect([answerOf(false, false), answerOf(true, false), answerOf(false, true), answerOf(true, true)]).toEqual(['low', 'more', 'more', 'most']);
  });
});

describe('the first-period kit', () => {
  test('all seven things have their picture and their words, and mother’s number is last', () => {
    spoken('first-period-guide', THINGS.flatMap((t) => [`${t.id}.name`, `${t.id}.line`]));
    for (const t of THINGS) expect(pictureSet('articles', t.pic).w).toBeGreaterThan(0);
    expect(THINGS).toHaveLength(7);
    expect(THINGS.at(-1)!.id).toBe('number');
    for (const lang of LANGS) expect(file(`pages/figures/${lang}`).kit!.packed).toContain('{n}');
  });
  test('each lies inside the pouch, and its front edge closes', () => {
    for (const { in: p } of THINGS) { expect(p.x - p.w / 2).toBeGreaterThanOrEqual(0); expect(p.x + p.w / 2).toBeLessThanOrEqual(100); }
    expect(FRONT).toMatch(/^polygon\(0% 100%, .*100% 100%\)$/);
    expect(CSS_POLYGON.test(FRONT)).toBe(true);
  });
  const CSS_POLYGON = /^polygon\((-?[\d.]+% -?[\d.]+%(, )?)+\)$/;
});

describe('what people at home say', () => {
  const figure = words('eating-in-pregnancy', 'en').figure as unknown as Record<string, unknown>;
  const trays = TRAYS.map((t) => sayingsOf(figure, t.verdict));
  test('every saying lies in one tray, the one its article names', () => {
    const all = Object.keys(figure).filter((id) => (figure[id] as { verdict?: string }).verdict);
    expect(trays.flat().sort()).toEqual(all.sort());
    expect(trays.flat().length).toBeLessThanOrEqual(FROM.length);
    expect(trays[0]).toEqual(['stomach', 'coconut']);
    spoken('eating-in-pregnancy', [...all.flatMap((id) => [`${id}.says`, `${id}.why`]), ...TRAYS.map((t) => `verdicts.${t.verdict}`)]);
  });
  test('a saying a doctor adds goes into its tray, after the others', () => {
    expect(sayingsOf({ curd: { verdict: 'right' }, ...figure, empty: null }, 'right')).toEqual(['stomach', 'coconut', 'curd']);
  });
});

describe('the vaccine card', () => {
  test('no cell is sealed "yes" where the words say no, or the other way round', () => {
    const figure = words('vaccines-for-grown-ups', 'en').figure!;
    for (const v of VACCINES) for (const g of GROUPS) expect(codeOf(v, g) === 'no', `${v} ${g}`).toBe(/^No\b/.test(figure[v]![g]!));
    for (const v of VACCINES) for (const g of GROUPS) if (codeOf(v, g) === 'ask') expect(figure[v]![g]).not.toMatch(/^(Yes|Every adult|No\b)/);
  });
  test('every cell has its word', () => {
    spoken('vaccines-for-grown-ups', [...GROUPS, 'who', 'often', ...VACCINES.flatMap((v) => ['name', 'often', ...GROUPS].map((k) => `${v}.${k}`))]);
  });
});

describe('the board’s heading', () => {
  const site = (slug: string): SiteState => ({ bundles: { [articleWords(slug)]: { en: words(slug, 'en') } } }) as unknown as SiteState;
  test('is the section that opens with the figure', () => {
    expect(boardTitle(site('platelets-in-dengue'), 'platelets-in-dengue')).toBe('articles/platelets-in-dengue:sections.days.title');
    expect(words('platelets-in-dengue', 'en').sections!.days!.title).toBeTruthy();
  });
  test('is left out where the figure stands in the middle of a section, or the article is not there', () => {
    const middle = { bundles: { 'articles/x': { en: { layout: [{ id: 'a', blocks: ['p1', 'figure'] }] } } } } as unknown as SiteState;
    expect(boardTitle(middle, 'x')).toBeUndefined();
    expect(boardTitle(middle, 'y')).toBeUndefined();
  });
});
