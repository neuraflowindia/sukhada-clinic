/* The porcelain body: it is never left empty, its small life stops when nobody looks, and it lights what is pointed at. */
import { device, finger, finish, framesAsked, loops, middle, mouse, paint, pass, PHONE, reduceMotion, root, scrollTo, shown, size, stopClock, tab } from './helpers';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { setupBodyFigure, type BodyFigureHandle } from '../../../src/components/art/body-figure';
import { body, dressHero, read, type BodyOptions } from './hero-page';

let page: HTMLElement, el: HTMLElement, figure: BodyFigureHandle;
/** The figure on the plain layout, as wide as in the hero's case; `set up` as its page does. */
const open = (options: BodyOptions = {}, before?: () => void): void => {
  page = read(`<main><div style="width:420px;margin:0 auto">${body(options)}</div><div style="height:3000px"></div></main>`);
  el = page.querySelector('[data-bf]')!;
  before?.();
  figure = setupBodyFigure(el);
};
const part = (sel: string): HTMLElement => el.querySelector<HTMLElement>(sel)!;
const parts = (sel: string): HTMLElement[] => [...el.querySelectorAll<HTMLElement>(sel)];
const lit = (): string[] => parts('.bf-o--lit.is-lit').map((o) => o.dataset.organ!);
const ready = (): Promise<unknown> => vi.waitFor(() => { if (el.dataset.asm === 'pre') throw new Error('still waiting for its pictures'); }, 5000);
const seen = (): boolean => [part('.bf-bare'), ...parts('.bf-o:not(.bf-o--lit)'), ...parts('.bf-v')].every(shown);

dressHero();
beforeEach(async () => { await device(); await size(PHONE); await scrollTo(0); await mouse.move([1, 1]); });
afterEach(async () => { page.remove(); await scrollTo(0); });

describe('the assembly', () => {
  test('starts once its pictures are there, and ends with everything in place and alive', async () => {
    open();
    expect(el.dataset.asm).toBe('pre');
    expect(shown(part('.bf-bare'))).toBe(true);
    await ready();
    expect(el.dataset.asm).toBe('run');
    expect(parseFloat(el.style.getPropertyValue('--bf-d5'))).toBeGreaterThan(parseFloat(el.style.getPropertyValue('--bf-d4')));
    figure.settle();
    await finish(el);
    expect([el.dataset.asm, el.classList.contains('is-alive'), seen()]).toEqual(['done', true, true]);
  });
  test('ends by itself', async () => {
    stopClock();
    open();
    for (let i = 0; i < 300 && el.dataset.asm === 'pre'; i++) await paint(1);
    expect(el.dataset.asm).toBe('run');
    await pass(4000);
    expect(el.dataset.asm).toBe('done');
  });
  test('pictures that come after 3.3 seconds, or never, do not hide what is already seen', async () => {
    open({ atlas: '/img/body/missing.avif' }, () => { el.dataset.t0 = String(performance.now() - 5000); });
    await vi.waitFor(() => expect(el.dataset.asm).toBe('done'), 5000);
    await finish(el);
    expect(seen()).toBe(true);
  });
  test('without the script the figure appears all the same', async () => {
    page = read(`<main><div style="width:420px">${body()}</div></main>`);
    el = page.querySelector('[data-bf]')!;
    expect(el.dataset.asm).toBe('pre');
    await finish(el);
    expect(seen()).toBe(true);
  });
  test('on the lighter tier it takes the shorter way', async () => {
    await device({ cores: 2 });
    open();
    await ready();
    expect(el.hasAttribute('data-asm-lite')).toBe(true);
  });
  test('with less motion it simply stands there, still', async () => {
    await device({ reduce: true });
    open();
    figure.cue(true);
    figure.flow();
    await paint();
    expect(el.dataset.asm).toBeUndefined();
    expect(seen()).toBe(true);
    expect(el.classList.contains('is-alive')).toBe(false);
    expect(el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running')).toEqual([]);
    expect(shown(part('.bf-dots'))).toBe(true);          // the dots say that the organs answer
  });
  test('the copy that is not on this layout does not assemble', () => {
    open({ when: 'stage' });
    expect([el.dataset.asm, el.classList.contains('is-alive')]).toEqual([undefined, true]);
    expect(setupBodyFigure(el)).toBe(figure);
  });
});

describe('the life at rest', () => {
  beforeEach(async () => { open(); figure.settle(); figure.cue(true); await paint(3); });
  test('beats and breathes on the screen, and asks the page for no frame', async () => {
    expect(loops(el).length).toBeGreaterThanOrEqual(4);
    expect(await framesAsked()).toBe(0);
  });
  test('stops off the screen and on a hidden tab, and goes on', async () => {
    await scrollTo(2400);
    expect(loops(el)).toEqual([]);
    await scrollTo(0);
    expect(loops(el).length).toBeGreaterThan(0);
    tab('hidden');
    await paint();
    expect(loops(el)).toEqual([]);
    tab('shown');
    await paint();
    expect(loops(el).length).toBeGreaterThan(0);
  });
  test('stops when the device asks for less motion', async () => {
    root.dataset.motion = 'reduce';
    await reduceMotion(true);
    expect(loops(el)).toEqual([]);
  });
  test('on the lighter tier only the heart beats, and pointing at it sends no light', async () => {
    root.dataset.tier = 'lite';
    figure.cue(false);
    figure.flow();
    await paint();
    expect(loops(el).map((a) => (a as CSSAnimation).animationName)).toEqual(['bf-beat']);
    expect(parts('.bf-ring').flatMap((r) => r.getAnimations())).toEqual([]);
  });
});

describe('the dots that show the organs answer', () => {
  const dots = (): HTMLElement[] => parts('.bf-dot');
  const dot = (problem: string): HTMLElement => part(`[data-dot="${problem}"]`);
  const seen = (): boolean => getComputedStyle(part('.bf-dots')).opacity === '1';
  const calling = (): number => dots().flatMap((d) => d.getAnimations({ subtree: true })).filter((a) => (a as CSSAnimation).animationName === 'bf-dot' && a.playState === 'running').length;
  test('one lies on each organ that opens a card; they appear once the figure answers, and call one after another', async () => {
    open();
    expect(dots()).toHaveLength(8);
    figure.settle();
    await finish(el);
    expect(seen()).toBe(false);
    figure.cue(true);
    await finish(el);
    expect(seen()).toBe(true);
    await paint(3);
    expect(calling()).toBe(8);
    expect(new Set(dots().map((d) => getComputedStyle(d, '::after').animationDelay)).size).toBe(8);
  });
  test('after a card has been opened they only rest: seen, and still', async () => {
    open();
    figure.settle();
    figure.cue(true);
    figure.cue(false);
    await finish(el);
    expect([seen(), calling()]).toEqual([true, 0]);
  });
  test('a finger on a dot, or beside it, means its own problem, also where two organs lie close', () => {
    open();
    for (const d of dots()) {
      const [x, y] = middle(d);
      expect(figure.nearest(x, y)!.dataset.problem, d.dataset.dot).toBe(d.dataset.dot);
      expect(figure.nearest(x + 4, y + 4)!.dataset.problem, d.dataset.dot).toBe(d.dataset.dot);
    }
  });
  test('while a card is open its own dot stays clear and the others step back', () => {
    open();
    figure.settle();
    figure.cue(true);
    figure.pin(['heart']);
    expect([dot('physician.heart').classList.contains('is-lit'), dot('physician.stomach').classList.contains('is-lit')]).toEqual([true, false]);
    figure.pin(null);
    expect(dots().filter((d) => d.classList.contains('is-lit'))).toEqual([]);
  });
  test('a figure whose organs open nothing has none', () => {
    open({ roles: [] });
    expect(part('.bf-dots')).toBeNull();
    expect(() => { figure.cue(true); figure.cue(false); }).not.toThrow();
    expect(figure.nearest(...middle(part('[data-organ="heart"].bf-hit')))).toBeNull();
  });
});

describe('the light on an organ', () => {
  const hit = (organ: string): HTMLElement => part(`.bf-hit[data-organ="${organ}"]`);
  let told: string[][];
  beforeEach(() => {
    open();
    figure.settle();
    told = [];
    el.addEventListener('bf:organ', (e) => told.push((e as CustomEvent<{ organs: string[] }>).detail.organs));
  });
  test('a mouse on a kidney lights both, and leaving lets go', async () => {
    await mouse.move(middle(hit('kidney-l')));
    expect(lit().sort()).toEqual(['kidney-l', 'kidney-r']);
    await mouse.move([2, 2]);
    expect(lit()).toEqual([]);
    expect(told).toEqual([['kidney-l', 'kidney-r'], []]);
  });
  test('a mouse on the heart sends one light through the vessels, not one after another', async () => {
    const running = (): number => parts('.bf-ring').flatMap((r) => r.getAnimations().filter((a) => !(a instanceof CSSAnimation))).length;
    await mouse.move(middle(hit('heart')));
    expect(running()).toBe(2);
    await mouse.move([2, 2]);
    await mouse.move(middle(hit('heart')));
    expect(running()).toBe(2);
  });
  test('an organ whose card is open stays lit whatever the mouse does', async () => {
    figure.pin(['heart']);
    await mouse.move(middle(hit('stomach')));
    expect(lit().sort()).toEqual(['heart', 'stomach']);
    await mouse.move([2, 2]);
    expect([lit(), el.dataset.pin]).toEqual([['heart'], 'heart']);
    figure.pin(null);
    expect([lit(), el.dataset.pin, el.dataset.lit]).toEqual([[], undefined, undefined]);
  });
  test('a finger only passing over does not light anything', async () => {
    await finger.down(middle(hit('stomach')));
    expect(lit()).toEqual([]);
    await finger.up();
  });
  test('a finger beside a small organ means the nearest one', () => {
    const [x, y] = middle(hit('ovary-l'));
    expect(figure.nearest(x, y)!.dataset.organ).toBe('ovary-l');
    const gland = hit('thyroid').getBoundingClientRect();
    expect(figure.nearest(gland.left + gland.width / 2, gland.top - 12)!.dataset.organ).toBe('thyroid');
    expect(figure.nearest(4, 4)).toBeNull();
    page.style.display = 'none';
    expect(figure.nearest(x, y)).toBeNull();
  });
});
