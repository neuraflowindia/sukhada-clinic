/* The moving row of reviews: it glides, waits for a reader, goes where a hand takes it, and is read out once. */
import { device, dress, finger, framesAsked, LAPTOP, middle, mouse, paint, pass, PHONE, reduceMotion, scrollTo, show, shown, size, stopClock, tab } from './helpers';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import css from '../../../src/components/ui/Marquee.astro?raw';
import { setupMarquees } from '../../../src/components/ui/marquee';

const NAMES = ['Asha', 'Ravi', 'Sunita', 'Imran', 'Pooja', 'Farah', 'Vikas', 'Neha'];
let page: HTMLElement, view: HTMLElement, track: HTMLElement;
const button = (kind: string, name: string): string => `<button type="button" data-mq-${kind} aria-controls="reviews-row">${name}</button>`;
const row = (names: string[]): string => `<section><button id="before">Before</button><div class="mq"><div class="mq-view" id="reviews-row" role="region" aria-label="Patient reviews" tabindex="0" data-marquee>
  <ul class="mq-track" role="list" data-mq-track>${names.map((n) => `<li class="mq-card" data-mq-card><div style="height:220px;padding:20px;background:#eee"><p>${n} was heard, and had time to ask.</p><a href="#x">${n}</a></div></li>`).join('')}</ul></div></div><p style="position:relative;margin-top:60px">${button('prev', 'Previous review')}${button('next', 'Next review')}</p></section>`;
const open = async (window_: readonly [number, number] = LAPTOP, names = NAMES, above = 120): Promise<void> => {
  await size(window_);
  page = show(`<main><div style="height:${above}px"></div>${row(names)}<div style="height:4200px"></div></main>`);
  view = page.querySelector('[data-marquee]')!;
  track = page.querySelector('[data-mq-track]')!;
  setupMarquees(page);
  await paint(3);
};
const x = (): number => -new DOMMatrix(getComputedStyle(track).transform).m41;
const length = (): number => { const c = track.children; return c[NAMES.length]!.getBoundingClientRect().left - c[0]!.getBoundingClientRect().left; };
const step = (): number => length() / NAMES.length;
/** The clock stands still, and the row's next frame already waits for it. */
const hold = async (): Promise<void> => { stopClock(); await paint(); await pass(400); };
const next = (): HTMLButtonElement => page.querySelector('[data-mq-next]')!, prev = (): HTMLButtonElement => page.querySelector('[data-mq-prev]')!;
/** How far the row goes in `ms`, also over its seam. */
const goes = async (ms: number): Promise<number> => { const from = x(); await pass(ms); const d = x() - from, all = length(); return d < -all / 2 ? d + all : d > all / 2 ? d - all : d; };
const card = (): readonly [number, number] => middle([...track.children].find((c) => { const r = c.getBoundingClientRect(); return r.left > 60 && r.right < innerWidth - 60; })!);

dress(css);
beforeEach(async () => { await device(); await mouse.move([2, 2]); });
afterEach(async () => { page.remove(); await scrollTo(0); });

describe('by itself', () => {
  test('it glides 32 px a second, and never shows an end', async () => {
    await open();
    await hold();
    const d = await goes(2000);
    expect(d).toBeGreaterThan(60);
    expect(d).toBeLessThan(68);
    for (const way of [1, -1]) for (let i = 0; i < 9; i++) {          // once round, forwards and back
      view.dispatchEvent(new WheelEvent('wheel', { deltaX: (way * length()) / 8, cancelable: true }));
      await pass(20);
      expect(track.firstElementChild!.getBoundingClientRect().left).toBeLessThanOrEqual(1);
      expect(track.lastElementChild!.getBoundingClientRect().right).toBeGreaterThanOrEqual(innerWidth);
    }
  });
  test('it stops off the screen and on a hidden tab, and carries on from there', async () => {
    await open();
    expect(await framesAsked()).toBeGreaterThan(0);
    await scrollTo(3000);
    await paint(3);
    expect(await framesAsked()).toBe(0);
    const at = x();
    await paint(3);
    expect(x()).toBe(at);
    await scrollTo(0);
    await paint(3);
    expect(await framesAsked()).toBeGreaterThan(0);
    expect(x() - at).toBeLessThan(40);
    tab('hidden');
    expect(await framesAsked()).toBe(0);
  });
  test('it is not set up before it comes near', async () => {
    await open(LAPTOP, NAMES, 4000);
    expect(view.dataset.mq).toBeUndefined();
    await scrollTo(2600);
    await paint(3);
    expect(view.dataset.mq).toBe('on');
  });
  test('a screen reader and the keyboard meet every review once', async () => {
    await open();
    const heard = [...track.children].filter((c) => !c.closest('[aria-hidden="true"]'));
    expect(heard.map((c) => c.querySelector('a')!.textContent)).toEqual(NAMES);
    const copies = [...track.children].filter((c) => !heard.includes(c)) as HTMLElement[];
    expect(copies.length).toBeGreaterThan(0);
    expect(copies.every((c) => c.inert && !c.hasAttribute('data-mq-card'))).toBe(true);
    setupMarquees(page);                            // asked twice, wired once
    await paint(3);
    expect([...track.children]).toHaveLength(NAMES.length + copies.length);
  });
  test('when every card fits, nothing moves and there are no buttons', async () => {
    await open(LAPTOP, NAMES.slice(0, 2));
    expect([view.dataset.mq, next().hidden, prev().hidden, await framesAsked()]).toEqual([undefined, true, true, 0]);
  });
});

describe('with a mouse', () => {
  beforeEach(async () => { await open(); await hold(); });
  test('it stands while a card is under the pointer, and goes on when the pointer leaves', async () => {
    await mouse.move(card());
    await pass(300);
    expect(await goes(2000)).toBe(0);
    expect(x() % 1).toBeCloseTo(0, 2);              // the words rest on whole pixels
    await mouse.move([2, 2]);
    await pass(300);
    expect(await goes(1000)).toBeGreaterThan(28);
  });
  test('it follows the hand one to one, then glides on with what the hand gave it', async () => {
    const at = card();
    await mouse.move(at);
    await pass(300);
    const from = x();
    await mouse.down(at);
    await mouse.drag([at[0] - 6, at[1]]);           // it has begun
    await mouse.drag([at[0] - 206, at[1]]);
    await pass(20);
    expect(view.hasAttribute('data-mq-drag')).toBe(true);
    expect(x() - from).toBeCloseTo(200, 0);
    await mouse.up([at[0] - 206, at[1]]);
    expect(view.hasAttribute('data-mq-drag')).toBe(false);
    await mouse.move([2, 2]);
    expect(await goes(1500)).toBeGreaterThan(30);
  });
  test('a press without a drag stops it for as long as it lasts', async () => {
    const at = card();
    await mouse.move(at);
    await mouse.down(at);
    await mouse.drag([at[0] + 2, at[1]]);
    await pass(300);
    expect(view.hasAttribute('data-mq-drag')).toBe(false);
    expect(await goes(1000)).toBe(0);
    await mouse.up(at);
    await mouse.move([2, 2]);
    await pass(300);
    expect(await goes(1000)).toBeGreaterThan(28);
  });
  test('a sideways stroke on a trackpad moves it; an ordinary scroll and a zoom do not', async () => {
    await mouse.move(card());
    await pass(300);
    const wheel = (init: WheelEventInit): boolean => view.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init }));
    const from = x();
    expect(wheel({ deltaX: 90, deltaY: 4 })).toBe(false);
    await pass(50);
    expect(x() - from).toBeCloseTo(90, 0);
    expect(wheel({ deltaX: 2, deltaMode: 1 })).toBe(false);          // a wheel that counts in lines
    await pass(50);
    expect(x() - from).toBeCloseTo(122, 0);
    expect(wheel({ deltaX: 1, deltaMode: 2 })).toBe(false);          // or in pages
    expect(wheel({ deltaX: 4, deltaY: 90 })).toBe(true);
    expect(wheel({ deltaX: 90, ctrlKey: true })).toBe(true);
  });
  test('its buttons bring one more card, forwards and back; quick presses add up', async () => {
    const at = middle(next()), width = step();
    await mouse.click(at);
    await mouse.click(at);
    const d = await goes(600);
    expect(Math.abs(d - 2 * width)).toBeLessThan(22);
    await mouse.click(middle(prev()));
    expect(Math.abs((await goes(600)) + width)).toBeLessThan(22);
  });
});

describe('with a finger', () => {
  beforeEach(async () => { await open(PHONE); await hold(); });
  const at = [200, 260] as const;
  test('a flick sends it on, and it lands on its own pace within a second and a half', async () => {
    const from = x();
    await finger.flick(at, 0, 40);                  // a touch alone moves nothing
    expect(Math.abs(x() - from)).toBeLessThan(30);
    await finger.down(at);
    await finger.move([170, 260]);
    await finger.move([120, 260]);
    await pass(20);
    expect(view.hasAttribute('data-mq-drag')).toBe(true);
    await finger.move([60, 260]);
    await finger.up();
    expect(await goes(1500)).toBeGreaterThan(35);
    const pace = await goes(1000);
    expect(pace).toBeGreaterThan(28);
    expect(pace).toBeLessThan(36);
  });
  test('a call that takes the finger away leaves it without speed', async () => {
    await finger.down(at);
    await finger.move([170, 260]);
    await finger.move([100, 260]);
    await finger.cancel();
    expect(view.hasAttribute('data-mq-drag')).toBe(false);
    await pass(20);
    expect(await goes(1000)).toBeLessThan(34);
  });
});

describe('by keyboard', () => {
  beforeEach(async () => { await open(); page.querySelector<HTMLElement>('#before')!.focus(); await hold(); });
  test('the row can be reached; it stands while it has the focus, and the arrows turn it card by card', async () => {
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(view);
    await pass(300);
    expect(await goes(1000)).toBe(0);
    const width = step();
    await userEvent.keyboard('{ArrowRight}');
    expect(await goes(700)).toBeCloseTo(width, 0);
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(await goes(700)).toBeCloseTo(-2 * width, 0);
    await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}{ArrowDown}');
    expect(await goes(700)).toBe(0);
    (document.activeElement as HTMLElement).blur();
    await pass(300);
    expect(await goes(1000)).toBeGreaterThan(28);
  });
});

describe('under the device’s reduced-motion setting', () => {
  test('it stands still, every review can be reached by the buttons, round both ends', async () => {
    await device({ reduce: true });
    await open();
    expect([view.dataset.mq, await framesAsked(), track.children.length]).toEqual([undefined, 0, NAMES.length]);
    const end = view.scrollWidth - view.clientWidth, places = [view.scrollLeft];
    for (let i = 0; i < 12 && (i === 0 || places.at(-1)! > 2); i++) { next().click(); await paint(); places.push(view.scrollLeft); }
    expect(Math.max(...places)).toBeGreaterThanOrEqual(end - 2);
    expect(places.at(-1)).toBeLessThanOrEqual(2);
    prev().click();
    await paint();
    expect(view.scrollLeft).toBeGreaterThanOrEqual(end - 2);
    prev().click();
    await paint();
    expect(view.scrollLeft).toBeLessThan(end - 100);
    view.focus();
    await userEvent.keyboard('{ArrowLeft}');         // the browser's own scrolling
    expect(view.dataset.mq).toBeUndefined();
  });
  test('turned on while the row moves, it stops at the same card, and goes on when it is turned off', async () => {
    await open();
    next().click();
    next().click();
    await new Promise((done) => setTimeout(done, 700));
    const first = (): string => [...track.children].filter(shown).find((c) => c.getBoundingClientRect().left > -40)!.querySelector('a')!.textContent!;
    const at = x() / step();
    await reduceMotion(true);
    await paint(3);
    expect([view.dataset.mq, getComputedStyle(track).transform]).toEqual([undefined, 'none']);
    expect(Math.abs(NAMES.indexOf(first()) - at)).toBeLessThan(2.1);
    await reduceMotion(false);
    await paint(3);
    expect(view.dataset.mq).toBe('on');
  });
});

test('a window that changes keeps the same card in its place', async () => {
  await open(PHONE);
  next().click();
  next().click();
  await new Promise((done) => setTimeout(done, 700));
  await paint(3);
  const before = x() / step();
  await size([1000, 700]);
  await paint(4);
  expect(Math.abs(x() / step() - before)).toBeLessThan(0.4);
});

test('an empty row, and one without a name for its buttons, are left alone', async () => {
  page = show('<main><div data-marquee><ul data-mq-track></ul></div><div data-marquee style="width:300px;overflow:auto"><ul data-mq-track style="display:flex;width:900px"><li data-mq-card style="flex:none;width:900px">One</li></ul></div></main>');
  setupMarquees(page);
  await paint(3);
  expect([...page.querySelectorAll<HTMLElement>('[data-marquee]')].map((v) => v.dataset.mq)).toEqual([undefined, 'on']);
});
