/* Every address of the website, in its three languages: it opens, says what it is, leads nowhere dead and shows nothing unfinished. */
import type { APIRequestContext, Page } from '@playwright/test';
import { at, LANGS, LANGUAGE_OF, PAGES, practice, WORD_KEYS } from './site.ts';
import { expect, noSidewaysScroll, ready, test } from './visitor.ts';

const WIDTHS = { laptop: [1920, 1210, 768], phone: [393, 360] } as const;
/** What a visitor must never read. `{doctor}` and the like: a gap that nobody filled. */
const UNFINISHED = /coming soon|lorem|ipsum|placeholder|work in progress|not final|\bTODO\b|\bTBD\b|\bundefined\b|\bNaN\b|\[object |Invalid Date|\{[\w.-]+\}|जल्द आ रहा|jald aa raha/i;

/** The addresses inside the site already looked at by this worker: their answer and the places they can be opened at. */
const seen = new Map<string, Promise<{ status: number; ids: Set<string> }>>();
function look(request: APIRequestContext, address: string): Promise<{ status: number; ids: Set<string> }> {
  let answer = seen.get(address);
  if (!answer) seen.set(address, answer = request.get(address).then(async (r) => ({
    status: r.status(),
    ids: new Set(/html/.test(r.headers()['content-type'] ?? '') ? [...(await r.text()).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!) : []),
  })));
  return answer;
}

/** Every text and every spoken name on the page, seen or not. */
const words = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out = [document.title];
  const walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement!.closest('script, style, noscript') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  while (walk.nextNode()) { const t = walk.currentNode.textContent!.trim(); if (t) out.push(t); }
  for (const e of document.querySelectorAll('[alt], [title], [aria-label], [placeholder], meta[name="description"], meta[property^="og:"]')) {
    for (const a of ['alt', 'title', 'aria-label', 'placeholder', 'content']) { const t = e.getAttribute(a); if (t) out.push(t); }
  }
  return out;
});

for (const lang of LANGS) {
  for (const key of PAGES) {
    const address = at(key, lang);
    test(`${address} opens whole`, async ({ page, request }, { project }) => {
      const size = project.name.endsWith('phone') ? 'phone' : 'laptop', widths = WIDTHS[size];
      const answer = await page.goto(address);
      expect(answer!.status()).toBe(200);
      await ready(page);

      await test.step('it says what it is', async () => {
        await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE_OF[lang]);
        await expect(page).toHaveTitle(/\S.{4,}/);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1')).toHaveText(/\S/);
        await expect(page.locator('main')).toHaveCount(1);
        /* the clinic's mark stands beside its name: Safari's engine once gave it no width at all */
        expect((await page.locator('.sf-brand .va-mark').boundingBox())!.width).toBeGreaterThan(20);
      });

      await test.step('the shared styles come before the page\'s own', async () => {
        /* the other way round, a shared rule wins over the page's: Home's figure once stood in half its case that way */
        const sheets = await page.evaluate(() => [...document.querySelectorAll('head :is(link[rel="stylesheet"], style)')].map((e) => e.getAttribute('href') ?? 'inline').filter((h) => !h.startsWith('/fonts/')));
        expect(sheets[0]).toMatch(/\/site\.[\w-]+\.css$/);
      });

      await test.step('nothing unfinished stands on it', async () => {
        const all = await words(page);
        expect(all.length).toBeGreaterThan(20);
        expect(all.filter((t) => UNFINISHED.test(t))).toEqual([]);
        expect(all.filter((t) => WORD_KEYS.has(t.replace(/^[\w/-]+:/, '')) && t.includes('.')), 'the key of a missing word').toEqual([]);
      });

      await test.step('every picture loads and is described or marked as decoration', async () => {
        const bad = await page.evaluate(async () => {
          const pictures = [...document.querySelectorAll('img')];
          for (const p of pictures) p.loading = 'eager';
          await Promise.all(pictures.map((p) => (p.complete ? null : new Promise((done) => { p.onload = p.onerror = done; }))));
          return [
            ...pictures.filter((p) => !p.naturalWidth).map((p) => `does not load: ${p.currentSrc || p.src}`),
            ...pictures.filter((p) => !p.hasAttribute('alt') && !p.closest('[aria-hidden="true"]')).map((p) => `no text: ${p.currentSrc || p.src}`),
            ...[...document.querySelectorAll('svg')].filter((s) => !s.closest('[aria-hidden="true"], [role="img"]') && !s.querySelector('title')
              && !s.hasAttribute('aria-label') && !s.hasAttribute('aria-labelledby')).map((s) => `no text: ${s.outerHTML.slice(0, 120)}`),
          ];
        });
        expect([...new Set(bad)]).toEqual([]);
      });

      await test.step('every link leads somewhere', async () => {
        const links = await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), full: a.href, text: a.textContent!.trim().slice(0, 40) })));
        const dead: string[] = [];
        for (const { href, full, text } of links) {
          if (!href) { dead.push(`"${text}" has no address`); continue; }
          const to = new URL(full);
          if (to.origin !== new URL(page.url()).origin) {
            if (!/^(https|tel|mailto|sms):/.test(to.protocol)) dead.push(`"${text}" → ${href}`);
            continue;
          }
          const place = decodeURIComponent(to.hash.slice(1));
          const here = to.pathname === address;
          const target = here ? { status: 200, ids: null } : await look(request, to.pathname);
          if (target.status !== 200) dead.push(`"${text}" → ${href} answers ${target.status}`);
          else if (place && !(target.ids ? target.ids.has(place) : await page.evaluate((id) => !!document.getElementById(id), place))) dead.push(`"${text}" → ${href}: no such place`);
        }
        expect([...new Set(dead)]).toEqual([]);
      });

      await test.step('it fits every width', async () => {
        await noSidewaysScroll(page, `${widths[0]} wide`);
        /* what comes in from the side while the page is read must not widen it either */
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < height; y += 500) {
          await page.evaluate((to) => new Promise((done) => { window.scrollTo({ top: to, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(done)); }), y);
          await noSidewaysScroll(page, `${widths[0]} wide, read down to ${y}`);
        }
        for (const width of widths.slice(1)) {
          await page.setViewportSize({ width, height: size === 'phone' ? 640 : 880 });
          await page.reload();
          await ready(page);
          await noSidewaysScroll(page, `${width} wide`);
        }
      });
    });
  }
}

test.describe('addresses that are not pages', () => {
  for (const [address, lang] of [['/nothing-here', 'en'], ['/hi/nothing-here', 'hi'], ['/hinglish/doctors/nobody', 'hinglish'], ['/health-library/not-an-article', 'en'], ['/_parts', 'en']] as const) {
    test(`${address} says so and shows ways on`, async ({ page, watched }) => {
      watched.expect(new RegExp(`${address}$`));
      const answer = await page.goto(address);
      expect(answer!.status()).toBe(404);
      await ready(page);
      await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE_OF[lang]);
      await expect(page.locator('h1')).toHaveCount(1);
      for (const way of ['home', 'doctors', 'visit']) await expect(page.locator(`main a[href="${at(way, lang)}"], header a[href="${at(way, lang)}"]`).first()).toBeAttached();
      await expect(page.locator('.lw-title')).toBeInViewport({ ratio: 1 });
      expect(await page.locator('.nf-tile').evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(['home', 'myBooking', 'book'].map((way) => at(way, lang)));
      for (const tile of await page.locator('.nf-tile').all()) await expect(tile, 'the ways on stand in the first screen').toBeInViewport({ ratio: 1 });
      expect(await page.locator('.nf-topics a').count(), 'topics people look for').toBe(4);
      await noSidewaysScroll(page, address);
    });
  }

  const doctor = (role: string): string => `/dr-${practice.doctors.find((d) => d.role === role)!.name.slug}`;
  const MOVED: Array<[string, string]> = [
    ['/contact', '/visit#contact'], ['/fees', '/visit#fees'], ['/timings', '/visit#timings'], ['/about', '/doctors'],
    ['/appointment', '/book'], ['/hi/appointments', '/hi/book'], ['/hinglish/fees', '/hinglish/visit#fees'],
    [doctor('physician'), '/doctors/physician'], [`/hi${doctor('gynaecologist')}`, '/hi/doctors/gynaecologist'],
    ['/womens-health/pcos', '/womens-health#pcos'], ['/hi/internal-medicine/diabetes', '/hi/internal-medicine#diabetes'],
    ['/Visit', '/visit'], ['/doctors/', '/doctors'], ['/hi/', '/hi'],
  ];
  for (const [from, to] of MOVED) {
    test(`${from} leads to ${to}`, async ({ page, request }) => {
      const first = await request.get(from, { maxRedirects: 0 });
      expect(first.status()).toBe(301);
      await page.goto(from);
      await expect.poll(() => { const u = new URL(page.url()); return u.pathname + u.hash; }).toBe(to);
      const place = to.split('#')[1];
      if (place) await expect(page.locator(`[id="${place}"]`)).toBeInViewport();
    });
  }
});
