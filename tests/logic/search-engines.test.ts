/* What the site tells a search engine and a browser about itself: /robots.txt, /sitemap.xml and the headers of a finished
   page. All of it turns with the one hosting setting SITE_HOSTED. */
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { isWritten } from '../../src/lib/open-page.ts';
import { contentPolicy, isVisitPage } from '../../src/lib/page-headers.ts';
import { siteMapXml } from '../../src/lib/site-map.ts';
import { onRequest } from '../../src/middleware.ts';
import { GET as robots } from '../../src/pages/robots.txt.ts';
import { GET as siteMap } from '../../src/pages/sitemap.xml.ts';
import { off, siteAt, siteWith, visit } from './helpers.ts';

afterEach(() => vi.unstubAllEnvs());
const ask = async (get: typeof robots, path: string): Promise<Response> => (await get(visit(path) as never)) as Response;
const places = (xml: string): string[] => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);

describe('/robots.txt', () => {
  test('while the online copy is hidden: every page may be read (each asks not to be listed), and no site map is named', async () => {
    vi.stubEnv('SITE_HOSTED', '1');
    const r = await ask(robots, '/robots.txt');
    expect([r.status, r.headers.get('Content-Type'), await r.text()]).toEqual([200, 'text/plain; charset=utf-8', 'User-agent: *\nDisallow:\n']);
  });
  test('once it is open: the site map’s full address', async () => {
    vi.stubEnv('SITE_HOSTED', undefined);
    const { settings } = await siteAt('/');
    expect(await (await ask(robots, '/robots.txt')).text()).toBe(`User-agent: *\nDisallow:\n\nSitemap: ${settings.siteUrl.replace(/\/$/, '')}/sitemap.xml\n`);
  });
});

describe('/sitemap.xml', () => {
  test('there is none while the online copy is hidden', async () => {
    vi.stubEnv('SITE_HOSTED', '1');
    const r = await ask(siteMap, '/sitemap.xml');
    expect([r.status, await r.text()]).toEqual([404, 'Not found']);
  });
  test('once open: every page in the three languages, each once, and none about one person’s visit', async () => {
    vi.stubEnv('SITE_HOSTED', undefined);
    const r = await ask(siteMap, '/sitemap.xml'), all = places(await r.text());
    expect([r.status, r.headers.get('Content-Type')]).toEqual([200, 'application/xml; charset=utf-8']);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toEqual(expect.arrayContaining(['/', '/hi', '/hinglish', '/visit', '/hi/visit', '/doctors/physician', '/hi/health-library/iron-and-tiredness', '/book', '/privacy']));
    expect(all.filter((p) => /my-booking|confirmed/.test(p))).toEqual([]);
    const english = all.filter((p) => !/^\/(?:hi|hinglish)(?:\/|$)/.test(p));
    expect(all).toHaveLength(english.length * 3);
  });
  test('each address names its sisters, English for everybody else', async () => {
    const site = await siteAt('/'), entry = siteMapXml(site).split('<url>').find((u) => u.includes('/hi/visit</loc>'))!;
    expect([...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], new URL(m[2]!).pathname])).toEqual([['en-IN', '/visit'], ['hi-Latn', '/hinglish/visit'], ['hi', '/hi/visit'], ['x-default', '/visit']]);
  });
  test('what is switched off is not in it: a doctor with the pages that are theirs, a language, the library, booking', async () => {
    const all = places(siteMapXml(await siteWith(off('show.gynaecologist', 'lang.hindi', 'booking'))));
    expect(all.filter((p) => /gynaecologist|womens-health|^\/hi(?:\/|$)|\/book|iron-and-tiredness/.test(p))).toEqual([]);
    expect(all).toContain('/doctors/physician');
    expect(places(siteMapXml(await siteWith(off('library')))).join()).not.toContain('health-library');
  });
});

describe('a page exists once its words are written', () => {
  test.each(['doctor:physician', 'door:general', 'door:women', 'article:iron-and-tiredness', 'visit', 'home'])('%s', async (page) => expect(isWritten(await siteAt('/'), page)).toBe(true));
  test('a doctor, a door or an article without words has none', async () => {
    const site = await siteAt('/');
    expect(isWritten(site, 'article:nobody-wrote-this')).toBe(false);
    const empty = { ...site, has: () => false } as typeof site;
    expect(isWritten(empty, 'doctor:physician')).toBe(false);
  });
});

describe('the finished page’s headers', () => {
  const print = (code: string): string => `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
  const page = '<script>one()</script><script type="module" src="/a.js"></script><script type="application/ld+json">{"a":1}</script><SCRIPT data-x>two()\n</SCRIPT><script>one()</script>';
  const answer = async (path: string, type = 'text/html', body = page): Promise<Response> =>
    (await onRequest({ url: new URL(path, 'http://localhost') } as never, async () => new Response(body, { headers: { 'content-type': type } }))) as Response;

  test('each small script inside the page by its own fingerprint, once; data and files need none', () => {
    const scripts = contentPolicy(page).split('; ').find((x) => x.startsWith('script-src'))!;
    expect(scripts).toBe(`script-src 'self' https://challenges.cloudflare.com ${print('one()')} ${print('two()\n')}`);
    expect(contentPolicy('<p>None</p>')).toContain("script-src 'self' https://challenges.cloudflare.com;");
  });
  test('nothing from elsewhere, no frame around it, no form sent away', () => {
    expect(contentPolicy('')).toMatch(/^default-src 'self'; /);
    for (const rule of ["object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"]) expect(contentPolicy('')).toContain(rule);
    expect(contentPolicy(page)).not.toMatch(/script-src[^;]*unsafe/);
  });
  test('on the finished site each page has it, the fingerprints of the page as it is sent', async () => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('SITE_HOSTED', '1');
    const r = await answer('/visit', 'text/html', `${page}<a href="tel:+91522">Call</a>`), sent = await r.text();
    expect(sent).toContain('data-inert');
    expect(r.headers.get('Content-Security-Policy')).toBe(contentPolicy(sent));
    expect(r.headers.get('Cache-Control')).toBeNull();
    expect((await answer('/booking-data/en.json', 'application/json')).headers.get('Content-Security-Policy')).toBeNull();
  });
  test('the booking pages are kept nowhere', async () => {
    vi.stubEnv('PROD', true);
    for (const path of ['/book', '/hi/book', '/hinglish/book/confirmed', '/my-booking', '/hi/my-booking']) {
      expect(isVisitPage(path), path).toBe(true);
      expect((await answer(path)).headers.get('Cache-Control'), path).toBe('private, no-store');
    }
    for (const path of ['/', '/bookshop', '/booking-data/en.json', '/visit', '/xx/book']) expect(isVisitPage(path), path).toBe(false);
  });
});
