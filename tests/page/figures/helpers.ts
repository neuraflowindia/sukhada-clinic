/* What a visitor and a device can do, for the tests of the figures and the shared scripts. The settings of the device, the
   mouse and the finger go through the browser's own commands. Import this file first: it puts the page in the state in
   which the site's scripts always find it (the settings that Base.astro writes before the first paint). */
import { afterEach, beforeAll, vi } from 'vitest';
import { cdp, page } from 'vitest/browser';
import base from '../../../src/layouts/Base.astro?raw';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
import '../../../src/styles/finish.css';
import '../../../src/styles/backgrounds.css';
import '../../../src/styles/motion.css';

const browser = cdp() as unknown as { send(method: string, params?: object): Promise<unknown> };
export const root = document.documentElement;

/** The small script that stands in every page's <head>. */
export const firstPaint = /const firstPaint = `([^`]+)`/.exec(base)![1]!;

/* The tests run in a frame, where "within 15% of a screen" (rootMargin) never comes true: the frame's edge cuts first. Naming the
   page itself as the root gives what the same line gives in a page of its own. */
const Watch = window.IntersectionObserver;
window.IntersectionObserver = class extends Watch {
  constructor(tell: IntersectionObserverCallback, options?: IntersectionObserverInit) { super(tell, { root: document, ...options }); }
};

/* ---------- the tab ---------- */
let away = false;
Object.defineProperty(document, 'hidden', { configurable: true, get: () => away });
/** The visitor goes to another tab, or comes back. No browser command hides a headless tab, so the page is only told so. */
export function tab(state: 'hidden' | 'shown'): void {
  away = state === 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
}
/* env.ts measures the first second of frames in a tab that is shown. These tests run beside others on a busy machine, where that
   could turn the page to the lighter tier at any moment, so the scripts start in a hidden tab (env.test.ts tests the measurement). */
away = true;
beforeAll(async () => {
  await new Promise<void>((done) => { if (document.readyState === 'complete') done(); else addEventListener('load', () => done()); });
  tab('shown');
});

/* ---------- the device ---------- */
export const LAPTOP = [1920, 1080] as const, SMALL_LAPTOP = [1210, 800] as const, PHONE = [393, 760] as const;
export const size = ([w, h]: readonly [number, number]): Promise<void> => page.viewport(w, h);
/** Sets the device up and runs the first-paint script. */
export async function device({ reduce = false, cores = 8 } = {}): Promise<void> {
  await browser.send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: cores });
  await reduceMotion(reduce);
  new Function(firstPaint)();
}
/** The device's own setting for less motion, also while the page is open. */
export async function reduceMotion(on: boolean): Promise<void> {
  await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
  await paint();
}

/* ---------- mouse and finger, at places in the window ---------- */
type At = readonly [number, number];
export const middle = (el: Element): At => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const mouseEvent = (type: string, [x, y]: At, buttons = 0): Promise<unknown> =>
  browser.send('Input.dispatchMouseEvent', { type, x, y, buttons, ...(type !== 'mouseMoved' && { button: 'left', clickCount: 1 }) });
export const mouse = {
  move: (at: At) => mouseEvent('mouseMoved', at),
  down: (at: At) => mouseEvent('mousePressed', at, 1),
  drag: (at: At) => mouseEvent('mouseMoved', at, 1),
  up: (at: At) => mouseEvent('mouseReleased', at),
  async click(at: At) { await mouse.move(at); await mouse.down(at); await mouse.up(at); },
  wheel: ([x, y]: At, deltaX: number, deltaY = 0, modifiers = 0) => browser.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY, modifiers }),
};
const touch = (type: string, at?: At, timestamp?: number): Promise<unknown> => browser.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [], timestamp });
export const finger = {
  down: (at: At) => touch('touchStart', at),
  move: (at: At) => touch('touchMove', at),
  up: () => touch('touchEnd'),
  cancel: () => touch('touchCancel'),
  /** A quick stroke of `dy` px in `ms`, whatever the machine's own speed. */
  async flick([x, y]: At, dy: number, ms: number) {
    const t0 = Date.now() / 1000, step = ms / 5000;
    await touch('touchStart', [x, y], t0);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [x, y + (dy * i) / 5], t0 + i * step);
    await touch('touchEnd', undefined, t0 + 5 * step + 0.008);
    await paint();
  },
  async tap(at: At) { await finger.down(at); await finger.up(); await paint(); },
};

/* ---------- time ---------- */
const nextFrame = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window);
/** Two real frames and what the browser reports after them (what is on the screen, sizes), also while the clock is faked. */
export async function paint(times = 2): Promise<void> {
  for (let i = 0; i < times; i++) await new Promise<void>((done) => nextFrame(() => later(done)));
}
/** The clock stands still from here; pass(ms) moves timers and frames on. */
export const stopClock = (now?: Date): void => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'], ...(now && { now }) }); };
export const pass = async (ms: number): Promise<void> => { await vi.advanceTimersByTimeAsync(ms); };
/** How many frames the page's scripts ask for while two real frames go by. */
export async function framesAsked(): Promise<number> {
  const ask = vi.spyOn(window, 'requestAnimationFrame');
  await paint(3);
  const n = ask.mock.calls.length;
  ask.mockRestore();
  return n;
}
/** Every running movement jumps to its end; one tied to the scroll stays where the scroll has it. */
export const finish = async (within: Element | Document = document): Promise<void> => {
  await paint(1);
  (within instanceof Document ? within.getAnimations() : within.getAnimations({ subtree: true }))
    .forEach((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity && !(a.timeline instanceof ScrollTimeline)) a.finish(); });
  await paint(1);
};
/** The loops that move inside an element now. */
export const loops = (el: Element): Animation[] =>
  el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running');

/* ---------- the page ---------- */
/** Puts markup in the page and gives back its first element. */
export function show(html: string): HTMLElement {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.lastElementChild as HTMLElement;
}
/** The styles of an .astro component, taken from the component itself (`import x from '…/X.astro?raw'`). */
export function dress(...components: string[]): void {
  const style = document.createElement('style');
  style.textContent = components.flatMap((c) => [...c.matchAll(/<style(?: is:global)?>([\s\S]*?)<\/style>/g)].map((m) => m[1])).join('\n').replace(/:global\(((?:[^()]|\([^()]*\))+)\)/g, '$1');
  document.head.append(style);
}
let starts = 0;
/** Starts a component's own page script, as its page does. */
export const start = (component: string): Promise<unknown> => import(/* @vite-ignore */ `/src/components/${component}.astro?page-script&n=${starts++}`);
export const shown = (el: Element): boolean => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
export const inWindow = (el: Element): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= document.documentElement.clientWidth && r.bottom <= window.innerHeight;
};

/** The visitor scrolls to a place on the page, at once. */
export async function scrollTo(y: number): Promise<void> { window.scrollTo({ top: y, behavior: 'instant' }); await paint(); }

afterEach(() => {
  vi.restoreAllMocks();
  /* frames that were asked of the stopped clock never come: let them pass, and let the shared clock (loop.ts) ask again */
  if (vi.isFakeTimers()) { vi.advanceTimersByTime(100); tab('hidden'); vi.useRealTimers(); }
  if (away) tab('shown');
});
