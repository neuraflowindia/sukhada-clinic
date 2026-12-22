/* helpers.ts — what the page tests of the parts and the pages share: a piece of page with its component's own styles, a
   screen of a given size, and the visitor's device (less motion asked for, a hidden tab). `clean()` after each test. */
import { cdp, page } from 'vitest/browser';
import { vi } from 'vitest';

export const LAPTOP = [1440, 900] as const;
export const PHONE = [390, 780] as const;
export const size = ([w, h]: readonly [number, number]): Promise<void> => page.viewport(w, h);

export const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** The styles a component carries itself (its file, read with ?raw). */
export const stylesOf = (...files: string[]): string =>
  files.map((f) => [...f.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]!.replace(/:global\(((?:[^()]|\([^()]*\))*)\)/g, '$1')).join('\n')).join('\n');

const added: HTMLElement[] = [];
/* Base.astro says so before anything is painted: what needs scripts is shown */
document.documentElement.dataset.js = 'on';
/** Puts a piece of page into the document and gives its first element. */
export function put<T extends HTMLElement = HTMLElement>(html: string, css = ''): T {
  const box = document.createElement('div');
  box.innerHTML = html;
  document.body.append(box);
  added.push(box);
  if (css) {
    const style = document.createElement('style');
    style.textContent = `body { margin: 0; } ${css}`;
    document.head.append(style);
    added.push(style);
  }
  return box.firstElementChild as T;
}
/** What a script puts on the window and the document outlives a test: from here on it is noted, and `clean()` takes it away. */
const noted: Array<() => void> = [];
export function track(): void {
  for (const target of [window, document] as EventTarget[]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation((...a: Parameters<EventTarget['addEventListener']>) => { add(...a); noted.push(() => target.removeEventListener(...a)); });
  }
}
export function clean(): void {
  noted.splice(0).forEach((off) => off());
  added.splice(0).forEach((el) => el.remove());
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.scrollTo(0, 0);
}

export const $ = <T extends Element = HTMLElement>(css: string, scope: ParentNode = document): T => {
  const el = scope.querySelector<T>(css);
  if (!el) throw new Error(`nothing matches ${css}`);
  return el;
};
export const $$ = <T extends Element = HTMLElement>(css: string, scope: ParentNode = document): T[] => [...scope.querySelectorAll<T>(css)];

/** What stands there to be read: the words of what is not hidden, spaces made plain. */
export const words = (el: Element): string => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
/** An element's whole text, hidden parts too, with plain spaces. */
export const text = (el: Element): string => el.textContent!.replace(/\u2060/g, '').replace(/\s+/g, ' ').trim();
/** On the screen at all (not hidden by an attribute, a closed parent or the styles). */
export const shown = (el: Element): boolean => el.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: false }) && el.getClientRects().length > 0;

/** The device's own setting for less motion. */
export async function lessMotion(on: boolean): Promise<void> {
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
}
/** The visitor goes to another tab, or comes back. */
export function tabHidden(yes: boolean): void {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(yes);
  document.dispatchEvent(new Event('visibilitychange'));
}
export const frames = async (n = 2): Promise<void> => { for (let i = 0; i < n; i++) await new Promise((r) => { requestAnimationFrame(r); }); };

/** Waits until the browser has told every IntersectionObserver what is on the screen now (all are told together). */
export const looked = async (): Promise<void> => {
  for (let i = 0; i < 2; i++) await new Promise<void>((done) => { const io = new IntersectionObserver(() => { io.disconnect(); done(); }); io.observe(document.body); });
};

/** Everything the page keeps or sends while `act` runs: storage, address, history, requests. */
export async function traces(act: () => Promise<void>): Promise<string[]> {
  const seen: string[] = [];
  const watch = <O extends object>(o: O, name: keyof O & string): void => {
    const was = o[name] as unknown as (...a: unknown[]) => unknown;
    vi.spyOn(o as Record<string, (...a: unknown[]) => unknown>, name).mockImplementation(function (this: unknown, ...a: unknown[]) { seen.push(`${name} ${JSON.stringify(a)}`); return was.apply(this, a); });
  };
  watch(Storage.prototype, 'setItem');
  watch(history, 'replaceState');
  watch(history, 'pushState');
  watch(navigator, 'sendBeacon');
  watch(window, 'fetch');
  watch(XMLHttpRequest.prototype, 'open');
  const at = location.href;
  await act();
  if (location.href !== at) seen.push(`address ${location.href}`);
  return seen;
}
