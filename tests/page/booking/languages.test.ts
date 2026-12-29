/* The same booking in Hindi and in Hinglish: every line a patient meets is in the page's language. */
import { describe, expect, test } from 'vitest';
import { asked, at, bookPage, button, clinic, clockInHand, field, heading, hurry, link, myBookingPage, page, press, reads, robot, seen, sitePage, spoken, tap, userEvent, VIDEO } from './helpers.ts';
import { held } from './clinic.ts';
import { siteWords } from './site.ts';
import type { Lang } from '../../../src/components/parts/booking/types.ts';

const screens = import.meta.glob<string>('../../../src/components/parts/booking/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

test('a visit booked in Hindi, from the doctor’s button to the stamp', async () => {
  await sitePage({ lang: 'hi' });
  await press('Book Sanjay');
  await expect.element(heading('समय चुनें')).toBeVisible();
  await reads('चरण 1/2');
  await reads('क्लिनिक पर · ₹1,000');
  await reads('शाम');
  await tap('शाम 6:20 बजे');
  await expect.element(heading('आपकी जानकारी')).toBeVisible();
  await reads('आज, 22 दिसंबर');
  await tap('मेरा अपॉइंटमेंट पक्का करें');
  await reads('नाम लिखें।');
  await userEvent.fill(field(/^नाम/), 'रमेश वर्मा');
  await userEvent.fill(field(/^उम्र/), '58');
  await userEvent.fill(field(/^मोबाइल नंबर/), '98390 10047');
  await tap('मेरा अपॉइंटमेंट पक्का करें');
  const { w, doctors } = await siteWords('hi');
  await expect.element(heading(w['booked.title']!)).toBeVisible();
  const slip = seen();
  for (const line of [doctors[0]!.full, 'मंगलवार, 22 दिसंबर', 'शाम 6:20 बजे', 'रमेश वर्मा', '4821 0573', w['slip.booked']!]) expect(slip).toContain(line.replace(/\u00A0/g, ' '));
  expect(asked()).toMatchObject({ full_name: 'रमेश वर्मा', language: 'hi' });
  expect(robot.drawn[0]).toMatchObject({ language: 'hi', theme: 'light' });
});

test('and in Hinglish, for a mother', async () => {
  await sitePage({ lang: 'hinglish' });
  await press('Book for your parent');
  await expect.element(heading('Time chunein')).toBeVisible();
  await reads('Step 1/2');
  await tap('6:40 pm');
  await expect.element(button('Kisi aur ke liye')).toHaveAttribute('aria-pressed', 'true');
  await reads('Aaj, 22 December');
  await userEvent.fill(field(/^Naam/).nth(0), 'Kamla Devi');
  await userEvent.fill(field(/^Umar/), '71');
  await userEvent.fill(field(/^Naam/).nth(1), 'Neha Verma');
  await userEvent.fill(field(/^Mobile number/), '98390 10047');
  await tap('Appointment pakka karein');
  await reads('Haan ke liye tick karein.');
  await userEvent.click(page.getByRole('checkbox', { name: /^Patient ko is appointment ka pata hai/ }));
  await tap('Appointment pakka karein');
  await reads('Aapka appointment book ho gaya');
  await reads('Pakka');
  expect(asked()).toMatchObject({ language: 'hi-Latn', booking_for: 'other' });
});

test('My booking in Hindi: the number, the code, the visit', async () => {
  const { w } = await siteWords('hi');
  clinic.channels = ['email'];
  clinic.book({ starts: at('2026-12-23', '10:20'), phone: '+919839010047' });
  await myBookingPage('', { lang: 'hi' });
  await userEvent.fill(page.getByRole('textbox'), '98390 10047');
  await tap(w['my.sendEmail']!);
  await userEvent.fill(page.getByRole('textbox'), '482913');
  await expect.element(heading(w['my.next']!)).toBeVisible();
  await reads('बुधवार, 23 दिसंबर');
  expect(clinic.sent('/api/booking/lookup/start')[0]!.body).toMatchObject({ language: 'hi' });
});

test('a video visit in Hindi whose call is ready: the way in, the payment, where the confirmation goes', async () => {
  const { w } = await siteWords('hi', VIDEO);
  Object.assign(clinic, { video: true, channels: ['email'] });
  await sitePage({ lang: 'hi', change: VIDEO });
  await press('Book Sanjay');
  await userEvent.click(button(new RegExp(`^${w['time.video']!}`)));
  await tap('शाम 6:20 बजे');
  await userEvent.fill(field(/^नाम/), 'रमेश वर्मा');
  await userEvent.fill(field(/^उम्र/), '58');
  await userEvent.fill(field(/^मोबाइल नंबर/), '98390 10047');
  await userEvent.fill(field(/^ईमेल/), 'ramesh@example.org');
  const room = 'https://meet.google.com/abc-defg-hij';
  clinic.next('/api/checkout', async (made) => {
    const answer = await made().json() as { receipt: object };
    return new Response(JSON.stringify({ ...answer, receipt: { ...answer.receipt, meet_url: room, meeting_state: 'ready' } }), { headers: { 'Content-Type': 'application/json' } });
  });
  await tap(w['details.confirm']!);
  await expect.element(link(w['booked.videoOpen']!)).toHaveAttribute('href', room);
  await reads(w['booked.videoPay']!);
  await reads(w['booked.sent']!.replace('{toEmail}', 'ramesh@example.org'));
  await expect.element(link(w['booked.mine']!)).toHaveAttribute('href', '/hi/my-booking');
});

test('at night Cloudflare’s check is dark, like the page', async () => {
  document.documentElement.dataset.theme = 'night';
  try {
    await bookPage('?doctor=physician');
    await tap('6:20 pm');
    await expect.poll(() => robot.drawn.length).toBe(1);
    expect(robot.drawn[0]).toMatchObject({ theme: 'dark', language: 'en' });
  } finally { delete document.documentElement.dataset.theme; }
});

describe('the words', () => {
  /* every word the screens name: w('…'), w['…'], and the ones chosen between two */
  const named = [...new Set(Object.values(screens).flatMap((code) => [...code.matchAll(/'((?:frame|doctor|time|details|errors|state|slip|booked|code|my)\.[A-Za-z]+)'/g)].map((m) => m[1]!)))].filter((k) => k !== 'doctor.years' && k !== 'doctor.role');

  test.each<Lang>(['en', 'hi', 'hinglish'])('each one the screens use is written in %s', async (lang) => {
    const { w } = await siteWords(lang, VIDEO);
    expect(named.length).toBeGreaterThan(90);
    expect(named.filter((k) => !w[k]?.trim())).toEqual([]);
  });

  test('none of them shows an empty gap: every value in a line is one the screens fill in', async () => {
    const filled = new Set(['n', 'total', 'when', 'date', 'doctor', 'from', 'to', 'adult', 'fee', 'toEmail', 'toPhone', 'time', 'number']);
    for (const lang of ['en', 'hi', 'hinglish'] as const) {
      const open = Object.entries((await siteWords(lang, VIDEO)).w).flatMap(([k, text]) => [...text.matchAll(/\{([\w.-]+)\}/g)].map((m) => [k, m[1]!] as const));
      expect(open.filter(([, name]) => !filled.has(name)), lang).toEqual([]);
    }
  });
});

test('in Hindi a screen reader hears the days and times in Hindi', async () => {
  await sitePage({ lang: 'hi' });
  await press('Book Sanjay');
  await expect.element(button('शाम 6:20 बजे')).toBeVisible();
  const heard = (await spoken('button', 'heading')).join(' | ');
  expect(heard).toContain('बुधवार, 23 दिसंबर, समय ख़ाली है');
  expect(heard).not.toMatch(/[A-Za-z]{3}/);
});

test('slow, in Hinglish: it says so, and names the phone', async () => {
  const { w, doctors } = await siteWords('hinglish');
  clinic.next('/api/booking-policy', held().reply);
  await sitePage({ lang: 'hinglish' });
  clockInHand();
  await press('Book Sanjay');
  await expect.element(heading('Time chunein')).toBeVisible();
  await hurry(4500);
  await reads(w['frame.still']!);
  await expect.element(link(doctors[0]!.phone!.label)).toBeVisible();
});
