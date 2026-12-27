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
test('without booking: home, the telephone, and the way to the clinic', async () => {
  expect(await tiles(off('booking'))).toEqual(['/', expect.stringMatching(/^tel:/), '/visit']);
});
test('without booking, telephone and WhatsApp: home, the doctors, and the way to the clinic', async () => {
  expect(await tiles(off('booking', 'call', 'whatsapp'))).toEqual(['/', '/doctors', '/visit']);
  expect(await tiles(off('booking', 'call', 'whatsapp', 'show.gynaecologist'))).toHaveLength(3);
});

async function rest(switches: Record<string, boolean>, lang: 'en' | 'hi' = 'en') {
  const { html } = await state({ switches })(inLang('/not-a-page', lang));
  const topics = /<nav class="nf-topics"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';
  return { topics: [...topics.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!), safe: /<p class="nf-safe">([\s\S]*?)<\/p>/.exec(html)?.[1] };
}

test('the topics: first what an old link most likely led to, then everyday words', async () => {
  const on = (await rest({}, 'hi')).topics;
  expect(on.slice(0, 4)).toEqual(['/hi/doctors', '/hi/visit', '/hi/visit#vv-title', '/hi/visit#timings']);
  expect(on).toHaveLength(8);
  expect((await rest(off('video'))).topics).not.toContain('/visit#vv-title');
});
test('a link from a message that does not open: the booking is safe, with the telephone or WhatsApp', async () => {
  expect((await rest({})).safe).toMatch(/Your booking is safe\.[\s\S]*href="tel:/);
  expect((await rest(off('call'))).safe).toMatch(/href="https:\/\/wa\.me\//);
  expect((await rest(off('call', 'whatsapp'))).safe).toBeUndefined();
  expect((await rest(off('booking'))).safe).toBeUndefined();
});
