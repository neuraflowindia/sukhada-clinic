/* "Save slip": the booked slip as a picture, drawn in the browser itself, in the page's language, on white paper whatever the screen shows. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Lang } from '../../../src/components/parts/booking/types.ts';
import { atDetails, button, clockInHand, fillIn, heading, hurry, reads, seen, sitePage, soon, tap, userEvent, press, clinic, field, page, VIDEO } from './helpers.ts';
import { siteWords } from './site.ts';

let files: Blob[] = [];
let saved: Array<{ name: string; href: string }> = [];
let freed: string[] = [];
beforeEach(() => {
  files = []; saved = []; freed = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { files.push(b as Blob); return `blob:${location.origin}/slip-${files.length}`; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { freed.push(u); });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, href: this.href }); });
});
afterEach(() => { delete document.documentElement.dataset.theme; });

/** every word that was drawn, line by line; the stamp's ring comes letter by letter */
function drawn(): string[] {
  const words: string[] = [];
  const real = CanvasRenderingContext2D.prototype.fillText;
  vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText').mockImplementation(function (this: CanvasRenderingContext2D, text: string, x: number, y: number) { words.push(text); real.call(this, text, x, y); });
  return words;
}
async function booked(): Promise<void> { await atDetails(); await fillIn(); await tap('Confirm my visit'); await reads('Your visit is booked'); }
/** the picture itself: its size, and the colour at a place */
async function look(blob: Blob): Promise<{ w: number; h: number; at(x: number, y: number): number[] }> {
  const map = await createImageBitmap(blob);
  const c = new OffscreenCanvas(map.width, map.height).getContext('2d')!;
  c.drawImage(map, 0, 0);
  return { w: map.width, h: map.height, at: (x, y) => [...c.getImageData(x, y, 1, 1).data] };
}

test('one tap saves the slip as a picture: who, when, for whom, the number, the stamp, and what to bring', async () => {
  const words = drawn();
  await booked();
  await tap('Save slip');
  await soon(() => saved).toEqual([{ name: 'clinic-visit.png', href: `blob:${location.origin}/slip-1` }]);
  expect(files[0]!.type).toBe('image/png');
  const all = words.join(' ');
  for (const line of ['R. K. Medical Centre', 'Doctor', 'Dr. Sanjay Gupta', 'At the clinic', 'Tuesday 22 December', '6:20 pm', 'Ramesh Verma', '4821 0573', 'Booked', 'What to bring', 'Old reports and prescriptions', 'Call 94150 49410']) expect(all).toContain(line);
  /* the day stands once, on its own line: the stamp carries none */
  expect(all).not.toContain('22 Dec 2026');
  /* the postcode is not torn from its town */
  expect(words.some((l) => l.endsWith('Lucknow 226016') || l === 'Lucknow 226016')).toBe(true);
  expect(words.filter((l) => l.length === 1).join('')).toContain('R. K. MEDICAL CENTRE');
  const pic = await look(files[0]!);
  /* sharp on a phone, and light enough to send on */
  expect(pic.w).toBeGreaterThanOrEqual(1080);
  expect(files[0]!.size).toBeLessThan(600_000);
  expect(pic.at(Math.round(pic.w / 2), Math.round(pic.h * 0.5))).toEqual([255, 255, 255, 255]);
});

test('at night the picture is the same white paper', async () => {
  document.documentElement.dataset.theme = 'night';
  await booked();
  await tap('Save slip');
  await soon(() => files.length).toBe(1);
  const pic = await look(files[0]!);
  expect(pic.at(Math.round(pic.w / 2), Math.round(pic.h * 0.5))).toEqual([255, 255, 255, 255]);
});

test.each<[Lang, string, string]>([['hi', 'मेरा अपॉइंटमेंट पक्का करें', 'पक्का'], ['hinglish', 'Appointment pakka karein', 'Pakka']])('in %s it is written in that language', async (lang, confirm, stamp) => {
  const { w } = await siteWords(lang);
  const words = drawn();
  await sitePage({ lang });
  await press('Book Sanjay');
  await userEvent.click(page.getByRole('button', { name: /6:20/ }));
  const fields = page.getByRole('textbox');
  await userEvent.fill(fields.nth(0), lang === 'hi' ? 'रमेश वर्मा' : 'Ramesh Verma');
  await userEvent.fill(fields.nth(1), '58');
  await userEvent.fill(fields.nth(2), '9839010047');
  await tap(confirm);
  await expect.element(heading(w['booked.title']!)).toBeVisible();
  await tap(w['booked.save']!);
  await soon(() => files.length).toBe(1);
  const all = words.join(' ');
  for (const line of [stamp, w['slip.doctor']!, w['slip.number']!, w['bring.title']!, lang === 'hi' ? 'मंगलवार, 22 दिसंबर' : 'Tuesday 22 December']) expect(all).toContain(line);
});

test('a video visit’s picture asks for nothing to be brought anywhere', async () => {
  Object.assign(clinic, { video: true, channels: ['email'] });
  const words = drawn();
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await userEvent.click(button(/^Video visit/));
  await tap('6:20 pm');
  await fillIn();
  await userEvent.fill(field(/^Email/), 'ramesh@example.org');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  await tap('Save slip');
  await soon(() => files.length).toBe(1);
  const all = words.join(' ');
  expect(all).toContain('Video visit');
  expect(all).toContain('Pay by UPI, before the call');
  expect(all).not.toContain('What to bring');
});

describe('on an iPhone', () => {
  const shared: File[][] = [];
  const phone = (share: (d: { files: File[] }) => Promise<void>): void => {
    shared.length = 0;
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X)');
    vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(5);
    Object.assign(navigator, { canShare: () => true, share: (d: { files: File[] }) => { shared.push(d.files); return share(d); } });
  };
  afterEach(() => { for (const key of ['canShare', 'share'] as const) delete (navigator as unknown as Record<string, unknown>)[key]; });

  test('its own sheet opens with the picture, where “Save Image” is', async () => {
    phone(() => Promise.resolve());
    await booked();
    await tap('Save slip');
    await soon(() => shared.length).toBe(1);
    expect([shared[0]![0]!.name, shared[0]![0]!.type]).toEqual(['clinic-visit.png', 'image/png']);
    expect(saved).toEqual([]);
  });
  test('closed again without saving, nothing else happens', async () => {
    phone(() => Promise.reject(new DOMException('closed', 'AbortError')));
    await booked();
    await tap('Save slip');
    await soon(() => shared.length).toBe(1);
    expect(saved).toEqual([]);
    expect(seen()).toContain('Your visit is booked');
  });
  test('where the sheet refuses, the picture is saved as a file, and its memory is given back', async () => {
    phone(() => Promise.reject(new DOMException('no', 'NotAllowedError')));
    await booked();
    clockInHand();
    await tap('Save slip');
    await soon(() => saved.length).toBe(1);
    await hurry(61_000);
    expect(freed).toEqual([`blob:${location.origin}/slip-1`]);
  });
});
