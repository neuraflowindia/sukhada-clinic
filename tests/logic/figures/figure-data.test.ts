/* The figures of the library: what they draw must be what their article says, in all three languages. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { articleWords, boardTitle } from '../../../src/components/library/figure';
import { CHARTS, PHASES, USUAL, dayX, draw, share } from '../../../src/components/library/figure-data-dengue-days';
import { FAST_DAYS, LIMITS } from '../../../src/components/library/figure-data-fasting-day';
import { ANSWERS, BLOCKS, GIVES, HELPS, TAGS, answerOf } from '../../../src/components/library/figure-data-iron-plate';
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
    spoken('fasting-with-diabetes', [...LIMITS.flatMap((l) => [`limits.${l.key}.when`, `limits.${l.key}.do`]), 'limits.low.again', 'limits.low.never']);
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

describe('iron on the plate', () => {
  test('there are as many beads as milligrams in the words', () => {
    const gives = words('iron-and-tiredness', 'en').figure!.gives!;
    for (const { id, mg } of GIVES) expect(gives[id]!.iron).toContain(mg === 0.5 ? 'half a mg' : `${mg} mg`);
    expect(Object.keys(gives).filter((k) => k !== 'title').sort()).toEqual(GIVES.map((g) => g.id).sort());
    expect(GIVES.map((g) => g.mg)).toEqual([...GIVES.map((g) => g.mg)].sort((a, b) => b - a));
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
