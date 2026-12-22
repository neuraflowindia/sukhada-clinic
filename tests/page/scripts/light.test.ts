import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SMALL_LAPTOP, device, finger, framesAsked, middle, mouse, paint, root, scrollTo, show, size } from '../figures/helpers';
import { track, type TrackHandle } from '../../../src/scripts/light';

const CARD = `<article class="va-card va-card--live" style="position:absolute;left:300px;top:200px;width:400px;height:300px">
  <span class="vc-fx" aria-hidden="true"><i class="vc-sheen"></i><span class="vc-edge"><i></i></span></span><p>Fees</p></article>`;
const GRID = `<div class="bg-grid bg-grid--live" style="position:absolute;left:300px;top:200px;width:400px;height:300px"><span class="bg-grid-lens"><i></i></span></div>`;
let handles: TrackHandle[] = [];
const follow = (el: HTMLElement | null, options?: Parameters<typeof track>[1]): TrackHandle => { const h = track(el, options); handles.push(h); return h; };
/** How far the light stands from the mouse, in px. A card rises 6 px under the mouse, so under 7 is on the spot. */
const off = (el: Element, sel: string, [x, y]: [number, number]): number => {
  const m = new DOMMatrix((el.querySelector(sel) as HTMLElement).style.transform), r = el.getBoundingClientRect();
  return Math.hypot(r.left + m.e - x, r.top + m.f - y);
};
beforeEach(async () => { await size(SMALL_LAPTOP); await device(); await mouse.move([5, 5]); show('<div style="height:3000px"></div>'); });
afterEach(async () => { handles.forEach((h) => h.destroy()); handles = []; document.body.replaceChildren(); await scrollTo(0); });
const rest = (): Promise<number> => vi.waitFor(async () => { const n = await framesAsked(); expect(n).toBe(0); return n; }, { timeout: 5000 });

test('a card’s light comes to the mouse and then asks for nothing more', async () => {
  const card = show(CARD);
  follow(card);
  await paint();
  await mouse.move([320, 220]);
  await mouse.move([600, 400]);
  await rest();
  expect(off(card, '.vc-sheen', [600, 400])).toBeLessThan(7);
  expect(off(card, '.vc-edge > i', [600, 400])).toBeLessThan(7);
  expect((card.querySelector('.vc-sheen') as HTMLElement).style.willChange).toBe('');
});

test('the light stays under a resting mouse when the page scrolls beneath it', async () => {
  const card = show(CARD);
  follow(card);
  await paint();
  await mouse.move([500, 400]);
  await scrollTo(60);
  await rest();
  expect(off(card, '.vc-sheen', [500, 400])).toBeLessThan(7);
});

test('and when the card itself moves or changes its size', async () => {
  const card = show(CARD);
  follow(card);
  await paint();
  await mouse.move([500, 400]);
  Object.assign(card.style, { left: '260px', width: '500px' });
  await paint();
  window.dispatchEvent(new Event('resize'));
  await paint();
  await rest();
  expect(off(card, '.vc-sheen', [500, 400])).toBeLessThan(7);
});

test('a grid’s lens opens under the mouse and closes when it leaves', async () => {
  const grid = show(GRID), lens = grid.querySelector<HTMLElement>('.bg-grid-lens')!;
  follow(grid);
  await paint();
  await mouse.move(middle(grid));
  expect(lens.style.opacity).toBe('1');
  await mouse.move([5, 5]);
  expect(lens.style.opacity).toBe('');
  await rest();
});

test('a finger, the device’s wish for less motion and the lighter page leave it at rest', async () => {
  const card = show(CARD), moved = vi.fn();
  follow(card, { onFrame: moved });
  await paint();
  await finger.tap([500, 400]);
  await device({ reduce: true });
  await mouse.move([500, 400]); await paint();
  await mouse.move([5, 5]);
  await device();
  root.dataset.tier = 'lite';
  await mouse.move([500, 400]); await paint();
  expect(moved).not.toHaveBeenCalled();
});

test('a part can take the light over: where it starts, what it moves, and when it goes', async () => {
  const card = show(CARD), layer = card.querySelector('p')!, seen: number[][] = [], gone = vi.fn();
  const h = follow(card, { from: (w, h) => [w / 2, h / 2], layers: () => [layer, null], onFrame: (...now) => seen.push(now), onLeave: gone });
  await paint();
  await mouse.move([310, 210]);
  expect(seen[0]).toEqual([200, 150, 1, 400, 300]);
  expect(layer.style.willChange).toBe('transform');
  h.destroy();                                             // taken away while the mouse is still on it
  expect(gone).toHaveBeenCalledTimes(1);
  expect(layer.style.willChange).toBe('');
  const n = seen.length;
  await mouse.move([500, 300]); await paint();
  expect(seen).toHaveLength(n);
  expect(() => track(null).destroy()).not.toThrow();
});
