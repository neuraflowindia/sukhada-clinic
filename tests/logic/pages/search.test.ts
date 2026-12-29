/* The drawn pages as a search engine reads them: every page in every language, first as the site will open, then as the copy
   that is online before that. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { BP, BP_BANDS, SUGAR, SUGAR_BANDS, TB_LINE, type Range } from '../../../src/data/number-bands.ts';
import { isContactHref } from '../../../src/lib/hosted.ts';
import { LANG_META } from '../../../src/lib/i18n.ts';
import { allPages } from '../../../src/lib/routes.ts';
import { telHref } from '../../../src/lib/switches.ts';
import type { SiteState } from '../../../src/lib/site-state.ts';
import { inLang, LANGS, siteAt } from '../helpers.ts';
import { decode, get, links, start, words, type Page } from './site.ts';

let stop: () => Promise<void>, site: SiteState;
const drawn: Page[] = [];
async function open(env: Record<string, string> = {}): Promise<void> {
  stop = await start(env);
  site = await siteAt('/');
  drawn.splice(0);
  for (const lang of LANGS) drawn.push(...(await Promise.all(allPages(site).map((p) => get(inLang(p.englishPath, lang))))));
}
const all = (html: string, what: RegExp): string[] => [...html.matchAll(what)].map((m) => decode(m[1]!));
const one = (p: Page, what: RegExp): string => { const found = all(p.html, what); expect(found, `${p.path} ${what}`).toHaveLength(1); return found[0]!; };
const TITLE = /<title>([^<]*)<\/title>/g, SAYS = /<meta name="description" content="([^"]*)"/g, ROBOTS = /<meta name="robots" content="([^"]*)"/g;
/** the pages of a person's own visit: never listed */
const OWN = /\/(?:book\/confirmed|my-booking)$/;

describe('the site as it opens', () => {
  beforeAll(() => open(), 240_000);
  afterAll(() => stop());

  test('every page answers, in its own language', () => {
    expect(drawn).toHaveLength(allPages(site).length * 3);
    for (const p of drawn) {
      const lang = LANGS.find((l) => l !== 'en' && p.path.startsWith(LANG_META[l].prefix)) ?? 'en';
      expect([p.path, p.status, /<html lang="([^"]+)"/.exec(p.html)?.[1]]).toEqual([p.path, 200, LANG_META[lang].htmlLang]);
      expect(all(p.html, /<h1\b([^>]*)>/g), p.path).toHaveLength(1);
    }
  });
  test('each has a title and a description of its own, whole and not overlong', () => {
    const titles = new Map<string, string>(), says = new Map<string, string>();
    for (const p of drawn) {
      const [title, line] = [one(p, TITLE), one(p, SAYS)];
      expect(title + line, p.path).not.toMatch(/[{}*]|undefined|\bnull\b/);
      expect([title.length > 5, line.length > 25, line.length < 260], `${p.path}: ${line}`).toEqual([true, true, true]);
      if (OWN.test(p.path)) continue;
      expect([titles.get(title), says.get(line)], `${p.path} shares its title or its description`).toEqual([undefined, undefined]);
      titles.set(title, p.path); says.set(line, p.path);
    }
  });
  test('the page’s own address and its three languages stand in its head', () => {
    const at = (href: string) => new URL(href).pathname;
    for (const p of drawn) {
      expect(at(one(p, /<link rel="canonical" href="([^"]*)"/g)), p.path).toBe(p.path);
      const english = p.path.replace(/^\/(hinglish|hi)(?=\/|$)/, '') || '/';
      expect(all(p.html, /<link rel="alternate" hreflang="[^"]*" href="([^"]*)"/g).map(at), p.path).toEqual([...LANGS.map((l) => inLang(english, l)), english]);
      expect(one(p, /<meta property="og:url" content="([^"]*)"/g), p.path).toMatch(new RegExp(`${p.path === '/' ? '' : p.path}/?$`));
    }
  });
  test('the structured data can be read, and tells nothing that is not for everybody', () => {
    for (const p of drawn) {
      const blocks = [...p.html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
      expect(blocks.length, p.path).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(() => JSON.parse(b), p.path).not.toThrow();
        expect(b, p.path).not.toMatch(/undefined|aggregateRating|"Review"|reviewedBy|\{[a-z]+\}/);
        const numbers = site.practice.doctors.map((d) => d.phone.international);
        for (const [, n] of b.matchAll(/"(\+91[^"]*)"/g)) expect(numbers, p.path).toContain(n);
      }
    }
  });
  test('every number that can be called is a doctor’s own or a public one', () => {
    const e = site.practice.emergency, known = [...site.practice.doctors.map((d) => d.phone.tel), ...[e.general, e.ambulance, e.pregnancyTransport, e.poisonLine, e.talkLine, TB_LINE].map((n) => telHref(n).slice(4))];
    for (const p of drawn) expect([...new Set(links(p.html).filter((l) => l.startsWith('tel:')).map((l) => l.slice(4)))].filter((n) => !known.includes(n)), p.path).toEqual([]);
  });
  test('only the pages of a person’s own visit ask not to be listed; contact links work', () => {
    for (const p of drawn) {
      expect([p.path, all(p.html, ROBOTS).length > 0, p.headers.get('X-Robots-Tag')]).toEqual([p.path, OWN.test(p.path), null]);
      expect(p.html).not.toMatch(/<a\b[^>]*\bdata-inert/);
    }
  });
  test('the two charts print the limits that judge a reading', () => {
    const text = words(drawn.find((p) => p.path === '/internal-medicine')!.html);
    const say = ([from, below]: Range, step: number, unit = '') => (from === null ? `under ${below}${unit}` : below === null ? `${from}${unit} or more` : `${from} to ${Math.round((below - step) * 10) / 10}${unit}`);
    for (const b of SUGAR_BANDS) for (const [kind, r] of Object.entries(SUGAR[b])) expect(text, `${b} ${kind}`).toContain(kind === 'hba1c' ? say(r, 0.1, '%') : say(r, 1));
    for (const b of BP_BANDS) for (const r of [BP[b].upper, BP[b].lower]) if (r) expect(text, b).toContain(say(r, 1));
  });
  test('an address with capital and Hindi letters is tidied, not broken', async () => {
    const p = await get(`/HI/${encodeURIComponent('क')}`);
    expect([p.status, p.location]).toEqual([301, `/hi/${encodeURIComponent('क')}`]);
    expect((await get(p.location!)).status).toBe(404);
  });
  test('the booking’s data comes with its page, and the review pages are no pages of the site', async () => {
    const r = await get('/booking-data/hi.json');
    expect([r.status, JSON.parse(r.html).lang]).toEqual([200, 'hi']);
    expect(drawn.flatMap((p) => links(p.html)).filter((l) => l.startsWith('/_'))).toEqual([]);
  });
});

describe('the copy that is online before the site opens', () => {
  beforeAll(() => open({ SITE_HOSTED: '1' }), 240_000);
  afterAll(() => stop());

  test('no page may be listed: the answer says so and the page says so', async () => {
    for (const p of [...drawn, await get('/not-a-page'), await get('/booking-data/en.json')]) {
      expect([p.path, p.headers.get('X-Robots-Tag')]).toEqual([p.path, 'noindex, nofollow']);
      if (p.html.startsWith('<')) expect(all(p.html, ROBOTS).join(), p.path).toContain('noindex, nofollow');
    }
  });
  test('no link reaches a doctor’s number; the public ones stay', () => {
    let inert = 0, live = 0;
    for (const p of drawn) {
      for (const [tag, href] of [...p.html.matchAll(/<a\b[^>]*?\shref="([^"]*)"[^>]*>/g)].map((m) => [m[0], m[1]!] as const)) {
        if (isContactHref(href)) { inert++; expect(tag, p.path).toContain('data-inert'); } else { if (/^tel:/.test(href)) live++; expect(tag, p.path).not.toContain('data-inert'); }
      }
      expect(Number(p.headers.get('X-Inert-Links')), p.path).toBe(p.html.match(/<a\b[^>]*\bdata-inert\b/g)?.length ?? 0);
    }
    expect([inert > drawn.length, live > drawn.length]).toEqual([true, true]);
  });
});
