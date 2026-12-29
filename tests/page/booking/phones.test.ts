/* While nobody is at the telephone WhatsApp leads, and the telephone says when it is answered again; a doctor who is away is said to be
   away, with the day of return. Both from what the site and the booking system already know. */
import { describe, expect, test, vi } from 'vitest';
import type { ClockPayload } from '../../../src/lib/clock-client.ts';
import { getSiteState } from '../../../src/lib/site-state.ts';
import { at, bookPage, button, clinic, clockInHand, hurry, leavePage, link, press, reads, seen, sitePage, soon } from './helpers.ts';
import { held } from './clinic.ts';

/** The clinic's hours, as every page of the site carries them (templates/ClockData.astro); at another moment, or with other words on them. */
async function pageHours(change: (p: ClockPayload) => void = () => {}): Promise<void> {
  const { clockPayload } = await getSiteState({ url: new URL('/book', location.origin), cookies: { get: () => undefined } });
  const own = structuredClone(clockPayload);
  change(own);
  document.body.insertAdjacentHTML('beforeend', `<script type="application/json" data-clock-input>${JSON.stringify(own).replace(/</g, '\\u003c')}</script>`);
}
const night = (date: string, time: string): void => { vi.setSystemTime(Date.parse(at(date, time))); };
/** the ways to reach the clinic, in the order they stand; "!" before the solid one */
const ways = (): string[] => [...document.querySelectorAll('.bk-reach .va-btn')].map((b) => `${b.classList.contains('va-btn--quiet') ? '' : '!'}${b.querySelector('.vb-label')!.textContent!.replace(/[\s\u00A0]+/g, ' ')}`);
async function closed(change?: (p: ClockPayload) => void): Promise<void> {
  clinic.booking = false;
  await sitePage();
  await pageHours(change);
  await press('Book Sanjay');
  await reads('Call or WhatsApp us, and we will find you a time.');
}

describe('call or WhatsApp', () => {
  test('in clinic hours the telephone leads', async () => {
    await closed();
    expect(ways()).toEqual(['!Call 94150 49410', 'WhatsApp']);
    expect(seen()).not.toContain('Phones open');
  });
  test('in the evening, after closing: WhatsApp leads, the telephone says when it is answered', async () => {
    night('2026-12-22', '22:15');
    await closed();
    expect(ways()).toEqual(['!WhatsApp', 'Call 94150 49410']);
    await reads('Call 94150 49410 Phones open 10 am tomorrow');
  });
  test('before the first patient, and between morning and evening: the same day', async () => {
    night('2026-12-22', '07:00');
    await closed();
    await reads('Phones open at 10 am');
  });
  test('on Saturday night: Sunday morning; where that Sunday is a holiday, Monday is named', async () => {
    night('2026-12-26', '22:00');
    await closed();
    await reads('Phones open 10 am tomorrow');
    leavePage();
    await closed((p) => { p.input.holidays = [{ date: '2026-12-27', kind: 'closed' }]; });
    await reads('Phones open 10 am, Monday 28 December');
  });
  test('on Sunday after the morning: the evening is closed, so Monday morning', async () => {
    night('2026-12-27', '15:00');
    await closed();
    await reads('Phones open 10 am tomorrow');
  });
  test('where the site does not say whether it is open, or carries no hours, the telephone leads as before', async () => {
    night('2026-12-22', '22:15');
    await closed((p) => { p.input.live = false; });
    expect(ways()).toEqual(['!Call 94150 49410', 'WhatsApp']);
    document.querySelector('script[data-clock-input]')!.textContent = '{';
    expect(seen()).not.toContain('Phones open');
  });
});

describe('a doctor who is away', () => {
  /** no free time on any day that can be booked */
  const allFull = (from: string, days: number): void => { for (let i = 0; i < days; i += 1) clinic.full.add(new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)); };

  test('for longer than the days shown: until when, the first day back, and from when that day can be booked', async () => {
    allFull('2026-12-22', 14);
    clinic.away.gynaecologist = [{ starts_at: at('2026-12-20', '00:00'), ends_at: at('2027-01-10', '00:00') }];
    await sitePage();
    await press('Book Parul');
    await reads('Dr. Parul is back on Sunday 10 January');
    await reads('Booking for that day opens here on Monday 28 December.');
    /* what the steps would be says nothing here */
    expect(seen()).not.toMatch(/\d of \d/);
    expect(seen()).not.toContain('no free times in the next two weeks');
    expect(ways()[0]).toBe('!Call 98386 55095');
  });
  test('for some of the days shown: until when stands under the calendar, and the first free day is open', async () => {
    allFull('2026-12-22', 6);
    clinic.away.physician = [{ starts_at: at('2026-12-21', '00:00'), ends_at: at('2026-12-27', '00:00') }];
    await sitePage();
    await press('Book Sanjay');
    await reads('Dr. Sanjay is away until Saturday 26 December.');
    await expect.element(button('Monday 28 December, free times')).toHaveAttribute('aria-pressed', 'true');
  });
  test('days that are only full are not called an absence', async () => {
    allFull('2026-12-22', 14);
    await sitePage();
    await press('Book Parul');
    await reads('Dr. Parul has no free times in the next two weeks');
    expect(seen()).not.toContain('away');
  });
});

describe('closed', () => {
  /** each row of a doctor's week as it stands: the hours, and the days with a lid on them (0 = today) */
  const week = (role: string): string[] => {
    const cells = [...document.querySelector(`.bk-week--${role}`)!.children].slice(8);
    const rows: string[] = [];
    for (let i = 0; i < cells.length; i += 8) rows.push(`${cells[i]!.textContent!.replace(/[\s\u00A0\u2060]+/g, ' ')}: ${cells.slice(i + 1, i + 8).flatMap((c, n) => (/is-(on|now|over)/.test(c.className) ? [n] : [])).join('')}`);
    return rows;
  };
  test('/book: both doctors stand with their own week, today first, and nothing to press on it but the ways to reach them', async () => {
    night('2026-12-26', '22:00');
    clinic.booking = false;
    await bookPage();
    await pageHours();
    await reads('Call or WhatsApp us, and we will find you a time.');
    await soon(() => document.querySelectorAll('.bk-doc .bk-week').length).toBe(2);
    /* today is Saturday: Sunday, the second column, has its morning and no evening, for both */
    expect(week('physician')).toEqual(['10 am–1:30 pm: 0123456', '6:30–9 pm: 023456']);
    expect(week('gynaecologist')).toEqual(['10:30 am–1 pm: 0123456', '6:30–8:30 pm: 023456']);
    expect(document.querySelectorAll('.sl, .bk-doc button, .bk-week a')).toHaveLength(0);
    expect(ways()).toEqual(['!WhatsApp', 'Call 94150 49410', '!WhatsApp', 'Call 98386 55095']);
    expect(document.querySelector('.bk-doc .va-sr')!.textContent!.length).toBeGreaterThan(10);
  });
  test('the panel of a doctor’s own button: that doctor’s week alone', async () => {
    await closed();
    expect(document.querySelectorAll('.bk-week')).toHaveLength(1);
    expect(week('physician')).toHaveLength(2);
  });
  test('one doctor’s online booking is closed: her days there stand with it', async () => {
    clinic.offered.gynaecologist = false;
    await sitePage();
    await pageHours();
    await press('Book Parul');
    await reads('Online booking with Dr. Parul is closed right now');
    await soon(() => document.querySelectorAll('.bk-week--gynaecologist').length).toBe(1);
  });
  test('a page without hours shows none', async () => {
    clinic.booking = false;
    await sitePage();
    await press('Book Sanjay');
    await reads('Call or WhatsApp us, and we will find you a time.');
    expect(document.querySelectorAll('.bk-week')).toHaveLength(0);
  });
});

test('“Next free” never stands as a grey bar for long: after a moment the card says what a tap brings', async () => {
  const slow = held();
  clinic.always('/api/availability', slow.reply);
  clockInHand();
  let bars = 0;
  const watch = new MutationObserver(() => { bars = Math.max(bars, document.querySelectorAll('.bk-doc .bk-bar--btn').length); });
  watch.observe(document.body, { childList: true, subtree: true });
  await bookPage();
  await soon(() => document.querySelectorAll('.bk-doc').length).toBe(2);
  await soon(() => bars).toBe(2);
  watch.disconnect();
  await hurry(1600);
  await soon(() => document.querySelectorAll('.bk-doc .bk-bar--btn').length).toBe(0);
  await reads('See the free times');
  slow.go();
  await reads('Next free: Today, 11:20 am');
  expect(link('Emergency? Call 112').elements()).toHaveLength(0);
});
