import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { device, pass, reduceMotion, root, stopClock, tab } from '../figures/helpers';
import * as page from '../../../src/scripts/env';

type Env = typeof page;
let copies = 0;
/** The module as a page that has just been opened runs it. */
const fresh = (): Promise<Env> => import(/* @vite-ignore */ `/src/scripts/env.ts?page=${copies++}`) as Promise<Env>;

beforeEach(() => device());
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

test('the page follows the device’s setting for less motion while it is open, and tells its parts', async () => {
  const told = vi.fn(), stop = page.onEnvChange(told);
  expect(page.env.reduce).toBe(false);
  expect(page.env.pointerFx).toBe(true);
  await reduceMotion(true);
  expect(page.env.reduce).toBe(true);
  expect(page.env.lite).toBe(true);
  expect(page.env.pointerFx).toBe(false);
  expect(told).toHaveBeenCalledTimes(1);
  stop();
  await reduceMotion(false);
  expect(page.env.reduce).toBe(false);
  expect(told).toHaveBeenCalledTimes(1);
});

test('a part that fails to follow a change does not keep it from the others', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const told = vi.fn();
  const stops = [page.onEnvChange(() => { throw new Error('broken'); }), page.onEnvChange(told)];
  page.emitEnv();
  expect(told).toHaveBeenCalledTimes(1);
  stops.forEach((stop) => stop());
});

/** A page on a device that draws a frame every `ms`. */
async function frames(ms: number): Promise<void> {
  stopClock();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => window.setTimeout(() => fn(performance.now()), ms) as unknown as number);
  await fresh();
}
test('a device that cannot keep up gets the lighter page after one second', async () => {
  await frames(40);                                        // 25 a second
  await pass(900);
  expect(root.dataset.tier).toBe('full');
  await pass(200);
  expect(root.dataset.tier).toBe('lite');
});
test('a device that keeps up keeps the full page', async () => {
  await frames(16);
  await pass(2000);
  expect(root.dataset.tier).toBe('full');
});
test('a tab that is left during that second is not taken for a slow device', async () => {
  await frames(40);
  await pass(300);
  tab('hidden');
  await pass(2000);
  expect(root.dataset.tier).toBe('full');
});

test('four cores mean a weak device, except on an iPhone, which always says four', async () => {
  vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(4);
  await reduceMotion(true); await reduceMotion(false);
  expect(root.dataset.tier).toBe('lite');
  const supports = CSS.supports.bind(CSS) as (p: string, v: string) => boolean;
  vi.spyOn(CSS, 'supports').mockImplementation(((p: string, v: string) => p === '-webkit-touch-callout' || supports(p, v)) as typeof CSS.supports);
  await reduceMotion(true); await reduceMotion(false);
  expect(root.dataset.tier).toBe('full');
});

test('a phone with little memory gets the lighter page when its motion setting changes back', async () => {
  vi.spyOn(navigator as Navigator & { deviceMemory: number }, 'deviceMemory', 'get').mockReturnValue(2);
  await reduceMotion(true);
  await reduceMotion(false);
  expect(root.dataset.motion).toBe('full');
  expect(page.env.lite).toBe(true);
});

test('a page that is still loading waits: for its last word, and for the load before it measures', async () => {
  vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
  const run = vi.fn(), ask = vi.spyOn(window, 'requestAnimationFrame');
  const copy = await fresh();
  copy.ready(run);
  expect(run).not.toHaveBeenCalled();
  expect(ask).not.toHaveBeenCalled();
  document.dispatchEvent(new Event('DOMContentLoaded'));
  expect(run).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event('load'));
  expect(ask).toHaveBeenCalled();
  tab('hidden');                                           // ends the measurement
});

test('a refused storage neither breaks the page nor invents a choice', () => {
  page.store.set('site.theme', 'night');
  expect(page.store.get('site.theme')).toBe('night');
  const refuse = (): never => { throw new DOMException('refused', 'SecurityError'); };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
  expect(() => page.store.set('site.theme', 'day')).not.toThrow();
  expect(page.store.get('site.theme')).toBeNull();
});
