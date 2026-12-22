/* The emergency page while it stays open: the bar with 112 and 108 comes when the big numbers leave, the way to the clinic
   and the way to the hospital change places at the minute the clinic opens or closes, and the print button. */
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { putEmergency } from './emergency-page.ts';
import { $, $$, looked, PHONE, shown, size, tabHidden } from './helpers.ts';
import { siteAt } from './site.ts';

const at = (time: string): Date => new Date(`2026-12-22T${time}:00+05:30`);   // a Tuesday: 9:30 to 14:00, 18:00 to 21:00
/** where the page sends a person for something that is no emergency, and what the bar offers after the two numbers */
const answer = (): string[] => $$('.em-answer a').filter(shown).map((a) => (a.matches('.em-to-map') ? 'hospital' : 'clinic'));
const third = (): string[] => $$<HTMLAnchorElement>('.em-bar a:not([hidden])').slice(2, -1).map((a) => (a.href.startsWith('tel:') ? 'clinic' : 'hospital'));

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('09:28') });
  await size(PHONE);
  putEmergency(await siteAt('/emergency'));
  await import('../../../src/components/emergency/client.ts');
});
afterAll(() => { vi.useRealTimers(); });

test('the bar comes when the big numbers have left the screen, and goes when they are back', async () => {
  await looked();
  expect(shown($('.em-bar'))).toBe(false);
  window.scrollTo({ top: 1500, behavior: 'instant' });
  await vi.waitFor(() => expect(shown($('.em-bar'))).toBe(true));
  expect($$<HTMLAnchorElement>('.em-bar a').slice(0, 2).map((a) => a.getAttribute('href'))).toEqual(['tel:112', 'tel:108']);
  window.scrollTo({ top: 0, behavior: 'instant' });
  await vi.waitFor(() => expect($('.em-bar').hasAttribute('data-on')).toBe(false));
});

test('the clinic takes the hospital’s place at the minute it opens, and gives it back at closing time', () => {
  for (const [time, place] of [['09:29', 'hospital'], ['09:30', 'clinic'], ['13:59', 'clinic'], ['14:00', 'hospital'], ['17:59', 'hospital'], ['18:00', 'clinic'], ['21:00', 'hospital']] as const) {
    vi.advanceTimersByTime(at(time).getTime() + 1000 - Date.now());
    expect(answer(), time).toEqual([place]);
    expect(third(), time).toEqual([place]);
  }
});

test('a phone that slept under a hidden tab is right the moment it is looked at again', () => {
  vi.setSystemTime(at('21:05'));
  tabHidden(true);
  vi.setSystemTime(new Date('2026-12-23T10:00:00+05:30'));
  vi.advanceTimersByTime(120_000);
  expect(third()).toEqual(['hospital']);
  tabHidden(false);
  expect(third()).toEqual(['clinic']);
  expect(answer()).toEqual(['clinic']);
});

test('"print" opens the printing window once', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  await userEvent.click($('[data-em-print]'));
  expect(print).toHaveBeenCalledOnce();
});
