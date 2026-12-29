/* The control room's promise, on the drawn pages: a thing that is switched off leaves no link, no button and no line behind,
   and every link that stays leads somewhere. Each switch by itself, the pairs that touch each other, and everything off. */
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { allPages } from '../../../src/lib/routes.ts';
import type { SiteState } from '../../../src/lib/site-state.ts';
import { inLang, off, siteAt } from '../helpers.ts';
import { links, markup, start, state, words, type Page } from './site.ts';

let stop: () => Promise<void>, site: SiteState, pages: string[], short: string[];
beforeAll(async () => {
  stop = await start();
  site = await siteAt('/');
  pages = [...allPages(site).map((p) => p.englishPath), '/not-a-page'];
  // two articles stand for all six wherever the library itself is not what is turned
  const some = ['/health-library/fasting-with-diabetes', '/health-library/iron-and-tiredness'];
  short = pages.filter((p) => !p.startsWith('/health-library/') || some.includes(p));
}, 120_000);
afterAll(() => stop());

/** What nobody may find once the switch is off: in the page's code, and in its words (English pages). */
const GONE: Record<string, { code?: RegExp; said?: RegExp }> = {
  booking: { code: /href="[^"]*\/(?:book|my-booking)\b|data-book\b/, said: /(?<!How do I )\bBook (?:a visit|with|online|this)|Book a visit online|My booking|Choose a time to book/ },
  'booking.physician': { code: /doctor=physician|data-book="physician"/, said: /\bBook with Dr\. Sanjay/ },
  'booking.gynaecologist': { code: /doctor=gynaecologist|data-book="gynaecologist"/, said: /\bBook with Dr\. Parul/ },
  'booking.forOther': { code: /for=other|data-book-for/ },
  'booking.note': { code: /[?&]checkup=/ },
  video: { said: /video (?:visit|call|consult)|\bby video\b/i },
  // a share link has no number, and people may still ask whether they can send their reports there
  whatsapp: { code: /wa\.me\/91|\/visit#whatsapp\b/, said: /WhatsApp us|WhatsApp to book|(?:phone|call|email|online),? (?:and|or|on)(?: on)? WhatsApp|on WhatsApp or/i },
  // each doctor has a phone of their own; on a page for both, the button leads to Visit us, which asks which doctor
  call: { code: /tel:\+91|\/visit#call\b/, said: /\b(?:94150|98386) ?\d|\bby phone\b|Call to book|\bcall or WhatsApp/i },
  email: { code: /mailto:/, said: /[\w.]+@[\w.]+\.(?:in|com)\b/ },
  'msg.reminder': { said: /remind you/i },
  'show.physician': { code: /href="[^"]*\/(?:doctors\/physician|internal-medicine)\b/, said: /Sanjay|diabetologist/ },
  'show.gynaecologist': { code: /href="[^"]*\/(?:doctors\/gynaecologist|womens-health)\b/, said: /Parul|obstetrician/i },
  homeVisits: { said: /home visit|visit you at home/i },
  numberCheck: { said: /Your number/ },
  deliveries: { said: /Where your baby is born|Deliveries at /i },
  pregnancyCosts: { said: /What it costs/ },
  ultrasound: { said: /PNDT/ },
  unplanned: { code: /unplanned/, said: /unplanned|abortion/i },
  packages: { code: /check-ups#(?:well|diabetes|women|older-parent)\b/ },
  homeCollection: { said: /sample at home|collected at home|home sample/i },
  // the advice on Women's health stays true whoever gives the vaccine; what may not stay is an offer to give it here
  vaccines: { code: /check-ups#vaccines/, said: /HPV vaccine(?! Protects)|vaccines? here/i },
  // a photograph of the room is described as it is
  pharmacy: { said: /pharmacy inside|\ba pharmacy/i },
  reviews: { code: /class="[^"]*\bhr-row\b/, said: /What patients say|Google reviews|on Google/i },
  library: { code: /href="[^"]*\/health-library/, said: /Health library/i },
  tour: { said: /Inside the clinic/ },
  fees: { said: /₹(?!2 coin)/ },
  openNow: { said: /Open now|Closed now/ },
  night: { said: /\bNight\b/ },
  textSize: { said: /Text size/ },
  sound: { said: /\bSounds?\b/ },
  'lang.hinglish': { code: /href="\/hinglish\b/, said: /Hinglish/ },
  'lang.hindi': { code: /href="\/hi(?=[/"#])/ },
};

const same = (path: string) => path.replace(/^\/(?:hinglish|hi)(?=\/|$)/, '') || '/';
/** the first place where it stands, with what is around it */
function near(text: string, what: RegExp): string | null {
  const m = what.exec(text);
  return m && text.slice(Math.max(0, m.index - 50), m.index + m[0].length + 30).replace(/\s+/g, ' ');
}

/** Walks one state of the site and says everything that is wrong with it. */
async function faults(switches: Record<string, boolean>, list: string[], lang: 'en' | 'hinglish' | 'hi' = 'en'): Promise<string[]> {
  const open = state({ switches }), wrong = new Set<string>(), as: Record<string, boolean> = { ...site.dev.defaults, ...switches };
  const drawn = await Promise.all(list.map((p) => open(inLang(p, lang))));
  expect(drawn[0], 'Home').toMatchObject({ path: inLang('/', lang), status: 200 });
  // a section that cannot be drawn ends the page where it stands; it is said once, not again for every link that leads there
  const cut = (p: Page) => !p.html.includes('</html>'), good = drawn.filter((p) => p.status === 200 || p.status === 404);
  for (const page of drawn) if (!good.includes(page)) wrong.add(`${page.path} answers ${page.status}`);
  for (const page of good) if (cut(page)) wrong.add(`${page.path} is not drawn to its end`);

  for (const page of good) {
    // the not-found page offers its own address in the other languages
    const own = (tag: string, href: string) => (page.status === 404 && same(href.split('#')[0]!) === same(page.path) ? '' : tag);
    const code = markup(page.html).replace(/<a\b[^>]*?\shref="([^"]*)"[^>]*>/g, own), said = words(page.html);
    // a doctor answers WhatsApp on the number of the phone: inside a WhatsApp link it is not a number to call
    const toCall = words(page.html.replace(/<a\b[^>]*?\shref="https:\/\/wa\.me\/[\s\S]*?<\/a>/g, ' '));
    const hole = near(said, /\{[a-z][\w.]*\}|\bundefined\b|\bNaN\b|\[object/);
    if (hole) wrong.add(`${page.path}: "${hole}"`);
    for (const key of Object.keys(GONE).filter((k) => !as[k])) {
      const inCode = GONE[key]!.code && near(code, GONE[key]!.code!), inWords = lang === 'en' && GONE[key]!.said && near(key === 'call' ? toCall : said, GONE[key]!.said!);
      if (inCode) wrong.add(`${key} is off, ${page.path}: ${inCode}`);
      if (inWords) wrong.add(`${key} is off, ${page.path}: "${inWords}"`);
    }
  }
  /* every link inside the site: to a page that is there, and to a place that is on it */
  for (const page of good) for (const href of new Set(links(page.html))) {
    if (!/^[/#]/.test(href)) continue;
    const [address = '', place] = href.split('#');
    const path = address.split('?')[0] || page.path;
    if (/\.\w{2,4}$/.test(path)) continue;
    const to: Page = await open(path);
    if (to.status !== 200 && !(page.status === 404 && same(path) === same(page.path))) wrong.add(`${page.path} links ${href}, which answers ${to.status}`);
    else if (place && to.status === 200 && !cut(to) && !new RegExp(`\\sid="(?:cs-)?${place}"`).test(to.html)) wrong.add(`${page.path} links ${href}: no such place on that page`);
  }
  return [...wrong];
}
/** Nothing is wrong; if something is, all of it is said, not only how much. */
async function whole(...walk: Parameters<typeof faults>): Promise<void> {
  const wrong = await faults(...walk);
  expect(wrong.length, `${walk[2] ?? 'en'} ${JSON.stringify(walk[0])}:\n${wrong.join('\n')}\n`).toBe(0);
}
const LONG = { timeout: 240_000 };
const listFor = (keys: string[]) => (keys.some((k) => /^(library|show\.)/.test(k)) ? pages : short);

test('as it opens: nothing is broken, in each language', LONG, async () => {
  for (const lang of ['en', 'hinglish', 'hi'] as const) await whole({}, pages, lang);
});

/* What is off by itself is looked for in every walk of this file, from the first one on.
   Switches that touch nothing of each other are turned together: one walk through the site proves them all */
describe('turned off', () => {
  test('every line of the table above is a switch that is there', () => {
    expect(Object.keys(GONE).filter((k) => !(k in site.dev.defaults))).toEqual([]);
  });
  test.each([
    ['booking'], ['whatsapp'], ['call'], ['email', 'reports.sent'], ['library'], ['show.physician'], ['show.gynaecologist'], ['vaccines'], ['fees'],
    ['booking.physician', 'night', 'tour'],
    ['booking.gynaecologist', 'textSize', 'certificates'],
    ['booking.forOther', 'booking.note', 'payment.atClinic', 'openNow', 'lang.hinglish'],
    ['numberCheck', 'pharmacy', 'reviews', 'finder', 'msg.email', 'msg.reminder', 'lang.hindi'],
    // together they leave another way, another title or an empty place
    ['booking', 'call'], ['booking', 'whatsapp'], ['booking', 'call', 'whatsapp'], ['booking', 'call', 'whatsapp', 'email'],
    ['fees', 'booking'], ['show.physician', 'booking', 'fees'], ['show.gynaecologist', 'booking', 'call', 'library'],
  ].map((keys) => [keys.join(', '), keys] as const))('%s', LONG, async (_, keys) => whole(off(...keys), listFor(keys)));

  test.each([0, 1])('every second problem (%d): no link leads to one', LONG, async (half) => {
    const care = site.care.pages.filter((_, i) => i % 2 === half), s = off(...care.map((p) => p.switchKey));
    await whole(s, short);
    const open = state({ switches: s }), gone = new Set(care.map((p) => p.path));
    for (const page of await Promise.all(short.map(open))) expect(links(page.html).filter((l) => gone.has(l)), page.path).toEqual([]);
  });

  test('everything at once: still whole pages, in each language', LONG, async () => {
    const all = off(...Object.keys(site.dev.defaults).filter((k) => k !== 'show.physician'));
    await whole(all, short);
    for (const lang of ['hinglish', 'hi'] as const) await whole({ ...all, 'lang.hinglish': true, 'lang.hindi': true }, short, lang);
  });
  test.each(['hinglish', 'hi'] as const)('in %s: no booking and no phone, or one doctor', LONG, async (lang) => {
    for (const s of [off('booking', 'call', 'whatsapp'), off('show.physician'), off('show.gynaecologist')]) await whole(s, short, lang);
  });
});
/* What the clinic does not offer today, as it will be when it does. Not here: `video` and `ultrasound`. Their facts
   are not known yet (the doctors' video fees and those lines' words, the scan registration), and without them the
   pages that speak of them are not drawn at all; each joins this list the day its facts are in practice.yaml. */
describe('turned on', () => {
  test.each([
    ['payment', 'msg.whatsapp', 'msg.sms', 'sound'], ['homeVisits', 'unplanned', 'homeCollection'], ['packages', 'testPrices'], ['deliveries', 'pregnancyCosts'],
  ].map((keys) => [keys.join(', '), keys] as const))('%s', LONG, async (_, keys) => {
    for (const k of keys) expect(site.dev.defaults[k], `${k} is off until it is turned on`).toBe(false);
    await whole(Object.fromEntries(keys.map((k) => [k, true])), short);
  });
});
