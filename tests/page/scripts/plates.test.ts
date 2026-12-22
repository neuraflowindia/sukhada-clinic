import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PHONE, SMALL_LAPTOP, device, finger, finish, loops, middle, mouse, paint, pass, scrollTo, show, shown, size, stopClock } from '../figures/helpers';
import { lightPlate, plateEnter, setupPlates } from '../../../src/scripts/plates';

/** What art/Plate.astro writes. */
const plate = ({ name = 'heart', attrs = 'data-plate-enter="draw"', paths = 12, extra = true, picture = '' } = {}): string => `
  <figure class="va-plate va-plate--organ" data-plate="${name}" ${attrs} data-art style="width:200px;--plate-ar:2 / 3;--sil:none">
    <div class="va-plate-stage">
      <div class="va-plate-colour"><picture><img src="${picture}" width="200" height="300" alt="Drawing of a human heart"></picture></div>
      <span class="va-plate-form" aria-hidden="true"></span>
      <svg class="va-plate-line" viewBox="0 0 200 300" aria-hidden="true">${'<path pathLength="1" d="M10 10L190 290"/>'.repeat(paths)}<g class="va-pl-fine"><path d="M10 10L20 20"/></g></svg>
      ${extra ? `<span class="va-plate-light" aria-hidden="true"><i></i></span><div class="va-plate-life" aria-hidden="true"><i class="va-plate-glow"></i></div>
      <div class="va-plate-regions" aria-hidden="true"><i class="va-plate-region va-plate-region--all" data-region="all"></i><i class="va-plate-region" data-region="heart"></i><i class="va-plate-region" data-region="vessels"></i></div>` : ''}
    </div>
  </figure>`;
/** Is its colour there, once the fade it is in has run? */
const coloured = async (p: Element): Promise<boolean> => { await finish(p); return colour(p); };
const colour = (p: Element): boolean => shown(p.querySelector('.va-plate-colour')!);
const state = (p: Element): string[] => [...p.classList].filter((c) => c.startsWith('is-'));

beforeEach(async () => { await size(SMALL_LAPTOP); await device(); await mouse.move([1200, 790]); });
afterEach(async () => { document.body.replaceChildren(); await scrollTo(0); });
const place = (html: string): HTMLElement => show(`<div style="padding:100px">${html}</div>`).querySelector<HTMLElement>('.va-plate')!;

/* ---------- the entrance ---------- */
test('a plate is drawn in ink, gets its form, then its colour, and rests in colour', async () => {
  const p = place(plate({ attrs: 'data-plate-enter="manual"' }));
  setupPlates();
  expect(state(p)).toEqual([]);
  stopClock();
  void plateEnter(p);
  expect(colour(p)).toBe(false);
  await pass(60);
  expect(state(p)).toEqual(['is-pre', 'is-line']);
  await pass(700);
  expect(state(p)).toContain('is-form');
  await pass(260);
  expect(state(p)).toContain('is-colour');
  await pass(720);
  expect(state(p)).toEqual([]);
  expect(await coloured(p)).toBe(true);
  await plateEnter(p);                                     // never twice
  expect(state(p)).toEqual([]);
});

test('further down the page a plate waits below the screen and plays when it is reached', async () => {
  show('<div style="height:1700px"></div>');
  const p = place(plate({ attrs: 'data-plate-enter="draw" data-plate-delay="90"' }));
  show('<div style="height:3000px"></div>');
  setupPlates();
  await paint();
  expect(colour(p)).toBe(true);
  const top = p.getBoundingClientRect().top;
  await scrollTo(top - SMALL_LAPTOP[1] - 60);
  expect(colour(p)).toBe(false);
  stopClock();
  await scrollTo(top - 300);
  await pass(2500);
  expect(state(p)).toEqual([]);
  expect(await coloured(p)).toBe(true);
});

test('a plate that is on the screen already, or was jumped past, is never hidden', async () => {
  const first = place(plate());
  show('<div style="height:2700px"></div>');
  const later = place(plate());
  show('<div style="height:4000px"></div>');
  setupPlates();
  await paint();
  await scrollTo(6000); await paint();
  await scrollTo(3300); await paint();
  expect([first, later].map((p) => [state(p), colour(p)])).toEqual([[[], true], [[], true]]);
});

test('a plate of the first screen starts at once, and shows itself after a moment if its picture never comes', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockReturnValue(new Promise(() => {}));
  const p = place(plate({ attrs: 'data-plate-enter="draw" data-plate-load' }));
  stopClock();
  setupPlates();
  await pass(1100);
  expect(colour(p)).toBe(false);
  await pass(2000);
  expect(state(p)).toEqual([]);
  expect(await coloured(p)).toBe(true);
});

test('a picture that fails keeps nothing waiting', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
  const p = place(plate({ attrs: 'data-plate-enter="manual"', picture: 'data:image/png;base64,AA' }));
  stopClock();
  void plateEnter(p);
  await pass(1000); await paint();
  await pass(800);
  expect(state(p)).toEqual([]);
});

test('about thirty lines draw at once on the whole page; the next plate waits its turn', async () => {
  const plates = [20, 20, 5].map((paths) => place(plate({ attrs: 'data-plate-enter="manual"', paths })));
  stopClock();
  plates.forEach((p) => void plateEnter(p));
  await pass(60);
  expect(plates.map((p) => p.classList.contains('is-line'))).toEqual([true, false, true]);
  await pass(800);
  expect(plates[1]!.classList.contains('is-line')).toBe(true);
  await pass(4000);
  expect(plates.map(state)).toEqual([[], [], []]);
});

test('a plate that rests as a line drawing keeps its lines', async () => {
  const p = place(plate({ attrs: 'data-plate-enter="manual" data-plate-rest="line"' }));
  stopClock();
  void plateEnter(p, 90);
  await pass(1200);
  expect(state(p)).toEqual([]);
  expect(shown(p.querySelector('.va-plate-line')!)).toBe(true);
});

test.each([[{ reduce: true }, 300], [{ cores: 4 }, 700]])('with less motion, or on a slow device, it only fades in: %o', async (with_, ms) => {
  await device(with_);
  const p = place(plate({ attrs: 'data-plate-enter="manual"' }));
  stopClock();
  void plateEnter(p, 90);
  await pass(40);
  expect(state(p)).not.toContain('is-form');
  await pass(ms + 100);
  expect(state(p)).toEqual([]);
  expect(await coloured(p)).toBe(true);
});

/* ---------- examined: mouse, keyboard, finger ---------- */
const TILT = 'data-plate-enter="manual" data-plate-light data-plate-tilt tabindex="0"';
test('under the mouse a plate comes to life, turns towards the light, and rests when the mouse has gone', async () => {
  const p = place(plate({ attrs: TILT })), stage = p.querySelector<HTMLElement>('.va-plate-stage')!, light = p.querySelector<HTMLElement>('.va-plate-light > i')!;
  setupPlates(); setupPlates();
  await paint();
  expect(loops(p)).toHaveLength(0);
  const box = p.getBoundingClientRect();
  await mouse.move([box.right - 10, box.top + 20]);
  await vi.waitFor(() => expect(stage.style.transform).toContain('rotateY'));
  expect(loops(p).length).toBeGreaterThan(0);
  expect(light.style.transform).toContain('translate3d');
  await mouse.move([1200, 790]);
  expect([p.className.includes('is-examined'), stage.style.transform, light.style.transform]).toEqual([false, '', '']);
  await finish(p);
  expect(loops(p)).toHaveLength(0);
});

test('the keyboard examines it too, and the mouse leaving does not take that away', async () => {
  const p = place(plate({ attrs: TILT }));
  const after = show('<button type="button">Next</button>');
  setupPlates();
  await userEvent.tab();
  expect(document.activeElement).toBe(p);
  expect(p.classList.contains('is-examined')).toBe(true);
  await mouse.move(middle(p)); await mouse.move([1200, 790]);
  expect(p.classList.contains('is-examined')).toBe(true);
  await userEvent.tab();
  expect(document.activeElement).toBe(after);
  expect(p.classList.contains('is-examined')).toBe(false);
});

test('a tap examines it, a second tap lets it rest, and off the screen nothing goes on', async () => {
  await size(PHONE);
  const p = place(plate({ attrs: 'data-plate-enter="manual" data-plate-light' }));
  show('<div style="height:3000px"></div>');
  setupPlates();
  await paint();
  await finger.tap(middle(p));
  expect(loops(p).length).toBeGreaterThan(0);
  await finger.tap(middle(p));
  expect(loops(p)).toHaveLength(0);
  await finger.tap(middle(p));
  await scrollTo(2000); await paint();
  expect(p.classList.contains('is-examined')).toBe(false);
});

test('a plate without light or tilt still answers', async () => {
  const p = place(plate({ attrs: '', extra: false }));
  setupPlates();
  await mouse.move(middle(p));
  expect(p.classList.contains('is-examined')).toBe(true);
});

test('with less motion an examined plate stands still', async () => {
  await device({ reduce: true });
  const p = place(plate({ attrs: TILT }));
  setupPlates();
  await mouse.move(middle(p)); await paint();
  expect(loops(p)).toHaveLength(0);
  expect(getComputedStyle(p.querySelector('.va-plate-stage')!).transform).toBe('none');
});

/* ---------- lit parts ---------- */
test('a part of a plate can be lit, several at once, and put out again', () => {
  const p = place(plate());
  const lit = (): string[] => [...p.querySelectorAll<HTMLElement>('.is-lit')].map((r) => r.dataset.region!);
  expect(lightPlate(p, 'heart')).toBe(true);
  expect(lit()).toEqual(['heart']);
  expect(lightPlate(p, 'heart vessels')).toBe(true);
  expect(lit()).toEqual(['heart', 'vessels']);
  expect(lightPlate(p, 'lungs')).toBe(false);              // no such part here: the caller lights the whole plate
  expect(lightPlate(p, null)).toBe(true);
  expect([lit(), p.hasAttribute('data-lit')]).toEqual([[], false]);
  expect(lightPlate(null, 'heart')).toBe(false);
});
