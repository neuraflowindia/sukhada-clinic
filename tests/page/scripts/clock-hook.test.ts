import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { framesAsked, pass, show, stopClock, tab } from '../figures/helpers';
import { onMinute, registerClock } from '../../../src/scripts/clock-hook';

/* 10:59:30 in the morning in India */
beforeEach(() => stopClock(new Date('2026-12-22T10:59:30+05:30')));
afterEach(() => { document.body.replaceChildren(); });
const india = (now: Date): string => now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });

test('nothing is watched until a part asks for it', () => {
  tab('hidden'); tab('shown');
  expect(vi.getTimerCount()).toBe(0);
});

test('a line with a time is written at once and again as each minute starts', async () => {
  const line = show('<p data-tick="now"></p>');
  registerClock('now', (el, now) => { el.textContent = india(now); });
  expect(line.textContent).toBe('10:59');
  await pass(29_000);
  expect(line.textContent).toBe('10:59');
  await pass(1_100);
  expect(line.textContent).toBe('11:00');
  await pass(60_000);
  expect(line.textContent).toBe('11:01');
});

test('it sleeps in a hidden tab, is right the moment the tab is back, and never asks for frames', async () => {
  const told: string[] = [], stop = onMinute((now) => told.push(india(now)));
  expect(told).toEqual(['10:59']);
  tab('hidden');
  await pass(5 * 60_000);
  expect(told).toEqual(['10:59']);
  tab('shown');
  expect(told).toEqual(['10:59', '11:04']);
  expect(await framesAsked()).toBe(0);
  stop();
  await pass(60_000);
  expect(told).toEqual(['10:59', '11:04']);
});

test('one line that fails does not hold up the others', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  show('<p data-tick="broken"></p>');
  const line = show('<p data-tick="good"></p>');
  registerClock('broken', () => { throw new Error('no words'); });
  registerClock('good', (el, now) => { el.textContent = india(now); });
  let first = true;
  const stop = onMinute(() => { if (!first) throw new Error('no words'); first = false; });
  await pass(31_000);
  expect(line.textContent).toBe('11:00');
  stop();
});
