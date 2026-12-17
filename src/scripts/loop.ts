/* loop.ts — the one shared animation clock (weight rule 5). One requestAnimationFrame loop for the whole page that
   sleeps when nothing needs a frame: it runs only while at least one registered effect is on (or near) the screen
   and wants frames, and never while the tab is hidden. loop(fn, el) calls fn(seconds, dt) each frame; fn returns
   false to rest until wake() is called again (for example on the next pointer move). */

type Step = (t: number, dt: number) => boolean | void;
interface Entry { fn: Step; el: Element | null; visible: boolean; resting: boolean; }

const entries = new Set<Entry>();
let raf = 0;
let last = 0;
let clock = 0;

function frame(now: number): void {
  raf = 0;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  clock += dt;
  let busy = false;
  entries.forEach((E) => {
    if (!E.visible || E.resting) return;
    let more: boolean | void = true;
    try { more = E.fn(clock, dt); } catch (e) { console.error(e); entries.delete(E); return; }
    if (more === false) E.resting = true; else busy = true;
  });
  if (busy && !document.hidden) raf = requestAnimationFrame(frame);
}

function kick(): void {
  if (raf || document.hidden) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

const io = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver((list) => {
    list.forEach((en) => entries.forEach((E) => { if (E.el === en.target) E.visible = en.isIntersecting; }));
    kick();
  }, { rootMargin: '120px 0px' })
  : null;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else kick();
});

export interface LoopHandle { stop(): void; wake(): void; }

/** Registers a per-frame step. With `el`, it runs only while el is on (or within 120 px of) the screen. */
export function loop(fn: Step, el: Element | null = null): LoopHandle {
  const E: Entry = { fn, el, visible: !el || !io, resting: false };
  entries.add(E);
  if (el && io) io.observe(el);
  kick();
  return {
    stop() { entries.delete(E); if (el && io && ![...entries].some((x) => x.el === el)) io.unobserve(el); },
    wake() { E.resting = false; kick(); },
  };
}

/** Seconds of visible time since the page started (the clock stops while the tab is hidden). */
export const time = (): number => clock;
