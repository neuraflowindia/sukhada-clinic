import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { PHONE, device, finish, paint, scrollTo, show, shown, size } from '../figures/helpers';
import { setupEntrances } from '../../../src/scripts/entrances';

beforeAll(() => size(PHONE));
beforeEach(() => device());
afterEach(async () => { document.body.replaceChildren(); await scrollTo(0); });
const gap = (): HTMLElement => show('<div style="height:1600px"></div>');
const block = (attrs = 'data-enter="rise"'): HTMLElement => show(`<section ${attrs} style="height:300px"><p data-enter-item>One</p><p data-enter-item>Two</p></section>`);

test('a section already on the screen stays as it is', async () => {
  const el = block();
  setupEntrances();
  await paint(4);
  expect(el.className).toBe('');
  expect(shown(el)).toBe(true);
});

test('a section further down waits just below the screen, comes in once when it is reached, and says so', async () => {
  gap();
  const el = block(), told = vi.fn();
  gap();
  document.addEventListener('site:enter', told);
  setupEntrances();
  await paint();
  expect(shown(el)).toBe(true);                            // far away nothing is hidden: a print or a capture has it all
  const top = el.getBoundingClientRect().top;
  await scrollTo(top - PHONE[1] - 60);
  expect(shown(el)).toBe(false);
  await scrollTo(top - 300); await paint(4);
  await finish();
  expect(shown(el)).toBe(true);
  expect(getComputedStyle(el).transform).toBe('none');
  await scrollTo(0); await scrollTo(top - 300); await paint(4);
  expect(told).toHaveBeenCalledTimes(1);
  expect(told.mock.calls[0]![0].target).toBe(el);
  document.removeEventListener('site:enter', told);
});

test('on paper nothing is still to come: what waits just below the screen is there, a title too', async () => {
  gap();
  const el = block(), title = show('<h2 class="va-head-pre">Title</h2>');
  gap();
  setupEntrances();
  await paint();
  await scrollTo(el.getBoundingClientRect().top - PHONE[1] - 60);
  expect(el.classList.contains('is-pre')).toBe(true);
  window.dispatchEvent(new Event('beforeprint'));
  await finish();
  expect([shown(el), shown(title)]).toEqual([true, true]);
});

test('a jump far past a section hides nothing', async () => {
  gap();
  const el = block();
  show('<div style="height:4000px"></div>');
  setupEntrances();
  await paint();
  await scrollTo(4000); await paint(3);
  await scrollTo(1500); await paint(4);
  await finish();
  expect(shown(el)).toBe(true);
});

test('its pieces come one after another; a place that is set already is kept', () => {
  const el = block();
  (el.firstElementChild as HTMLElement).style.setProperty('--i', '5');
  setupEntrances();
  expect([...el.children].map((c) => (c as HTMLElement).style.getPropertyValue('--i'))).toEqual(['5', '1']);
});

test('on the first screen the words can be read from the first frame', async () => {
  const words = block('data-enter="rise" data-enter-load');
  setupEntrances();
  expect(words.classList.contains('is-pre')).toBe(true);
  expect(shown(words)).toBe(true);
  await paint(4);
  expect(words.classList.contains('is-in')).toBe(true);
});

test('two sections reached together come in one frame after the other', async () => {
  const order: number[] = [];
  let frame = 0;
  const count = (): void => { frame++; requestAnimationFrame(count); };
  document.addEventListener('site:enter', () => order.push(frame));
  block('data-enter="fade" data-enter-load'); block('data-enter="fade" data-enter-load');
  requestAnimationFrame(count);
  setupEntrances();
  setupEntrances();                                        // wiring twice plays nothing twice
  await paint(6);
  expect(order).toHaveLength(2);
  expect(order[1]! - order[0]!).toBe(1);
});

test('with less motion a section fades in at its place, and is there', async () => {
  await device({ reduce: true });
  gap();
  const el = block();
  gap();
  setupEntrances();
  await paint();
  const top = el.getBoundingClientRect().top;
  await scrollTo(top - PHONE[1] - 60);
  expect(getComputedStyle(el).transform).toBe('none');
  await scrollTo(top - 300); await paint(4);
  expect(el.getAnimations().every((a) => (a.effect!.getComputedTiming().duration as number) <= 200)).toBe(true);
  await finish();
  expect(shown(el)).toBe(true);
});
