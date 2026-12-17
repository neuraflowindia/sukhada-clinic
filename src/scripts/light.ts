/* light.ts — the examination light (direction §17.1) and track(), rebuilt to the measured weight rules
   (notes/board-lag-diagnosis.md (b) and (c)):
   - mouse and trackpad only, never with reduced motion or on the lighter tier (those keep the still, lit state);
   - the pointer listeners exist only on the ONE element under the pointer: they attach on its pointerenter and
     detach on its pointerleave (nothing listens on window for pointer moves);
   - no rectangle is ever read by the script: each tracked element's place comes from IntersectionObserver entries
     (handed over by the browser after its own layout, so nothing is forced), kept in page coordinates; a
     ResizeObserver or a window resize asks the observer for a fresh entry; positions are worked out from the pointer
     and scrollY (the scroll listener only notes scrollY);
   - per-frame values are written ONLY on the small moving layers the element names (a light, a lens, a figure
     layer), as transform; never on html, body, a section or any element with a large subtree;
   - easing is time-based (the 0.12 lag of a 60 Hz frame, whatever the screen's rate), and the shared clock rests the
     moment every light has caught up with its pointer; will-change is set on the moving layers only while they move. */
import { env } from './env';
import { loop } from './loop';

export interface TrackOptions {
  /** Called with the light in the element's own pixels (x, y), how near it is (1 inside), and the element's size. */
  onFrame?: (x: number, y: number, near: number, w: number, h: number) => void;
  /** Called when the pointer leaves the element. */
  onLeave?: () => void;
  /** Where the light starts when the pointer arrives (element pixels); default: at the pointer. */
  from?: (w: number, h: number) => [number, number];
  /** The small layers that move (they get will-change only while moving). Default: the live card's or grid's own. */
  layers?: () => Array<Element | null>;
  /** Kept for the old call sites; the light is now inside the element only. */
  radius?: number;
}
interface Tracked {
  el: HTMLElement; opts: TrackOptions;
  frame: (x: number, y: number, near: number, w: number, h: number) => void;
  leave: () => void;
  layers: () => Array<Element | null>;
  rect: { left: number; top: number; w: number; h: number } | null;
  x: number; y: number; tx: number; ty: number; // eased and target positions, element pixels
  cx: number; cy: number;                       // the pointer's last client position
  active: boolean;
  will: boolean;
}

const active = new Set<Tracked>();
const byEl = new Map<Element, Tracked>();
/* the rectangles: delivered by the browser, at every tenth of visibility and on every fresh observe */
const rectIO = new IntersectionObserver((list) => {
  const y = window.scrollY, x = window.scrollX;
  list.forEach((en) => {
    const T = byEl.get(en.target); if (!T) return;
    const r = en.boundingClientRect;
    T.rect = { left: r.left + x, top: r.top + y, w: r.width, h: r.height };
    if (T.active) { retarget(T); handle.wake(); }
  });
}, { threshold: Array.from({ length: 11 }, (_, i) => i / 10) });
const refresh = (el: Element): void => { rectIO.unobserve(el); rectIO.observe(el); };
const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((list) => list.forEach((r) => refresh(r.target))) : null;
window.addEventListener('resize', () => byEl.forEach((_T, el) => refresh(el)), { passive: true });
let sy = window.scrollY, sx = window.scrollX;
let scrollListening = false;
const onScroll = (): void => { sy = window.scrollY; sx = window.scrollX; active.forEach((T) => { retarget(T); setWill(T, true); }); handle.wake(); };

function retarget(T: Tracked): void {
  if (!T.rect) return;
  T.tx = T.cx - (T.rect.left - sx);
  T.ty = T.cy - (T.rect.top - sy);
}

const handle = loop((_t, dt) => {
  if (!active.size) return false;
  const k = 1 - Math.pow(1 - 0.12, dt * 60);
  let moving = false;
  active.forEach((T) => {
    if (!T.rect) return;
    const dx = T.tx - T.x, dy = T.ty - T.y;
    T.x += dx * k; T.y += dy * k;
    if (Math.abs(dx) > 0.15 || Math.abs(dy) > 0.15) moving = true;
    T.frame(T.x, T.y, 1, T.rect.w, T.rect.h);
  });
  if (!moving) active.forEach((T) => setWill(T, false));
  return moving;
});

function setWill(T: Tracked, on: boolean): void {
  if (T.will === on) return;
  T.will = on;
  T.layers().forEach((l) => { if (l instanceof HTMLElement || l instanceof SVGElement) l.style.willChange = on ? 'transform' : ''; });
}

const px = (n: number): string => n.toFixed(1) + 'px';
const move = (el: Element | null, x: number, y: number): void => {
  if (el instanceof HTMLElement || el instanceof SVGElement) el.style.transform = `translate3d(${px(x)}, ${px(y)}, 0)`;
};

/** The default response: a live card's sheen and nearest-edge light, or a live grid's lens, follow the light. */
function defaults(el: HTMLElement) {
  const sheen = el.querySelector(':scope > .vc-fx > .vc-sheen');
  const edge = el.querySelector(':scope > .vc-fx > .vc-edge > i');
  const lens = el.querySelector<HTMLElement>(':scope > .bg-grid-lens');
  const lensGrid = lens ? lens.querySelector(':scope > i') : null;
  return {
    frame: (x: number, y: number): void => { move(sheen, x, y); move(edge, x, y); if (lens) { move(lens, x, y); move(lensGrid, 220 - x, 220 - y); } },
    enter: (): void => { if (lens) lens.style.opacity = '1'; },
    leave: (): void => { if (lens) lens.style.opacity = ''; },
    layers: () => [sheen, edge, lens, lensGrid],
  };
}

export interface TrackHandle { destroy(): void; }

/** Lets an element answer the pointer while it is over it. Without options it drives the live card and live grid. */
export function track(el: HTMLElement | null, opts: TrackOptions = {}): TrackHandle {
  if (!el) return { destroy() {} };
  const d = defaults(el);
  const T: Tracked = {
    el, opts,
    frame: opts.onFrame ?? d.frame,
    leave: () => { d.leave(); opts.onLeave?.(); },
    layers: opts.layers ?? d.layers,
    rect: null, x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, active: false, will: false,
  };
  byEl.set(el, T);
  rectIO.observe(el);
  ro?.observe(el);

  const onMove = (e: PointerEvent): void => {
    T.cx = e.clientX; T.cy = e.clientY;
    retarget(T);
    setWill(T, true);
    handle.wake();
  };
  const onLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerleave', onLeave);
    T.active = false;
    active.delete(T);
    setWill(T, false);
    T.leave();
    if (!active.size && scrollListening) {
      scrollListening = false;
      window.removeEventListener('scroll', onScroll);
    }
  };
  const onEnter = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    if (!env.pointerFx || T.active) return;
    T.active = true;
    sy = window.scrollY; sx = window.scrollX;
    T.cx = e.clientX; T.cy = e.clientY;
    retarget(T);
    const start = T.rect ? opts.from?.(T.rect.w, T.rect.h) : undefined;
    if (start) { T.x = start[0]; T.y = start[1]; } else { T.x = T.tx; T.y = T.ty; }
    active.add(T);
    setWill(T, true);
    d.enter();
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    if (!scrollListening) {
      scrollListening = true;
      window.addEventListener('scroll', onScroll, { passive: true });
    }
    if (T.rect) T.frame(T.x, T.y, 1, T.rect.w, T.rect.h);
    handle.wake();
  };
  el.addEventListener('pointerenter', onEnter, { passive: true });
  return {
    destroy() {
      el.removeEventListener('pointerenter', onEnter);
      if (T.active) onLeave(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      rectIO.unobserve(el); ro?.unobserve(el); byEl.delete(el);
    },
  };
}
