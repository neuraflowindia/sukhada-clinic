/* What every journey watches while a visitor walks: nothing breaks out of sight. */
import { expect, test as base, type Locator, type Page } from '@playwright/test';

export class Watch {
  private found: Array<{ what: string; at: string }> = [];
  /** The website alone has no booking system behind it: this one answer is a 404, and the panel gives the phone and WhatsApp instead. */
  private expected: RegExp[] = [/\/api\/booking-policy$/];

  constructor(page: Page) {
    const add = (what: string, at = ''): void => { this.found.push({ what, at }); };
    const home = (url: string): boolean => /^(https?:\/\/(localhost|127\.0\.0\.1)[:/]|data:|blob:)/.test(url);
    page.on('pageerror', (e) => add(`script error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') add(`console: ${m.text().slice(0, 300)}`, m.location().url); });
    page.on('response', (r) => { if (r.status() >= 400) add(`${r.status()} ${r.url()}`, r.url()); });
    page.on('request', (r) => { if (!home(r.url())) add(`asks elsewhere: ${r.url()}`, r.url()); });
    page.on('requestfailed', (r) => {
      /* a page that is left stops what it was still loading */
      if (r.failure()?.errorText !== 'net::ERR_ABORTED') add(`failed: ${r.url()} ${r.failure()?.errorText}`, r.url());
    });
  }

  /** This journey means to meet these: a refusal, a page that is not there, a lost connection. */
  expect(...addresses: RegExp[]): void { this.expected.push(...addresses); }
  /** script errors, failed requests and anything fetched from elsewhere */
  get problems(): string[] { return this.found.filter((f) => !this.expected.some((e) => f.at && e.test(f.at))).map((f) => f.what); }
}

/** The page is watched in every journey; the test fails when anything broke on the way. */
export const test = base.extend<{ watched: Watch }>({
  watched: [async ({ page }, use) => {
    const w = new Watch(page);
    await use(w);
    expect(w.problems, 'nothing broke on the way').toEqual([]);
  }, { auto: true }],
});
export { expect };

/** Waits until the page's scripts have run and its fonts are in. */
export async function ready(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))));
}

export async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await ready(page);
}

/** The page is no wider than the screen. */
export async function noSidewaysScroll(page: Page, where: string): Promise<void> {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${where} scrolls sideways by ${over}px`).toBeLessThanOrEqual(0);
}

/** A finger on the phone, a click on the laptop: the two do not always do the same. Like a person, it aims once the page
    stands and nothing lies over the target; Playwright's own second try would scroll the page, which closes a card. */
export async function press(target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  await target.evaluate(async (el) => {
    const until = performance.now() + 5000;
    let still = 0, was = '';
    while (still < 6 && performance.now() < until) {
      await new Promise((done) => requestAnimationFrame(done));
      const r = el.getBoundingClientRect(), now = `${r.x} ${r.y} ${r.width}`;
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      still = now === was && hit && (el.contains(hit) || hit.contains(el)) ? still + 1 : 0;
      was = now;
    }
  });
  if (await target.page().evaluate(() => navigator.maxTouchPoints > 0)) await target.tap(); else await target.click();
}
