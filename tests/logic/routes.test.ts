/* Addresses: every page in three languages, there and back; shortcuts; what is typed wrongly; what is switched off.
   scripts/check-lib.mjs already holds the site map line by line. */
import { beforeAll, describe, expect, test } from 'vitest';
import { LANG_META } from '../../src/lib/i18n.ts';
import { alternates, allPages, languagesOn, makeRoutes, path, resolve, splitLang, type Resolution, type RouteContext } from '../../src/lib/routes.ts';
import { deriveSwitches } from '../../src/lib/switches.ts';
import type { Switches } from '../../src/lib/types.ts';
import { LANGS, off, siteAt } from './helpers.ts';

let ctx: RouteContext;
let defaults: Switches;
beforeAll(async () => {
  const site = await siteAt('/');
  ctx = { care: site.care, practice: site.practice, articles: site.articles };
  defaults = site.dev.defaults;
});
const at = (address: string, switches: Record<string, boolean> = {}, dev = false): Resolution => resolve(address, ctx, deriveSwitches({ ...defaults, ...switches }), { dev });
/** Follows an address as a browser does, to the page it ends on. */
function follow(address: string, switches: Record<string, boolean> = {}): Resolution {
  let [r, hops] = [at(address, switches), 0];
  while (r.kind === 'redirect') {
    if (++hops > 3) throw new Error(`${address} goes round and round`);
    r = at(new URL(r.to, 'http://localhost').pathname, switches);
  }
  return r;
}

describe('every page, there and back', () => {
  test.each(LANGS)('%s', (lang) => {
    const pages = allPages(ctx);
    expect(pages.length).toBe(17 + ctx.articles!.length);
    expect(new Set(pages.map((p) => p.englishPath)).size).toBe(pages.length);
    for (const p of pages) {
      const address = path(ctx, p.key, lang);
      expect(at(address), address).toEqual({ kind: 'page', lang, page: p.key, template: p.template, englishPath: p.englishPath });
      /* the language switch: from here to the same page in each language, this one included */
      const others = alternates(p.englishPath, defaults);
      expect(Object.keys(others)).toEqual([...LANGS]);
      expect(others[lang]).toBe(address);
      for (const l of LANGS) expect(at(others[l]!)).toMatchObject({ kind: 'page', lang: l, page: p.key });
    }
  });
  test.each(LANGS)('a problem’s address is a place on its door’s page (%s)', (lang) => {
    for (const p of ctx.care.pages) {
      const [page, place] = path(ctx, `care:${p.id}`, lang).split('#');
      expect(place).toBe(p.id);
      expect(at(page!)).toMatchObject({ kind: 'page', lang, page: `door:${p.door}` });
    }
  });
  test('an address nobody has is a fault of the build, not a broken link', () => {
    expect(() => path(ctx, 'care:gout', 'en')).toThrow('no page "care:gout"');
    expect(() => path(ctx, 'shop', 'hi')).toThrow('no page "shop"');
  });
  test('without the library’s file its overview still has its address', () => {
    expect(resolve('/health-library', { care: ctx.care, practice: ctx.practice }, defaults, { dev: false })).toMatchObject({ page: 'library' });
    expect(resolve('/health-library/first-period-guide', { care: ctx.care, practice: ctx.practice }, defaults, { dev: false })).toMatchObject({ kind: 'notFound', reason: { kind: 'unknown' } });
  });
  test('only a whole prefix is a language', () => {
    expect(splitLang('/hi')).toEqual({ lang: 'hi', rest: '/' });
    expect(splitLang('/hi/visit')).toEqual({ lang: 'hi', rest: '/visit' });
    expect(splitLang('/hinglish/visit')).toEqual({ lang: 'hinglish', rest: '/visit' });
    expect(splitLang('/history')).toEqual({ lang: 'en', rest: '/history' });
    expect(splitLang('/hinglishly')).toEqual({ lang: 'en', rest: '/hinglishly' });
  });
});

describe('shortcuts and what is typed wrongly', () => {
  test.each(LANGS)('every shortcut ends on a page of the same language (%s)', (lang) => {
    const { prefix } = LANG_META[lang];
    const ends: Record<string, string> = {
      '/contact': 'visit', '/fees': 'visit', '/timings': 'visit', '/about': 'doctors', '/appointment': 'book', '/appointments': 'book',
      '/dr-sanjay': 'doctor:physician', '/dr-parul': 'doctor:gynaecologist',
      /* the pages of the clinic's earlier website */
      '/dr-sanjay-gupta': 'doctor:physician', '/dr-parul-gupta': 'doctor:gynaecologist', '/treatment': 'doctors', '/about-clinic': 'doctors', '/meet-doctor': 'doctors',
      '/booking': 'book', '/booking-details': 'myBooking', '/booking-help': 'myBooking',
      '/womens-health/pcos': 'door:women', '/internal-medicine/thyroid': 'door:general',
      /* the other door’s problem still finds its own door */
      '/internal-medicine/pcos': 'door:women',
      '/Womens-Health/PCOS/': 'door:women', '//VISIT//': 'visit', '/visit/': 'visit',
    };
    for (const [from, page] of Object.entries(ends)) expect(follow(`${prefix}${from}`), `${prefix}${from}`).toMatchObject({ kind: 'page', lang, page });
  });
  test.each(['/dr-nobody', '/womens-health/gout', '/visit/pcos', '/hi/hi', '/hi/hinglish/visit', '/visit.html', '/book/confirmed/now', '/visit ', '/विज़िट'])('"%s" is no page', (address) =>
    expect(follow(address)).toMatchObject({ kind: 'notFound', reason: { kind: 'unknown' } }));
  test('an unknown address is answered in its own language', () => {
    expect(at('/hi/%E0%A4%95')).toMatchObject({ kind: 'notFound', lang: 'hi' });
    expect(at('/hinglish/kuch-bhi')).toMatchObject({ kind: 'notFound', lang: 'hinglish', englishPath: '/kuch-bhi' });
  });
  test('a tidied address is one a browser can be sent to: Hindi letters, "#", "?" and line breaks stay written out', () => {
    for (const [typed, to] of [
      ['/HI/%E0%A4%95', '/hi/%E0%A4%95'], ['/Visit%23fees', '/visit%23fees'], ['/A%3Fb', '/a%3Fb'], ['/A%0D%0Ab', '/a%0D%0Ab'], ['/A%2541', '/a%2541'],
      /* never to another website */
      ['/%2Fexample.org/', '/example.org'], ['/%5Cexample.org/', '/%5Cexample.org'], ['//example.org', '/example.org'],
    ] as const) {
      expect(at(typed), typed).toEqual({ kind: 'redirect', to, status: 301 });
      expect(new URL(to, 'http://localhost').host).toBe('localhost');
      expect(() => new Headers({ Location: to })).not.toThrow();
      expect(follow(typed).kind).toBe('notFound');
    }
  });
  test('half an escape sign is read as typed', () => expect(at('/%E0%A4%A')).toMatchObject({ kind: expect.stringMatching(/redirect|notFound/) }));
  test('the review panel’s addresses exist only while the site is being built', () => {
    expect(at('/_review', {}, true)).toEqual({ kind: 'dev', name: 'review' });
    expect(at('/_review')).toMatchObject({ kind: 'notFound', reason: { kind: 'unknown' } });
  });
});

describe('what is switched off', () => {
  test('booking: its three pages, in every language, say so', () => {
    for (const p of ['book', 'bookConfirmed', 'myBooking']) for (const lang of LANGS) expect(at(path(ctx, p, lang), off('booking'))).toMatchObject({ kind: 'notFound', lang, reason: { kind: 'bookingOff' } });
    /* one doctor’s online booking does not close the pages */
    expect(at('/book', off('booking.physician'))).toMatchObject({ kind: 'page' });
  });
  test('a doctor: page, door and articles go, and the other door is offered', () => {
    const his = ['/doctors/physician', '/internal-medicine', '/health-library/platelets-in-dengue'];
    const hers = ['/doctors/gynaecologist', '/womens-health', '/health-library/first-period-guide'];
    for (const a of his) {
      expect(at(a, off('show.physician')), a).toMatchObject({ kind: 'notFound', reason: { kind: 'doctorOff', otherDoor: 'women' } });
      expect(at(a, off('show.gynaecologist')), a).toMatchObject({ kind: 'page' });
    }
    for (const a of hers) {
      expect(at(a, off('show.gynaecologist')), a).toMatchObject({ kind: 'notFound', reason: { kind: 'doctorOff', otherDoor: 'general' } });
      expect(at(a, off('show.physician')), a).toMatchObject({ kind: 'page' });
    }
    expect(at('/internal-medicine', off('show.physician', 'show.gynaecologist'))).toMatchObject({ reason: { kind: 'doctorOff', otherDoor: null } });
  });
  test('the library: its overview and every article', () => {
    for (const p of allPages(ctx).filter((x) => x.template === 'T8')) expect(at(p.englishPath, off('library')), p.key).toMatchObject({ kind: 'notFound', reason: { kind: 'sectionOff', switchKey: 'library' } });
  });
  test('the check-ups page stays while one of its three parts is on', () => {
    const parts = ['packages', 'vaccines', 'homeCollection'];
    for (const left of parts) expect(at('/check-ups', { ...off(...parts), [left]: true }), left).toMatchObject({ kind: 'page' });
    expect(at('/check-ups', off(...parts))).toMatchObject({ kind: 'notFound', reason: { kind: 'sectionOff', switchKey: 'packages' } });
  });
  test('a language: every page of it leads to the same page in English, for now; the others stay', () => {
    for (const [lang, key] of [['hinglish', 'lang.hinglish'], ['hi', 'lang.hindi']] as const) {
      for (const p of allPages(ctx)) {
        expect(at(path(ctx, p.key, lang), off(key))).toEqual({ kind: 'redirect', to: p.englishPath, status: 302 });
        expect(Object.keys(alternates(p.englishPath, off(key)))).toEqual(LANGS.filter((l) => l !== lang));
      }
      expect(follow(`${LANG_META[lang].prefix}/fees`, off(key))).toMatchObject({ kind: 'page', lang: 'en', page: 'visit' });
    }
    expect(languagesOn(off('lang.hinglish', 'lang.hindi'))).toEqual(['en']);
  });
  test('a page switched off in a language switched off ends on the not-found page, not in a circle', () =>
    expect(follow('/hi/book', off('booking', 'lang.hindi'))).toMatchObject({ kind: 'notFound', lang: 'en', reason: { kind: 'bookingOff' } }));
  test('what a page is handed speaks of the same switches', () => {
    const routes = makeRoutes(ctx, off('lang.hindi'));
    expect(routes.languagesOn()).toEqual(['en', 'hinglish']);
    expect(routes.alternates('/visit')).toEqual({ en: '/visit', hinglish: '/hinglish/visit' });
    expect(routes.path('visit', 'hinglish')).toBe('/hinglish/visit');
    expect(routes.all()).toEqual(allPages(ctx));
  });
});
