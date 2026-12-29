/* What the server hands the booking screens follows the practice's switches: a channel, a doctor or a service that is off is nowhere. */
import { describe, expect, test } from 'vitest';
import { inlineJson } from '../../../src/components/parts/booking/data.ts';
import { siteWords } from './site.ts';

/** the practice has no check-ups with a price; here they are on, to see that they follow the doctor and the note */
const CHECKUPS = { packages: true, testPrices: true, 'booking.note': true };
const off = (...names: string[]) => ({ switches: Object.fromEntries(names.map((n) => [n, false])) });

test('both doctors, with their name, field, picture and number', async () => {
  const { doctors, clinic, nameplate, emergency, forOther, note } = await siteWords();
  expect(doctors.map((d) => [d.role, d.full.replace(/\u00A0/g, ' '), d.short.replace(/\u00A0/g, ' '), d.bookable])).toEqual([['physician', 'Dr. Sanjay Gupta', 'Dr. Sanjay', true], ['gynaecologist', 'Dr. Parul Gupta', 'Dr. Parul', true]]);
  for (const d of doctors) {
    expect(d.specialty).toBeTruthy();
    expect(d.years).toBe('34 years in practice');
    /* a piece of the doctor's own desk fills the frame, the photograph in its middle over the engraved nameplate */
    expect(d.scene.things.length).toBeGreaterThanOrEqual(2);
    expect(d.face!.src).toContain(`/portraits/${d.role}-face.`);
    expect(d.fee).toBe('₹1,000');
    for (const p of [d.scene.room, d.scene.light, ...d.scene.things]) { expect(p.avif).toMatch(/\.avif/); expect(p.src).toMatch(/\.(webp|jpg|png)/); expect(p.at).toMatch(/^left:-?[\d.]+em;top:-?[\d.]+em;width:[\d.]+em;height:[\d.]+em$/); }
  }
  expect([clinic.name.replace(/\u00A0/g, ' '), clinic.city]).toEqual(['R. K. Medical Centre', 'Lucknow']);
  expect(nameplate.src).toBeTruthy();
  expect(emergency).toMatchObject({ number: '112', href: 'tel:112' });
  expect([forOther, note]).toEqual([true, false]);
});

test('the paths and the language of each edition', async () => {
  const [en, hi, hinglish] = await Promise.all([siteWords('en'), siteWords('hi'), siteWords('hinglish')]);
  expect([en.paths.book, hi.paths.book, hinglish.paths.book]).toEqual(['/book', '/hi/book', '/hinglish/book']);
  expect([en.language, hi.language, hinglish.language]).toEqual(['en', 'hi', 'hi-Latn']);
  expect(hi.paths.confirmed).toBe('/hi/book/confirmed');
});

test('each doctor’s own number: beside the name before one is chosen, alone afterwards; WhatsApp asks for that doctor', async () => {
  const plain = (text: string): string => text.replace(/\u00A0/g, ' ');
  const said = (await siteWords()).doctors.map((d) => [d.call?.href, d.phone!.href, plain(d.phone!.label), plain(d.phone!.named), d.whatsapp!.href.split('?')[0]]);
  expect(said).toEqual([
    ['tel:+919415049410', 'tel:+919415049410', 'Call 94150 49410', 'Dr. Sanjay 94150 49410', 'https://wa.me/919415049410'],
    ['tel:+919838655095', 'tel:+919838655095', 'Call 98386 55095', 'Dr. Parul 98386 55095', 'https://wa.me/919838655095'],
  ]);
});

test.each(['en', 'hinglish', 'hi'] as const)('no word about video leaves the server while no doctor offers it (%s); with it on, the words are there', async (lang) => {
  const about = (d: { w: Record<string, string> }): string[] => Object.entries(d.w).filter((e) => /video|वीडियो/i.test(e.join(' '))).map(([k]) => k);
  const d = await siteWords(lang);
  expect(about(d)).toEqual([]);
  expect(d.doctors.map((x) => x.video)).toEqual([false, false]);
  const on = await siteWords(lang, { switches: { video: true, 'video.physician': true, 'video.gynaecologist': true } });
  expect(about(on).length).toBeGreaterThan(5);
  expect(on.doctors.map((x) => x.video)).toEqual([true, true]);
});

describe('switched off', () => {
  test('calls: WhatsApp takes the phone’s place beside each doctor', async () => {
    const d = await siteWords('en', off('call'));
    expect(d.doctors.map((x) => x.phone)).toEqual([null, null]);
    expect(d.doctors[1]!.call).toMatchObject({ kind: 'whatsapp', href: expect.stringMatching(/^https:\/\/wa\.me\/919838655095\?text=/) as string });
  });
  test('calls and WhatsApp: neither is offered anywhere', async () => {
    const d = await siteWords('en', off('call', 'whatsapp'));
    expect([d.whatsapp, ...d.doctors.flatMap((x) => [x.call, x.phone, x.whatsapp])]).toEqual([null, null, null, null, null, null, null]);
  });
  test('one doctor: only the other one’s name, everyday words and check-ups stand', async () => {
    const d = await siteWords('en', { switches: { ...CHECKUPS, 'show.gynaecologist': false } });
    expect(Object.keys(d.checkups).length).toBeGreaterThan(0);
    expect(d.doctors.map((x) => x.role)).toEqual(['physician']);
    expect(d.chips.length).toBeGreaterThan(0);
    expect(d.chips.every((c) => c.role === 'physician')).toBe(true);
    expect(Object.values(d.checkups).every((c) => c.doctor === 'physician')).toBe(true);
  });
  test('a note, and booking for someone else', async () => {
    const d = await siteWords('en', { switches: { ...CHECKUPS, 'booking.note': false, 'booking.forOther': false } });
    expect([d.note, d.forOther, d.checkups]).toEqual([false, false, {}]);
  });
});

test('an everyday word stands once, though it leads from two doors', async () => {
  const ids = (await siteWords()).chips.map((c) => c.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('words only the pages draw are not sent to the browser, and no {value} of the site is left open', async () => {
  const { w } = await siteWords();
  expect(Object.keys(w).filter((k) => /^page\.|^my\.meta/.test(k))).toEqual([]);
  expect(w['state.findTime']).toBe('Call or WhatsApp us, and we will find you a time.');
});

test('nothing in the words can end the script they stand in', async () => {
  const d = await siteWords();
  const text = inlineJson({ ...d, w: { ...d.w, close: '</script><b>' } });
  expect(text).not.toContain('<');
  expect((JSON.parse(text) as typeof d).w.close).toBe('</script><b>');
});
