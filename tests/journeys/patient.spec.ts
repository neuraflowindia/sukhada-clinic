/* What a patient comes to do, walked on a laptop and on a phone. Making a booking has its own file (booking.spec.ts). */
import type { Page } from '@playwright/test';
import { articles, at, LANGS, LANGUAGE_OF, PAGES, practice, word, type Lang } from './site.ts';
import { TB_LINE } from '../../src/data/number-bands.ts';
import { expect, noSidewaysScroll, open, press, ready, test } from './visitor.ts';

const doctor = (role: string) => practice.doctors.find((d) => d.role === role)!;
/* each doctor has a number of their own; the clinic has none */
const PHONES = practice.doctors.map((d) => d.phone.tel);
const CHATS = practice.doctors.map((d) => d.whatsapp.number);
/* the numbers that are not the clinic's: emergencies, and the government's line for tuberculosis */
const HELPLINES = [...Object.values(practice.emergency), TB_LINE].map((n) => `tel:${n.replace(/\D/g, '')}`);
const digits = (text: string): string => text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(/\D/g, '');
const path = (page: Page): string => { const u = new URL(page.url()); return u.pathname + u.search + u.hash; };

test('the right doctor is found from Home', async ({ page }) => {
  await open(page, at('home'));
  await press(page.locator('a.hb-doc--gynaecologist'));
  const name = page.locator('#dc-gynaecologist-name');
  await expect(name).toBeInViewport();
  await press(name.getByRole('link'));
  await expect(page).toHaveURL(at('doctor:gynaecologist'));
  await expect(page.locator('h1')).toHaveText(doctor('gynaecologist').name.full.en);
  await expect(page.locator('a.dh-book')).toHaveAttribute('href', `${at('book')}?doctor=gynaecologist`);

  await page.goBack();
  await press(page.locator(`main a[href="${at('doctors')}#wd-title"]`));
  await expect(page).toHaveURL(`${at('doctors')}#wd-title`);
  await expect(page.locator('#wd-title')).toBeInViewport();
});

for (const [problem, role] of [['physician.thyroid', 'physician'], ['gynaecologist.pcos', 'gynaecologist']] as const) {
  test(`from a problem (${problem}) to its doctor's booking`, async ({ page }) => {
    await open(page, at('home'));
    const chip = page.locator(`a.hb-chip[data-problem="${problem}"]`);
    const more = (await chip.getAttribute('href'))!;
    await press(chip);
    const card = page.locator('[data-oc-card]');
    await expect(card).toBeVisible();
    await expect(card.locator('#oc-h')).toHaveText(await chip.innerText());
    await expect(card.locator('a.pc-more')).toHaveAttribute('href', more);
    await press(card.locator('a.oc-book:not([hidden])'));
    /* the booking system is not here, so the panel cannot show times and gives the two other ways */
    const panel = page.locator('.bk-dialog[open]');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.bk-state-t')).toHaveText(word('booking:time.failed'));
    await expect(panel.locator(`a[href="tel:${doctor(role).phone.tel}"]`)).toBeVisible();
    await expect(panel.locator(`a[href^="https://wa.me/${doctor(role).whatsapp.number}"]`).first()).toBeVisible();

    await open(page, more);
    await expect(page.locator(`[id="${more.split('#')[1]}"]`)).toBeInViewport();
    await expect(page.locator(`main a[href^="${at('book')}?doctor=${role}"]`).first()).toBeAttached();
  });
}

test('"Which doctor should I see?": the whole row, pressed on the problem\u2019s name too, books with the doctor it names', async ({ page }) => {
  await open(page, at('doctors'));
  const row = page.locator('.wd-row').filter({ hasText: word('practice:which.pcos.name') });
  await expect(row.locator('a.wd-book')).toHaveAttribute('href', `${at('book')}?doctor=gynaecologist`);
  const name = row.locator('.wd-what');
  await name.scrollIntoViewIfNeeded();
  await expect.poll(() => name.evaluate((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('a')?.className ?? ''; })).toContain('wd-book');
  const at0 = (await name.boundingBox())!;
  await page.mouse.click(at0.x + at0.width / 2, at0.y + at0.height / 2);
  await expect(page.locator('.bk-dialog[open]')).toBeVisible();
});

test('at the top of a page the way to call stands once, however wide the screen: both doctors’ numbers or the word that opens them, and on a doctor’s own page that number', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has its bar');
  for (const [width, height] of [[1210, 880], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    /* where there is no room for two numbers with their names, "Call" asks which doctor */
    const both = width < 1920 ? [`${at('visit')}#call`] : PHONES.map((to) => `tel:${to}`);
    for (const [key, to] of [['doctors', both], ['doctor:gynaecologist', [`tel:${doctor('gynaecologist').phone.tel}`]]] as const) {
      await open(page, at(key));
      const seen = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a:is([href^="tel:"], [href$="#call"])')].filter((a) => {
        const r = a.getBoundingClientRect();
        return r.width > 0 && r.top < 130 && r.bottom > 0 && a.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      }).map((a) => a.getAttribute('href')!)).then((all) => all.filter((href) => !HELPLINES.includes(href)));   // (112 and 108 stand in the line above, on every page)
      expect(seen, `${key}, ${width} wide`).toEqual(to);
    }
  }
});

test('a general Call opens both doctors’ numbers on the spot, each with its name', async ({ page }) => {
  await open(page, at('home'));
  await press(page.locator(`main a[href="${at('visit')}#call"], .sf-bar a[href="${at('visit')}#call"], header a[href="${at('visit')}#call"]`).locator('visible=true').first());
  const rows = page.locator('#sf-reach-call[open] a.sf-reach-row');
  await expect(rows).toHaveCount(practice.doctors.length);
  for (const [i, d] of practice.doctors.entries()) {
    await expect(rows.nth(i)).toHaveAttribute('href', `tel:${d.phone.tel}`);
    await expect(rows.nth(i)).toContainText(d.phone.display);
    await expect(rows.nth(i)).toContainText(d.name.full.en);
  }
});

test('who is in the clinic turns by itself on Our doctors: the strip of days and the line that says who is here', async ({ page, isMobile }) => {
  /* a Monday, a minute and a half before half past ten: he has been there since ten, she comes now and stays till one */
  await page.clock.install({ time: new Date('2026-12-28T10:28:30+05:30') });
  await open(page, at('doctors'));
  const lit = (role: string) => page.locator(`.dp-place--${role} .ws-lid.is-now`);
  const line = page.locator(isMobile ? '.sf-bar-status' : '.sf-top-status');
  await expect(lit('physician')).toHaveCount(1);
  await expect(lit('gynaecologist')).toHaveCount(0);
  await expect(line).toContainText(/Dr\.\sSanjay (?:here )?till 1:30\spm/);
  await expect(line).not.toContainText(/Parul till/);
  await page.clock.runFor(120_000);
  for (const { role } of practice.doctors) await expect(lit(role)).toHaveCount(1);
  await expect(line).toHaveText(/Dr\.\sSanjay till 1:30\spm[\s·]*Dr\.\sParul till 1\spm/);
});

test('every call, WhatsApp and map link holds the right number and place', async ({ page, request }) => {
  /* the clinic by its name and address, and its own entry on Google Maps */
  const ENTRY = 'ChIJj_6O2v9XmTkRd0SEwaOMDPY';
  const { name, address: a } = practice.clinic;
  const place = `${name.en}, ${a.line1.en}, ${a.city.en} ${a.postcode}`.replace(/\u00a0/g, ' ');
  const wrong: string[] = [];
  let calls = 0, chats = 0, maps = 0;
  for (const lang of LANGS) {
    for (const key of PAGES) {
      const html = await (await request.get(at(key, lang))).text();
      const links = await page.evaluate((h) => [...new DOMParser().parseFromString(h, 'text/html').querySelectorAll('a[href], template')]
        .flatMap((e) => (e instanceof HTMLTemplateElement ? [...e.content.querySelectorAll('a[href]')] : [e]))
        .map((a) => ({ href: a.getAttribute('href')!, text: a.textContent!, name: a.getAttribute('aria-label') ?? '' })), html);
      const say = (l: { href: string; text: string }): void => { wrong.push(`${at(key, lang)}: "${l.text.trim()}" → ${l.href}`); };
      for (const l of links) {
        if (l.href.startsWith('tel:')) {
          calls += 1;
          const to = l.href.slice(4), shown = digits(l.text) || digits(l.name);
          if (!PHONES.includes(to) && !HELPLINES.includes(l.href)) say(l);
          /* a number that is shown is the number that is dialled */
          if (shown.length >= 3 && !digits(to).endsWith(shown.replace(/^0/, ''))) say(l);
        } else if (l.href.endsWith('#whatsapp')) {
          /* without a doctor: both numbers, on Visit us */
          if (l.href !== '#whatsapp' && l.href !== `${at('visit', lang)}#whatsapp`) say(l);
        } else if (/wa\.me|whatsapp/.test(l.href)) {
          chats += 1;
          const u = new URL(l.href), text = u.searchParams.get('text');
          /* without a number: a message the visitor sends to somebody of her own */
          if (u.host !== 'wa.me' || (!CHATS.includes(u.pathname.slice(1)) && !(u.pathname === '/' && text)) || (text !== null && /undefined|\{/.test(text))) say(l);
        } else if (/google\.[a-z.]+\/maps\/dir/.test(l.href)) {
          maps += 1;
          const q = new URL(l.href).searchParams;
          if (q.get('destination') !== place || q.get('destination_place_id') !== ENTRY) say(l);
        }
      }
    }
  }
  expect([...new Set(wrong)]).toEqual([]);
  expect(Math.min(calls, chats, maps)).toBeGreaterThan(PAGES.length);
});

/* ---------- what a visitor sets stays set ---------- */

const small = (page: Page): boolean => page.viewportSize()!.width < 720;
/** Night by day and day by night: in the evening the site opens dark by itself. */
async function turnLight(page: Page): Promise<'day' | 'night'> {
  const to = await page.locator('html').getAttribute('data-theme') === 'day' ? 'night' : 'day';
  await press(page.locator(small(page) ? 'header [data-theme-toggle]' : `header [data-theme-set="${to}"]`));
  return to;
}
async function setLarge(page: Page): Promise<void> {
  if (!small(page)) { await press(page.locator('header [data-text-size-set="large"]')); return; }
  await press(page.locator('[data-sf-menu-open]'));
  await press(page.locator('[data-sf-sheet] :is([data-text-size-set="large"], [data-text-size-toggle])'));
  await press(page.locator('[data-sf-sheet-close]'));
}
async function speak(page: Page, lang: Lang): Promise<void> {
  if (small(page)) await press(page.locator('header .sf-lang-one'));
  await press(page.locator(`header a[hreflang="${LANGUAGE_OF[lang]}"]`).locator('visible=true'));
}

test('language, day or night, and larger text are kept on the next page', async ({ page }) => {
  await open(page, at('visit'));
  const html = page.locator('html');
  const before = await page.locator('main p').first().evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
  const theme = await turnLight(page);
  await expect(html).toHaveAttribute('data-theme', theme);
  await setLarge(page);
  await expect(html).toHaveAttribute('data-text-size', 'large');
  expect(await page.locator('main p').first().evaluate((p) => parseFloat(getComputedStyle(p).fontSize))).toBeGreaterThan(before);
  await noSidewaysScroll(page, 'larger text');

  await speak(page, 'hi');
  await expect(page).toHaveURL(at('visit', 'hi'));
  await ready(page);
  await expect(page.locator('h1')).toContainText(/[\u0900-\u097F]/);
  await press(page.locator(`main a[href="${at('emergency', 'hi')}"]`).first());
  await expect(page).toHaveURL(at('emergency', 'hi'));
  for (const kept of ['the next page', 'after a reload']) {
    if (kept === 'after a reload') await page.reload();
    await expect(html, kept).toHaveAttribute('lang', 'hi');
    await expect(html, kept).toHaveAttribute('data-theme', theme);
    await expect(html, kept).toHaveAttribute('data-text-size', 'large');
  }
});

test('the languages lead to the same place in the same page', async ({ page }) => {
  for (const lang of ['hinglish', 'hi', 'en'] as const) {
    if (lang === 'hinglish') await open(page, at('door:women'));
    await speak(page, lang);
    await expect(page).toHaveURL(at('door:women', lang));
    await ready(page);
    await expect(page.locator('html')).toHaveAttribute('lang', LANGUAGE_OF[lang]);
  }
});

/* ---------- reading and looking up ---------- */

test('an article is read from the shelf to its end', async ({ page }) => {
  await open(page, at('library'));
  const { slug } = articles[0]!;
  await press(page.locator(`main a[href$="/${slug}"]`).first());
  await page.waitForURL(`**/${slug}`);
  await ready(page);
  const title = await page.locator('h1').innerText();
  expect(title.length).toBeGreaterThan(5);
  const heads = page.locator('main h2');
  const count = await heads.count();
  expect(count).toBeGreaterThan(4);
  for (let i = 0; i < count; i += 1) {
    const h = heads.nth(i);
    if (!await h.isVisible()) continue;
    await h.scrollIntoViewIfNeeded();
    await expect(h).toBeInViewport();
    /* read, not waited for */
    await expect.poll(() => h.evaluate(seenThrough), { timeout: 1500 }).toBeGreaterThan(0.9);
  }
  await noSidewaysScroll(page, 'an article');
  const next = page.locator('main .dk a[href]:not(.dk-all)').first();
  const to = (await next.getAttribute('href'))!;
  await press(next);
  await page.waitForURL(`**${to}`);
  await ready(page);
  await expect(page.locator('h1')).not.toHaveText(title);
  await expect(page.locator('h1')).toBeInViewport();
});

test('a question on the shelf opens its article where the answer stands', async ({ page }) => {
  await open(page, at('library'));
  await press(page.locator('.lq a[href*="number=10"]'));
  await page.waitForURL('**?number=10#number');
  await ready(page);
  /* the tube stands at 10 already, and says under it what to do */
  await expect(page.locator('#number')).toBeInViewport();
  await expect(page.locator('.bs-says p').locator('visible=true')).toContainText('10');
  await expect(page.locator('.bs-next a[data-book="gynaecologist"]').locator('visible=true')).toHaveCount(1);
});

test('the fasting day tells each reader how often to test', async ({ page }) => {
  await open(page, at('article:fasting-with-diabetes'));
  const count = page.locator('.ff-day.is-on .ff-both > span').locator('visible=true'), due = page.locator('.ff-day.is-on p.ff-test:not(.ff-test--if)').locator('visible=true');
  await expect(count).toContainText('6');
  await expect(due).toHaveCount(6);
  await page.locator('.ff-seg label').nth(1).click();
  await expect(count).toContainText('2');
  await expect(due).toHaveCount(2);
});

/** How visible an element is, its parents included: 0 (gone) to 1. */
function seenThrough(e: Element): number {
  let o = 1;
  for (let n: Element | null = e; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
  return o;
}

/* the limits as every laboratory prints them: where each row of a test begins or ends */
const SUGAR: Record<'fasting' | 'after' | 'hba1c', Array<[number: string, band: 'low' | 'inRange' | 'borderline' | 'diabetes' | 'veryHigh']>> = {
  fasting: [['70', 'low'], ['99', 'inRange'], ['125', 'borderline'], ['249', 'diabetes'], ['250', 'veryHigh']],
  after: [['70', 'low'], ['139', 'inRange'], ['199', 'borderline'], ['299', 'diabetes'], ['300', 'veryHigh']],
  hba1c: [['5.7', 'inRange'], ['6.4', 'borderline'], ['6.5', 'diabetes']],
};
test('a sugar number is found on the scale, and a dangerous range brings the call to make', async ({ page }) => {
  await open(page, at('care:diabetes'));
  const chart = page.locator('[data-nc="sugar"]'), answer = chart.locator('[data-nc-out]');
  await expect(chart.locator('input:not([type="radio"])'), 'nothing to type').toHaveCount(0);
  await expect(answer).toHaveText(/\S/);
  for (const [kind, ranges] of Object.entries(SUGAR)) {
    await press(chart.locator(`label:has(input[value="${kind}"])`).first());
    await expect(chart.locator(`input[value="${kind}"]`)).toBeChecked();
    const scale = chart.locator('.nc-seg').locator('visible=true');
    await expect(scale).toHaveCount(ranges.length);
    for (const [i, [number, band]] of ranges.entries()) {
      await expect(scale.nth(i), `${kind} ${band}`).toHaveText(new RegExp(number.replace('.', '\\.')));
      await press(scale.nth(i));
      await expect(chart.locator('.nc-row[data-on]'), `${kind} ${number}`).toHaveAttribute('data-band', band);
      /* in the row itself on a laptop, under the answer on a phone */
      const call = chart.locator(`:is(.nc-row[data-on], [data-nc-form]) a[href="tel:${practice.emergency.general}"]`).locator('visible=true');
      if (band === 'veryHigh' || band === 'low') await expect(call.first()).toBeVisible();
      else await expect(call).toHaveCount(0);
    }
  }
});

test('a question is looked up in everyday words', async ({ page }) => {
  await open(page, at('questions'));
  const box = page.locator('#ask-box'), said = page.locator('[data-ask-said]'), found = page.locator('[data-ask-found]');
  await box.fill('fees');
  await expect(page.locator('[data-ask-count]')).toBeVisible();
  await expect(said).toContainText(/\d/);
  const first = found.locator('a.va-q-go').first();
  await expect(first).toBeVisible();
  await expect(first).toHaveAttribute('href', `${at('visit')}#fees`);

  await test.step('danger first gets the number to call', async () => {
    await box.fill('chest pain');
    await expect(found.locator('a.pc-call[href="tel:112"]')).toBeVisible();
  });
  await test.step('what is not here goes to the clinic with the words typed', async () => {
    await box.fill('helicopter landing');
    const ask = page.locator('main [data-ask-wa="true"]').locator('visible=true').first();
    await press(ask);
    const both = page.locator('#sf-reach-whatsapp[open] a.sf-reach-row');
    await expect(both).toHaveCount(CHATS.length);
    for (const [i, number] of CHATS.entries()) await expect(both.nth(i)).toHaveAttribute('href', new RegExp(`^https://wa\\.me/${number}\\?text=.*helicopter`));
    await page.keyboard.press('Escape');
    await expect(both).toHaveCount(0);
  });
  await test.step('nothing typed is kept in the address', async () => { expect(path(page)).toBe(at('questions')); });
  await press(page.locator('[data-ask-clear]'));
  await expect(box).toHaveValue('');
  await expect(page.locator('[data-ask-count]')).toBeHidden();
});

/* ---------- on paper ---------- */

/** The words of a part that something else is printed over. On paper a shadow that is a picture becomes a white box. */
function covered(part: Element): string[] {
  const out: string[] = [];
  const shown = (e: Element): boolean => e.checkVisibility();
  const things = [...document.querySelectorAll('main *')].filter((e) => shown(e) && (e.tagName === 'IMG' || /url\(/.test(getComputedStyle(e).backgroundImage)));
  const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode, own = text.parentElement!;
    if (!text.textContent!.trim() || !shown(own) || own.getBoundingClientRect().width < 2) continue;   // (a title for screen readers only is not printed)
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const by = things.find((t) => { const b = t.getBoundingClientRect(); return !t.contains(own) && b.right > r.left + 1 && b.left < r.right - 1 && b.bottom > r.top + 4 && b.top < r.bottom - 4; });
      if (by) { out.push(`"${text.textContent!.trim().slice(0, 40)}" under .${by.className}`); break; }
    }
  }
  return out;
}

test('the driver’s card can be printed', async ({ page }) => {
  await open(page, at('visit'));
  await page.emulateMedia({ media: 'print' });
  const card = page.locator('.dc');
  await expect(card.locator('.dc-name')).toHaveText(practice.clinic.name.hi);
  await expect(card.locator('.dc-addr')).toHaveText(practice.clinic.address.line1.hi);
  await expect(card.locator('.dc-steps li')).toHaveCount(2);
  for (const line of await card.locator('p, li').all()) if (await line.innerText()) await expect(line).toBeVisible();
  expect(await card.evaluate(covered)).toEqual([]);
});

test('the list of tests can be printed', async ({ page }) => {
  await open(page, at('checkUps'));
  const list = page.locator('.tl-paper');
  await expect(list).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  const lines = await list.locator('.tl-line').all();
  expect(lines.length).toBeGreaterThan(10);
  for (const line of lines) await expect(line).toBeVisible();
  expect(await list.evaluate(covered)).toEqual([]);
});

test('the emergency page prints as a sheet for the fridge: one page, and nothing else of the site', async ({ page, browserName }) => {
  await open(page, at('emergency'));
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printed = 'yes'; }; });
  await press(page.locator('[data-em-print]'));
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.em-paper .em-p b')).toHaveText([practice.emergency.general, practice.emergency.ambulance, practice.emergency.pregnancyTransport]);
  await expect(page.locator('header.sf-head, .sf-foot, .em-bar, .em-chart, .em-plate').locator('visible=true')).toHaveCount(0);
  if (browserName !== 'chromium') return;      // the only one that can write the pages to a file
  for (const path of [at('emergency'), at('emergency', 'hinglish'), at('emergency', 'hi')]) {
    await open(page, path);
    const file = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect(file.match(/\/Type\s*\/Page\b(?!s)/g), path).toHaveLength(1);
  }
});

test('on paper, no page carries the bar, the footer or a word too light to read', async ({ page }) => {
  test.slow();
  for (const key of ['home', 'doctors', 'visit', 'checkUps', 'questions', 'emergency', 'privacy']) {
    await open(page, at(key));
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.sf-bar, .sf-foot').locator('visible=true'), key).toHaveCount(0);
    if (key === 'emergency') continue;       // its sheet keeps the numbers in red; it has its own journey above
    const light = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && getComputedStyle(e).color !== 'rgb(21, 34, 43)').map((e) => e.className));
    expect(light, key).toEqual([]);
    await page.emulateMedia({ media: null });
  }
});

/* ---------- with JavaScript switched off ---------- */

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('every page can be read', async ({ page }) => {
    test.slow();
    for (const key of PAGES) {
      await page.goto(at(key));
      await expect(page.locator('h1'), key).toBeVisible();
      for (const h of await page.locator('main h2:not(.va-sr)').all()) {
        if (await h.isVisible()) await expect(h, `${key}: ${await h.textContent()}`).toHaveCSS('opacity', '1');
      }
    }
  });

  for (const [width, height] of [[1210, 880], [1440, 900]] as const) {
    test(`on Home every label still points into its own organ, at ${width} × ${height}`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'on a phone the labels are plain lists');
      await page.setViewportSize({ width, height });
      await page.goto(at('home'));
      const labels = await page.locator('.hb-l').evaluateAll((all) => all.map((l) => {
        const dot = l.querySelector('.hb-dot')!.getBoundingClientRect(), chip = l.querySelector('.hb-chip')!, x = dot.x + dot.width / 2, y = dot.y + dot.height / 2;
        const organs = (chip as HTMLElement).dataset.organs!.split(' ');
        return { name: chip.textContent!.trim(), organs, inside: organs.some((o) => { const r = document.querySelector(`.hb-band .bf-hit[data-organ="${o}"]`)!.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top && y < r.bottom; }) };
      }));
      expect(labels.length).toBeGreaterThan(8);
      expect(labels.filter((l) => !l.inside)).toEqual([]);
      const foot = await page.evaluate(() => document.querySelector('.hb-band')!.getBoundingClientRect().bottom - Math.max(...[...document.querySelectorAll('.hb-band .hb-chip')].map((c) => c.getBoundingClientRect().bottom)));
      expect(foot, 'the last choice stands inside the section').toBeGreaterThan(40);
    });
  }
  test('the menu opens and leads on', async ({ page }) => {
    await page.goto(at('home'));
    await page.locator('[data-sf-menu-open]').click();
    const sheet = page.locator('[data-sf-sheet]');
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(700);   // it slides in, and without scripts the browser cannot tell us when it stands
    await sheet.locator('summary').first().click();
    await expect(sheet.locator(`a[href="${at('care:diabetes')}"]`)).toBeVisible();
    await sheet.locator(`a[href="${at('questions')}"]`).click();
    await expect(page).toHaveURL(at('questions'));
  });

  test('the header keeps a ground of its own over the page', async ({ page }) => {
    test.skip(page.viewportSize()!.width < 700, 'on a phone the header stays at the top of the page');
    await page.goto(at('doctors'));
    await page.mouse.wheel(0, 1200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(600);
    const plate = page.locator('.sf-head-plate--paper');
    await expect(plate).toHaveCSS('opacity', '1');
    expect(await plate.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/, 0\)$|transparent/);
    expect((await plate.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  });

  test('the hours are there and the rows open', async ({ page }) => {
    await page.goto(at('visit'));
    await expect(page.locator('#timings .wk-days > li, .wk-days > li').first()).toBeVisible();
    expect(await page.locator('.wk-sit').count()).toBeGreaterThan(10);
    await page.goto(at('home'));
    const row = page.locator('main details').filter({ has: page.locator('summary') }).first();
    const answer = row.locator(':scope > :not(summary)').first();
    if (await row.getAttribute('open') === null) {
      await expect(answer).toBeHidden();
      await row.locator('summary').click();
    }
    await expect(answer).toBeVisible();
  });

  test('Book says how to call', async ({ page }) => {
    await page.goto(at('home'));
    await page.locator(`a[href="${at('book')}"]`).locator('visible=true').first().click();
    for (const address of [at('book'), at('myBooking')]) {
      if (address !== at('book')) await page.goto(address);
      await expect(page).toHaveURL(address);
      for (const to of PHONES) await expect(page.locator(`main a[href="tel:${to}"]`).first()).toBeVisible();
      await expect(page.locator('main input')).toHaveCount(0);
    }
  });
});

/* ---------- motion ---------- */

test.describe('when the device asks for less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const key of ['home', 'door:general', 'doctor:physician', 'visit', 'library', 'checkUps', 'emergency']) {
    test(`${at(key)} stands still and shows everything`, async ({ page }) => {
      await open(page, at(key));
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce');
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      const step = page.viewportSize()!.height;
      for (let y = 0; y < height; y += step) {
        await page.evaluate((to) => window.scrollTo(0, to), y);
        await page.waitForTimeout(120);
        const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.timeline instanceof DocumentTimeline && a.effect!.getComputedTiming().endTime! as number > 1000)
          .map((a) => `${(a as CSSAnimation).animationName ?? 'transition'} on .${((a.effect as KeyframeEffect).target as Element | null)?.className}`));
        expect(moving, `at ${y}`).toEqual([]);
        const pale = await page.locator('main :is(h1, h2, h3)').evaluateAll((all, see) => {
          const seen = new Function(`return ${see}`)() as (e: Element) => number;
          return all.filter((h) => { const r = h.getBoundingClientRect(); return h.checkVisibility() && r.top > 0 && r.bottom < innerHeight && seen(h) < 0.9; }).map((h) => h.textContent!.trim().slice(0, 40));
        }, seenThrough.toString());
        expect(pale, `at ${y}`).toEqual([]);
      }
    });
  }
});

test.describe('on a strong laptop', () => {
  /* the site draws its fullest version only on a computer with more than four cores and 4 GB: this one says it is one */
  test.beforeEach(({ page, isMobile, browserName }) => {
    test.skip(isMobile, 'laptops only');
    test.skip(browserName === 'firefox', 'Firefox can\'t tie a movement to the scroll yet: Home keeps its plain layout there');
    return page.addInitScript(() => { for (const what of ['hardwareConcurrency', 'deviceMemory']) Object.defineProperty(navigator, what, { get: () => 8 }); });
  });

  for (const [width, height] of [[1920, 1080], [1440, 900], [1210, 880]] as const) {
    test(`the figure on Home opens close in its case, then draws back to its full height, at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, at('home'));
      await expect(page.locator('.hb')).toHaveAttribute('data-mode', 'stage');
      /* the ground is one plate, opened by a cut-out: its edges, the rim and the figure belong together */
      const first = await page.evaluate(() => {
        const box = (s: string): DOMRect => document.querySelector(s)!.getBoundingClientRect();
        const plate = document.querySelector('.hb-plate')!, all = plate.getBoundingClientRect();
        const cut = /inset\(([\d.]+)px ([\d.]+)px ([\d.]+)px ([\d.]+)px/.exec(getComputedStyle(plate).clipPath)!.slice(1).map(Number);
        const rim = box('.hb-pl-rim'), fig = box('.hb-band [data-bf]'), look = getComputedStyle(document.querySelector('.hb-band .bf-heart')!);
        return { ground: [cut[0]!, all.width - cut[1]!, all.height - cut[2]!, cut[3]!].map(Math.round), rim: [rim.top, rim.right, rim.bottom, rim.left].map(Math.round), left: innerHeight - rim.bottom, foot: fig.bottom - rim.bottom, over: fig.top - rim.top, tall: fig.height, heart: Number(look.opacity) };
      });
      expect(first.ground.map((n, i) => Math.abs(n - first.rim[i]!)).filter((d) => d > 1), `ground ${first.ground.join()} and rim ${first.rim.join()}`).toEqual([]);
      expect(first.left, 'air under the case').toBeLessThan(80);
      /* the hero's view: the whole head inside the arch, and the case filled down to its foot by a figure half as tall again, its heart alight */
      expect(first.over, 'air over the head').toBeGreaterThan(0);
      expect(first.foot, 'the figure runs on below the case').toBeGreaterThan(100);
      expect(first.heart, 'the heart is alight').toBeGreaterThan(0.9);
      /* scrolled into the band, the very same figure stands there whole, about two thirds as large, and its heart rests */
      await page.evaluate(() => window.scrollTo({ top: innerHeight, behavior: 'instant' }));
      const now = () => page.evaluate(() => {
        const f = document.querySelector('.hb-band [data-bf]')!.getBoundingClientRect();
        return { tall: f.height, foot: innerHeight - f.bottom, heart: Number(getComputedStyle(document.querySelector('.hb-band .bf-heart')!).opacity) };
      });
      await expect.poll(async () => first.tall / (await now()).tall, 'how far it draws back').toBeGreaterThan(1.45);
      const last = await now();
      expect(first.tall / last.tall, 'how far it draws back').toBeLessThan(1.65);
      expect(last.tall / height, 'it still stands tall').toBeGreaterThan(0.66);
      expect(last.foot, 'the whole figure is in sight').toBeGreaterThan(-1);
      expect(last.heart, 'the heart rests').toBeLessThan(0.05);
    });
  }
});

test('a doctor’s row in the hero lands on that doctor’s whole card, picture and Book together', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 393, height: 660 } : { width: 1210, height: 880 });
  for (const role of ['gynaecologist', 'physician']) {
    await open(page, at('home'));
    const row = page.locator(`.hb-doc--${role}`).locator('visible=true').first();
    await (isMobile ? row.tap() : row.click());
    await expect(page.locator(`#dc-${role}-name`)).toBeFocused();
    const card = page.locator('.dc-card').filter({ has: page.locator(`#dc-${role}-name`) });
    await expect(card.locator('.dc-scene')).toBeInViewport({ ratio: 0.99 });
    await expect(card.locator('.dc-book')).toBeInViewport({ ratio: 0.99 });
    const bar = await page.locator('.dc-scene').first().evaluate(() => { const h = document.elementsFromPoint(innerWidth / 2, 4).find((e) => getComputedStyle(e).position === 'fixed'); return h ? h.getBoundingClientRect().bottom : 0; });
    await expect.poll(async () => (await card.boundingBox())!.y, 'the card starts below the bar').toBeGreaterThanOrEqual(bar);
  }
});

test('a fast flick down Home passes no section unseen', async ({ page, browserName }) => {
  test.slow(browserName === 'webkit', 'without a graphics card this engine draws a frame of Home slowly');
  await open(page, at('home'));
  const names = ['hb-h2', 'dc-title', 'tm-title', 'hv-title', 'hu-title', 'hq-title'];
  const { got, pale, ended } = await page.evaluate(async ({ ids, see }) => {
    const seen = new Function(`return ${see}`)() as (e: Element) => number;
    const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done));
    const parts = ids.map((id) => document.getElementById(id)!.closest('section') ?? document.getElementById(id)!.parentElement!);
    const got = ids.map(() => 0), pale: string[] = [];
    const atEnd = (): boolean => scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    /* each flick starts at 8,000 px a second and slows down as a page does; a frame is a sixtieth of a second on any computer */
    for (let flick = 0; flick < 40 && !atEnd(); flick += 1) {
      for (let step = 8000 / 60; step > 2; step *= 0.95) {
        scrollBy({ top: step, behavior: 'instant' });
        await frame();
        parts.forEach((p, i) => { const r = p.getBoundingClientRect(); if (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) > innerHeight / 3) got[i]! += 1; });
      }
      /* wherever it ends, the headings on the screen can be read within about a second */
      const faint = (): string[] => [...document.querySelectorAll('main h2')].filter((h) => { const r = h.getBoundingClientRect(); return h.checkVisibility() && r.top > 0 && r.bottom < innerHeight && seen(h) < 0.9; }).map((h) => h.textContent!.trim());
      for (const from = performance.now(); faint().length && performance.now() - from < 1200;) await frame();
      pale.push(...faint());
    }
    return { got, pale, ended: atEnd() };
  }, { ids: names, see: seenThrough.toString() });
  expect(ended, 'the flicks reach the end of the page').toBe(true);
  expect(pale, 'headings still not readable a second after a flick').toEqual([]);
  /* a tenth of a second is what an eye needs to take something in */
  expect(names.filter((_n, i) => got[i]! < 6), `frames each section was on the screen: ${got.join()}`).toEqual([]);
});
