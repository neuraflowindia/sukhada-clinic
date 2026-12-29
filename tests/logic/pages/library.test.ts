/* The health library as it is drawn: the list, and what every article carries at its top, beside its text and at its end. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import articles from '../../../src/data/articles.yaml?raw';
import { links, markup, start, state, words } from './site.ts';

interface Entry { slug: string; author: 'physician' | 'gynaecologist'; sources: string[] }
const ARTICLES = (parse(articles) as { articles: Entry[] }).articles;
const LANGS = ['', '/hinglish', '/hi'];
const page = state();
let stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); }, 60_000);
afterAll(() => stop());
const of = (slug: string, lang = ''): Promise<string> => page(`${lang}/health-library/${slug}`).then((p) => p.html);
const count = (text: string, what: RegExp): number => [...text.matchAll(what)].length;

describe('the list', () => {
  test.each(LANGS)('%s/health-library: every article says how long it takes, both doctors have the same nameplate', async (lang) => {
    const html = markup((await page(`${lang}/health-library`)).html), said = words(html);
    for (const { slug } of ARTICLES) expect(links(html), slug).toContain(`${lang}/health-library/${slug}`);
    expect(count(said, /\d+ (?:min|minute|मिनट)(?![a-z])/g)).toBe(ARTICLES.length);
    expect(count(html, /class="lb-who"/g)).toBe(2);
  });
  test.each(LANGS)('%s/health-library: four questions, each with a still life of its own, none about the article that leads', async (lang) => {
    const html = markup((await page(`${lang}/health-library`)).html), row = /<nav class="lq"[\s\S]*?<\/nav>/.exec(html)![0];
    const lead = links(html.slice(html.indexOf('</h1>'))).find((x) => x.includes('/health-library/'))!.split(/[?#]/)[0]!;
    expect(count(row, /<li\b/g)).toBe(4);
    expect(links(row).map((x) => x.split(/[?#]/)[0])).not.toContain(lead);
    expect(new Set([...row.matchAll(/<img src="([^"]+)"/g)].map((m) => m[1])).size).toBe(4);
  });
});

describe.each(ARTICLES)('$slug', ({ slug, author, sources }) => {
  test.each(LANGS)('%s: it can be sent to the family from its top and from its end, with its own address', async (lang) => {
    const send = links(await of(slug, lang)).filter((x) => x.startsWith('https://wa.me/?text='));
    expect(send).toHaveLength(2);
    expect(new Set(send).size).toBe(1);
    expect(decodeURIComponent(send[0]!)).toMatch(new RegExp(` https://[^/ ]+${lang}/health-library/${slug}$`));
  });
  test('its sources stand at its end, each a link to the guideline', async () => {
    const html = await of(slug), at = html.indexOf('id="le-sources"');
    expect(links(html.slice(at)).slice(0, sources.length)).toEqual(sources);
  });
  test('beside the text stands its doctor, with the hours of today and the way to book', async () => {
    const html = await of(slug), who = html.slice(html.indexOf('class="lc-who"'), html.indexOf('id="le-clinic"'));
    expect(who).toContain(`data-clock="when:${author}"`);
    expect(links(who)[0]).toMatch(/^\/doctors\//);
    expect(who).toContain(`data-book="${author}"`);
  });
});

describe('a name or a number in a sentence', () => {
  test('can be pressed: the clinic’s number, 112, 108, and the doctor, who is booked with it', async () => {
    const fasting = await of('fasting-with-diabetes'), iron = await of('iron-and-tiredness');
    const linked = (html: string): string[] => [...markup(html).matchAll(/<a class="linked[^>]*>[^<]*<\/a>/g)].map((m) => m[0]);
    expect(linked(fasting).filter((x) => x.includes('href="tel:')).length).toBeGreaterThan(3);
    expect(linked(iron).some((x) => x.includes('data-book="physician"'))).toBe(true);
    for (const lang of LANGS) expect(words(await of('fasting-with-diabetes', lang))).not.toMatch(/\{\w+\}/);
  });
});

describe('the fasting day', () => {
  test.each(LANGS)('%s: both answers are there, one is chosen, and each has its own count', async (lang) => {
    const html = await of('fasting-with-diabetes', lang);
    expect(count(html, /<input type="radio" name="fasting-with-diabetes-which"/g)).toBe(2);
    expect(count(html, /name="fasting-with-diabetes-which"[^>]* checked/g)).toBe(1);
    const said = words(html);
    for (const n of [2, 4, 6]) expect(said).toMatch(new RegExp(`${n} (?:times|baar|बार)`));
  });
  test('in short, whether to fast, the day, its numbers, then the medicines', async () => {
    const said = markup(await of('fasting-with-diabetes')), at = (x: string) => said.indexOf(x);
    const order = [at('id="ls-short"'), at('id="who"'), at('data-ff-day'), at('id="number"'), at('id="medicines"')];
    expect(order.every((x) => x > 0), order.join()).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
