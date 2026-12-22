import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { device, framesAsked, paint, pass, scrollTo, show, stopClock, tab } from '../figures/helpers';
import { loop, time, type LoopHandle } from '../../../src/scripts/loop';

beforeAll(() => device());
const running: LoopHandle[] = [];
const start = (...args: Parameters<typeof loop>): LoopHandle => { const h = loop(...args); running.push(h); return h; };
afterEach(async () => { running.splice(0).forEach((h) => h.stop()); document.body.replaceChildren(); await scrollTo(0); });

test('a movement goes on by itself while its element is on the screen', async () => {
  const seen: number[] = [];
  start((t) => { seen.push(t); }, show('<div style="height:80px"></div>'));
  await paint(6);
  expect(seen.length).toBeGreaterThan(2);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(await framesAsked()).toBeGreaterThan(0);
});

test('no frame is asked for once the element has left the screen, and it goes on when it is back', async () => {
  const el = show('<div style="height:80px"></div>');
  show('<div style="height:4000px"></div>');
  const step = vi.fn();
  start(step, el);
  await paint(4);
  await scrollTo(3000);
  await paint(4);
  expect(await framesAsked()).toBe(0);
  const before = step.mock.calls.length;
  await scrollTo(0);
  await paint(4);
  expect(step.mock.calls.length).toBeGreaterThan(before);
});

test('no frame is asked for in a hidden tab, and its clock stands still there', async () => {
  start(() => true);
  await paint(3);
  tab('hidden');
  const at = time();
  expect(await framesAsked()).toBe(0);
  expect(time()).toBe(at);
  tab('shown');
  await paint(3);
  expect(time()).toBeGreaterThan(at);
});

test('nothing starts in a hidden tab', async () => {
  tab('hidden');
  const step = vi.fn();
  start(step).wake();
  await paint(3);
  expect(step).not.toHaveBeenCalled();
});

test('a movement that has come to rest asks for no frames until it is woken', async () => {
  let moves = 3;
  const h = start(() => --moves > 0);
  await paint(6);
  expect(moves).toBe(0);
  expect(await framesAsked()).toBe(0);
  moves = 2;
  h.wake();
  await paint(4);
  expect(moves).toBe(0);
});

test('time runs in seconds, and a long pause never makes a jump', async () => {
  stopClock();
  const steps: number[] = [];
  start((_t, dt) => { steps.push(dt); });
  const from = time();
  await pass(1000);
  expect(time() - from).toBeCloseTo(1, 1);
  expect(Math.max(...steps)).toBeLessThanOrEqual(0.05);
});

test('one movement that fails stops alone; the others go on', async () => {
  const told = vi.spyOn(console, 'error').mockImplementation(() => {});
  const broken = vi.fn(() => { throw new Error('no picture'); }), sound = vi.fn();
  start(broken); start(sound);
  await paint(5);
  expect(broken).toHaveBeenCalledTimes(1);
  expect(told).toHaveBeenCalledTimes(1);
  expect(sound.mock.calls.length).toBeGreaterThan(2);
});

test('two movements of one element: stopping one leaves the other', async () => {
  const el = show('<div style="height:80px"></div>'), one = vi.fn(), two = vi.fn();
  const first = start(one, el); start(two, el);
  await paint(3);
  first.stop();
  const n = one.mock.calls.length, m = two.mock.calls.length;
  await paint(4);
  expect(one.mock.calls.length).toBe(n);
  expect(two.mock.calls.length).toBeGreaterThan(m);
});
