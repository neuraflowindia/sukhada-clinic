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
  'booking.physician': { code: /doctor=physician|data-book="physician"/, said: /\bBook with Dr\. Arjun/ },
  'booking.gynaecologist': { code: /doctor=gynaecologist|data-book="gynaecologist"/, said: /\bBook with Dr\. Meera/ },
  'booking.forOther': { code: /for=other|data-book-for/ },
  'booking.note': { code: /[?&]checkup=/ },
  // "Can I see the doctor by video? No." stays
  video: { said: /video (?:visit|call|consult)|(?<!Can I see the doctor )by video/i },
  // a share link has no number, and people may still ask whether they can send their reports there
  whatsapp: { code: /wa\.me\/91/, said: /WhatsApp us|WhatsApp to book|(?:phone|call|email|online),? (?:and|or|on)(?: on)? WhatsApp|on WhatsApp or/i },
  call: { code: /tel:\+91522/, said: /0522 ?\d|\bby phone\b|Call to book|\bcall or WhatsApp/i },
  email: { code: /mailto:/, said: /[\w.]+@[\w.]+\.in\b/ },
  'msg.reminder': { said: /remind you/i },
  'show.physician': { code: /href="[^"]*\/(?:doctors\/physician|internal-medicine)\b/, said: /Arjun|diabetologist/ },
  'show.gynaecologist': { code: /href="[^"]*\/(?:doctors\/gynaecologist|womens-health)\b/, said: /Meera|obstetrician/i },
  children: { said: /children from|from 12 years/i },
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
  pharmacy: { said: /chemist (?:counter|on)/i },
  reviews: { said: /Google reviews|on Google/i },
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
  const open = state({ switches }), wrong = new Set<string>();
  const drawn = await Promise.all(list.map((p) => open(inLang(p, lang))));
  expect(drawn[0], 'Home').toMatchObject({ path: inLang('/', lang), status: 200 });
  const good = drawn.filter((p) => p.status === 200 || p.status === 404);
  for (const page of drawn) if (!good.includes(page)) wrong.add(`${page.path} answers ${page.status}`);

  for (const page of good) {
    // the not-found page offers its own address in the other languages
    const own = (tag: string, href: string) => (page.status === 404 && same(href.split('#')[0]!) === same(page.path) ? '' : tag);
    const code = markup(page.html).replace(/<a\b[^>]*?\shref="([^"]*)"[^>]*>/g, own), said = words(page.html);
    const hole = near(said, /\{[a-z][\w.]*\}|\bundefined\b|\bNaN\b|\[object/);
    if (hole) wrong.add(`${page.path}: "${hole}"`);
    for (const key of Object.keys(switches).filter((k) => !switches[k] && GONE[k])) {
      const inCode = GONE[key]!.code && near(code, GONE[key]!.code!), inWords = lang === 'en' && GONE[key]!.said && near(said, GONE[key]!.said!);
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
    else if (place && to.status === 200 && !new RegExp(`\\sid="(?:cs-)?${place}"`).test(to.html)) wrong.add(`${page.path} links ${href}: no such place on that page`);
  }
  return [...wrong];
}
const LONG = { timeout: 240_000 };
const listFor = (keys: string[]) => (keys.some((k) => /^(library|show\.)/.test(k)) ? pages : short);

test('as it opens: nothing is broken, in each language', LONG, async () => {
  for (const lang of ['en', 'hinglish', 'hi'] as const) expect(await faults({}, pages, lang), lang).toEqual([]);
});

/* switches that touch nothing of each other are turned together: one walk through the site proves them all */
describe('turned off', () => {
  test.each([
    ['booking'], ['whatsapp'], ['call'], ['email', 'homeCollection', 'reports.sent'], ['library'], ['show.physician'], ['show.gynaecologist'], ['packages'], ['vaccines', 'video'], ['fees'],
    ['booking.physician', 'video.gynaecologist', 'children', 'deliveries', 'night', 'tour'],
    ['booking.gynaecologist', 'video.physician', 'homeVisits', 'pregnancyCosts', 'textSize', 'certificates'],
    ['booking.forOther', 'booking.note', 'payment.atClinic', 'openNow', 'ultrasound', 'reviews', 'lang.hinglish'],
    ['numberCheck', 'unplanned', 'pharmacy', 'reviews.quotes', 'finder', 'enquiry', 'msg.email', 'msg.reminder', 'lang.hindi'],
    // together they leave another way, another title or an empty place
    ['booking', 'call'], ['booking', 'whatsapp'], ['booking', 'call', 'whatsapp'], ['booking', 'call', 'whatsapp', 'email'], ['packages', 'vaccines', 'homeCollection'],
    ['fees', 'booking', 'video'], ['show.physician', 'booking', 'fees'], ['show.gynaecologist', 'booking', 'call', 'library'], ['unplanned', 'deliveries', 'pregnancyCosts', 'ultrasound'],
  ].map((keys) => [keys.join(', '), keys] as const))('%s', LONG, async (_, keys) => expect(await faults(off(...keys), listFor(keys))).toEqual([]));

  test.each([0, 1])('every second problem (%d): no link leads to one', LONG, async (half) => {
    const care = site.care.pages.filter((_, i) => i % 2 === half), s = off(...care.map((p) => p.switchKey));
    expect(await faults(s, short)).toEqual([]);
    const open = state({ switches: s }), gone = new Set(care.map((p) => p.path));
    for (const page of await Promise.all(short.map(open))) expect(links(page.html).filter((l) => gone.has(l)), page.path).toEqual([]);
  });

  test('everything at once: still whole pages, in each language', LONG, async () => {
    const all = off(...Object.keys(site.dev.defaults).filter((k) => k !== 'show.physician'));
    expect(await faults(all, short)).toEqual([]);
    for (const lang of ['hinglish', 'hi'] as const) expect(await faults({ ...all, 'lang.hinglish': true, 'lang.hindi': true }, short, lang), lang).toEqual([]);
  });
  test.each(['hinglish', 'hi'] as const)('in %s: no booking and no phone, or one doctor', LONG, async (lang) => {
    for (const s of [off('booking', 'call', 'whatsapp'), off('show.physician'), off('show.gynaecologist')]) expect(await faults(s, short, lang), JSON.stringify(s)).toEqual([]);
  });
});
test('turned on: paying online, messages, sounds', LONG, async () => expect(await faults({ payment: true, 'msg.whatsapp': true, 'msg.sms': true, sound: true }, short)).toEqual([]));
