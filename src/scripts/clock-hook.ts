/* clock-hook.ts — minute hooks for parts with their own time-dependent bits.
   ONE clock drives the site's time lines: src/lib/clock-client.ts (startClock(), called once by init.ts) owns every
   [data-clock] element — the open-now line, the hero line, the doctors' rows, the weekly timings and the reply strip —
   and recomputes them with the same India-time rules as the server (src/lib/clock.ts) at load and each minute.
   This module never touches [data-clock]. It is only for extras a part may need later, and runs no timer at all
   until something registers:
     registerClock('name', (el, now) => { … })   re-renders every <… data-tick="name"> now and at each minute boundary
     onMinute((now) => { … })                     a callback now and at each minute boundary
   The minute timer stops while the tab is hidden and catches up the moment it is shown again; nothing runs per frame.
   Renderers should change words only when they differ, so screen readers are not disturbed every minute. */
import { $$ } from './env';

export type ClockRenderer = (el: HTMLElement, now: Date) => void;
const renderers = new Map<string, ClockRenderer>();
const minuteFns = new Set<(now: Date) => void>();
let timer = 0;

function render(name?: string): void {
  const now = new Date();
  if (!name) minuteFns.forEach((fn) => { try { fn(now); } catch (e) { console.error(e); } });
  renderers.forEach((fn, key) => {
    if (name && key !== name) return;
    $$(`[data-tick="${CSS.escape(key)}"]`).forEach((el) => { try { fn(el, now); } catch (e) { console.error(e); } });
  });
}
function schedule(): void {
  window.clearTimeout(timer);
  if (document.hidden || (!renderers.size && !minuteFns.size)) return;
  const ms = 60_000 - (Date.now() % 60_000) + 50;
  timer = window.setTimeout(() => { render(); schedule(); }, ms);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.clearTimeout(timer);
  else if (renderers.size || minuteFns.size) { render(); schedule(); }
});

/** Registers a renderer for every element with data-tick="name"; runs it at once, then each minute. */
export function registerClock(name: string, fn: ClockRenderer): void {
  renderers.set(name, fn);
  render(name);
  schedule();
}

/** Calls fn now and at every minute boundary while the tab is visible. Returns a stop function. */
export function onMinute(fn: (now: Date) => void): () => void {
  minuteFns.add(fn);
  fn(new Date());
  schedule();
  return () => { minuteFns.delete(fn); };
}
