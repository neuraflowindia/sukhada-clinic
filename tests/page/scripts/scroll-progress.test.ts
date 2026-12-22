import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { PHONE, device, framesAsked, paint, scrollTo, show, size } from '../figures/helpers';
import { scrollProgress } from '../../../src/scripts/scroll-progress';

const H = PHONE[1];
beforeAll(async () => { await size(PHONE); await device(); });
afterEach(async () => { document.body.replaceChildren(); await scrollTo(0); });
/** An element 200 px high, one screen and a half down the page. */
const far = (): HTMLElement => {
  show(`<div style="height:${H * 1.5}px"></div>`);
  const el = show('<div style="height:200px"></div>');
  show('<div style="height:3000px"></div>');
  return el;
};

test('it runs from 0, when the element comes in at the foot of the screen, to 1, when it has left at the top', async () => {
  const el = far(), at: number[] = [], stop = scrollProgress(el, (p) => at.push(p));
  await paint();
  const top = el.getBoundingClientRect().top;
  await scrollTo(top - H + 1); await paint();
  expect(at.at(-1)).toBeCloseTo(0, 1);
  await scrollTo(top + 100 - H / 2); await paint();        // its middle on the middle of the screen
  expect(at.at(-1)).toBeCloseTo(0.5, 2);
  await scrollTo(top + 199); await paint();
  expect(at.at(-1)).toBeCloseTo(1, 1);
  expect(Math.max(...at)).toBeLessThanOrEqual(1);
  stop.destroy();
});

test('it follows a change of the element’s height', async () => {
  const el = far(), at: number[] = [], stop = scrollProgress(el, (p) => at.push(p));
  const top = el.getBoundingClientRect().top;
  await scrollTo(top - H / 2); await paint();
  const before = at.at(-1)!;
  el.style.height = '600px';
  await paint();
  window.dispatchEvent(new Event('resize'));
  await paint();
  expect(at.at(-1)).toBeLessThan(before);
  stop.destroy();
});

test('it asks for no frames while the page rests, and none for an element that is off the screen', async () => {
  const el = far(), told = vi.fn(), stop = scrollProgress(el, told);
  await scrollTo(el.getBoundingClientRect().top - 100); await paint(3);
  expect(await framesAsked()).toBe(0);
  await scrollTo(3000); await paint(3);
  told.mockClear();
  const ask = vi.spyOn(window, 'requestAnimationFrame');
  await scrollTo(3300);
  expect(ask).not.toHaveBeenCalled();
  expect(told).not.toHaveBeenCalled();
  stop.destroy();
});

test('a listener that fails does not stop the others, and one that has left hears nothing more', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const el = far(), told = vi.fn();
  const broken = scrollProgress(el, () => { throw new Error('broken'); }), stop = scrollProgress(el, told);
  const top = el.getBoundingClientRect().top;
  await scrollTo(top - 300); await paint();
  expect(told).toHaveBeenCalled();
  broken.destroy(); stop.destroy();
  told.mockClear();
  await scrollTo(top - 200); await paint();
  expect(told).not.toHaveBeenCalled();
});

test('two elements each hear of their own way, and one goes on when the other has left', async () => {
  const one = far(), two = far(), at = { one: -1, two: -1 };
  const first = scrollProgress(one, (p) => { at.one = p; }), second = scrollProgress(two, (p) => { at.two = p; });
  const topOne = one.getBoundingClientRect().top, topTwo = two.getBoundingClientRect().top;
  await scrollTo(topOne + 100 - H / 2); await paint();     // the first in the middle, the second far below
  expect(at.one).toBeCloseTo(0.5, 2);
  expect(at.two).toBe(-1);
  first.destroy();
  await scrollTo(topTwo + 100 - H / 2); await paint();
  expect(at.two).toBeCloseTo(0.5, 2);
  expect(at.one).toBeCloseTo(0.5, 2);
  second.destroy();
});
