/* The emergency page while it stays open: the bar with 112 and 108 comes when the big numbers leave, the answer for
   something that is no emergency names the clinic only while it is open, and the print button. */
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { putEmergency } from './emergency-page.ts';
import { $, $$, looked, PHONE, shown, size, tabHidden } from './helpers.ts';
import { siteAt } from './site.ts';

const at = (time: string): Date => new Date(`2026-12-22T${time}:00+05:30`);   // a Tuesday: somebody is there from 10:00 to 13:30 and from 18:30 to 21:00
/** where the page sends a person for something that is no emergency, and what the bar offers after the two numbers: a hospital, at every hour */
const answer = (): string[] => $$('.em-answer a').filter(shown).map((a) => (a.matches('.em-to-map') ? 'hospital' : a.getAttribute('href')!));
/** the clinic: each doctor's own number */
let clinic: string[];
const third = (): string[] => $$<HTMLAnchorElement>('.em-bar a:not([hidden])').slice(2, -1).map((a) => (a.href.startsWith('tel:') ? 'clinic' : 'hospital'));

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: at('09:58') });
  await size(PHONE);
  const site = await siteAt('/emergency');
  clinic = site.practice.doctors.map((d) => `tel:${d.phone.tel}`);
  putEmergency(site);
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

test('the clinic is named for a doubt from the minute it opens until closing time; the bar never leads to it', () => {
  for (const [time, place] of [['09:59', 'hospital'], ['10:00', 'clinic'], ['13:29', 'clinic'], ['13:30', 'hospital'], ['18:29', 'hospital'], ['18:30', 'clinic'], ['20:59', 'clinic'], ['21:00', 'hospital']] as const) {
    vi.advanceTimersByTime(at(time).getTime() + 1000 - Date.now());
    expect(answer(), time).toEqual(place === 'clinic' ? clinic : [place]);
    expect(third(), time).toEqual(['hospital']);
  }
});

test('a phone that slept under a hidden tab is right the moment it is looked at again', () => {
  vi.setSystemTime(at('21:05'));
  tabHidden(true);
  vi.setSystemTime(new Date('2026-12-23T10:00:00+05:30'));
  vi.advanceTimersByTime(120_000);
  expect(answer()).toEqual(['hospital']);
  tabHidden(false);
  expect(answer()).toEqual(clinic);
  expect(clinic).toHaveLength(2);
});

test('"print" opens the printing window once', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  await userEvent.click($('[data-em-print]'));
  expect(print).toHaveBeenCalledOnce();
});
