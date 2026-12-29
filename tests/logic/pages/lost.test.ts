/* The page for a wrong address: three ways on whatever is switched on, each to a page that is there. */
import { afterAll, beforeAll, expect, test } from 'vitest';
import { inLang, off } from '../helpers.ts';
import { start, state } from './site.ts';

let stop: () => Promise<void>;
beforeAll(async () => { stop = await start(); }, 120_000);
afterAll(() => stop());

async function tiles(switches: Record<string, boolean>, lang: 'en' | 'hinglish' | 'hi' = 'en'): Promise<string[]> {
  const page = await state({ switches })(inLang('/not-a-page', lang));
  expect(page.status).toBe(404);
  return [...page.html.matchAll(/<a class="nf-tile" href="([^"]+)"[\s\S]*?<span[^>]*>([^<]+)<\/span>/g)].map((m) => { expect(m[2]).not.toMatch(/\w\.\w/); return m[1]!; });
}

test('home, my booking and booking a visit', async () => {
  expect(await tiles({})).toEqual(['/', '/my-booking', expect.stringMatching(/^\/book/)]);
  expect(await tiles({}, 'hi')).toEqual(['/hi', '/hi/my-booking', expect.stringMatching(/^\/hi\/book/)]);
});
test('without booking: home, calling (or WhatsApp), and the way to the clinic', async () => {
  /* each doctor has a number of their own: Visit us asks which one; with one doctor it is that doctor's */
  expect(await tiles(off('booking'))).toEqual(['/', '/visit#call', '/visit']);
  expect(await tiles(off('booking', 'call'), 'hi')).toEqual(['/hi', '/hi/visit#whatsapp', '/hi/visit']);
  expect(await tiles(off('booking', 'show.physician'))).toEqual(['/', expect.stringMatching(/^tel:\+91/), '/visit']);
});
test('without booking, telephone and WhatsApp: home, the doctors, and the way to the clinic', async () => {
  expect(await tiles(off('booking', 'call', 'whatsapp'))).toEqual(['/', '/doctors', '/visit']);
  expect(await tiles(off('booking', 'call', 'whatsapp', 'show.gynaecologist'))).toHaveLength(3);
});

async function rest(switches: Record<string, boolean>, lang: 'en' | 'hi' = 'en') {
  const { html } = await state({ switches })(inLang('/not-a-page', lang));
  const topics = /<nav class="nf-topics"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';
  const hrefs = (part: string) => [...part.matchAll(/<a\b[^>]*? href="([^"]+)"/g)].map((m) => m[1]!);
  return { topics: hrefs(topics), safe: /<p class="nf-safe">([\s\S]*?)<\/p>/.exec(html)?.[1], numbers: hrefs(/<ul class="nf-call"[\s\S]*?<\/ul>/.exec(html)?.[0] ?? '') };
}

test('four topics: what an old link most likely led to, then pregnancy', async () => {
  expect((await rest({}, 'hi')).topics).toEqual(['/hi/doctors', '/hi/visit', '/hi/visit#timings', expect.stringMatching(/^\/hi\/.*pregnancy/)]);
  expect((await rest({ video: true, 'video.physician': true })).topics).toEqual(['/doctors', '/visit', '/visit#vv-title', '/visit#timings']);
});
test('a link from a message that does not open: the booking stands, with each doctor’s own number, or WhatsApp', async () => {
  const on = await rest({});
  expect(on.safe).toMatch(/This does not change your booking\./);
  expect(on.numbers).toEqual([expect.stringMatching(/^tel:\+91\d{10}$/), expect.stringMatching(/^tel:\+91\d{10}$/)]);
  expect(new Set(on.numbers).size).toBe(2);
  expect((await rest(off('call'))).numbers).toEqual([expect.stringMatching(/^https:\/\/wa\.me\/91/), expect.stringMatching(/^https:\/\/wa\.me\/91/)]);
  expect((await rest(off('show.gynaecologist'))).numbers).toEqual([on.numbers[0]]);
  for (const gone of [off('call', 'whatsapp'), off('booking')]) { const none = await rest(gone); expect(none.safe).toBeUndefined(); expect(none.numbers).toEqual([]); }
});
