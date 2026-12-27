/* What the server hands the booking screens follows the practice's switches: a channel, a doctor or a service that is off is nowhere. */
import { describe, expect, test } from 'vitest';
import { inlineJson } from '../../../src/components/parts/booking/data.ts';
import { siteWords } from './site.ts';

const off = (...names: string[]) => ({ switches: Object.fromEntries(names.map((n) => [n, false])) });

test('both doctors, with their name, field, picture and number', async () => {
  const { doctors, clinic, nameplate, emergency, physicianFrom, forOther, note } = await siteWords();
  expect(doctors.map((d) => [d.role, d.full.replace(/\u00A0/g, ' '), d.short.replace(/\u00A0/g, ' '), d.bookable])).toEqual([['physician', 'Dr. Arjun Mehta', 'Dr. Arjun', true], ['gynaecologist', 'Dr. Meera Mehta', 'Dr. Meera', true]]);
  for (const d of doctors) {
    expect(d.specialty).toBeTruthy();
    expect(d.years).toMatch(/^\d+ years in practice$/);
    /* until photographs come, a piece of the doctor's own desk fills the frame, with the engraved nameplate in front of it */
    expect(d.scene.things.length).toBeGreaterThanOrEqual(3);
    for (const p of [d.scene.room, d.scene.light, ...d.scene.things]) { expect(p.avif).toMatch(/\.avif/); expect(p.src).toMatch(/\.(webp|jpg|png)/); expect(p.at).toMatch(/^left:-?[\d.]+em;top:-?[\d.]+em;width:[\d.]+em;height:[\d.]+em$/); }
    expect(d.call).toMatchObject({ kind: 'call', href: 'tel:+915224701928' });
  }
  expect(clinic).toMatchObject({ name: 'Sukhada Clinic', city: 'Lucknow' });
  expect(nameplate.src).toBeTruthy();
  expect(emergency).toMatchObject({ number: '112', href: 'tel:112' });
  expect(physicianFrom).toBeGreaterThan(0);
  expect([forOther, note]).toEqual([true, true]);
});

test('the paths and the language of each edition', async () => {
  const [en, hi, hinglish] = await Promise.all([siteWords('en'), siteWords('hi'), siteWords('hinglish')]);
  expect([en.paths.book, hi.paths.book, hinglish.paths.book]).toEqual(['/book', '/hi/book', '/hinglish/book']);
  expect([en.language, hi.language, hinglish.language]).toEqual(['en', 'hi', 'hi-Latn']);
  expect(hi.paths.confirmed).toBe('/hi/book/confirmed');
});

test('a follow-up without a fee is told while booking, in the practice’s own words; not while fees are switched off', async () => {
  const said = async (lang: 'en' | 'hi'): Promise<string> => (await siteWords(lang)).w.followUp!.replace(/\u2060/g, '').replace(/\u00A0/g, ' ');
  expect(await said('en')).toContain('follow-up within 7 days');
  expect(await said('hi')).toContain('7 दिन');
  expect((await siteWords('en', off('fees'))).w.followUp).toBe('');
});

describe('switched off', () => {
  test('calls: WhatsApp takes the phone’s place beside each doctor', async () => {
    const d = await siteWords('en', off('call'));
    expect(d.phone).toBeNull();
    expect(d.doctors[1]!.call).toMatchObject({ kind: 'whatsapp', href: expect.stringMatching(/^https:\/\/wa\.me\/\d+\?text=/) as string });
  });
  test('calls and WhatsApp: neither is offered anywhere', async () => {
    const d = await siteWords('en', off('call', 'whatsapp'));
    expect([d.phone, d.whatsapp, ...d.doctors.map((x) => x.call)]).toEqual([null, null, null, null]);
  });
  test('children: the physician has no youngest age to name', async () => {
    expect((await siteWords('en', off('children'))).physicianFrom).toBeNull();
  });
  test('one doctor: only the other one’s name, everyday words and check-ups stand', async () => {
    const d = await siteWords('en', off('show.gynaecologist'));
    expect(d.doctors.map((x) => x.role)).toEqual(['physician']);
    expect(d.chips.length).toBeGreaterThan(0);
    expect(d.chips.every((c) => c.role === 'physician')).toBe(true);
    expect(Object.values(d.checkups).every((c) => c.doctor === 'physician')).toBe(true);
  });
  test('a note, and booking for someone else', async () => {
    const d = await siteWords('en', off('booking.note', 'booking.forOther'));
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
