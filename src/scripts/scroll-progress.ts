/* scroll-progress.ts — scrollProgress(el, fn) calls fn(p) with p from 0 (the element's top meets the bottom of the
   screen) to 1 (its bottom leaves the top), only while it is on the screen. Prefer CSS `animation-timeline: view()`
   for anything that is purely visual (it runs on the compositor); use this only where a script must know.
   Weight rules (notes/board-lag-diagnosis.md): no layout is read in a frame. The element's place on the page is read
   from IntersectionObserver entries (which the browser hands over without a forced layout) and kept in page
   coordinates; its height comes from a ResizeObserver; each frame works p out from scrollY alone. The scroll
   listener only asks for a frame, and exists only while a registered element is on the screen. */
interface Entry { el: Element; fn: (p: number) => void; visible: boolean; top: number; h: number; p: number; }
const entries = new Set<Entry>();
let raf = 0;
let listening = false;

function run(): void {
  raf = 0;
  const vh = window.innerHeight, sy = window.scrollY;
  entries.forEach((E) => {
    if (!E.visible) return;
    const top = E.top - sy;
    const p = Math.min(1, Math.max(0, (vh - top) / (vh + E.h)));
    if (p !== E.p) { E.p = p; try { E.fn(p); } catch (e) { console.error(e); } }
  });
}
function kick(): void { if (!raf) raf = requestAnimationFrame(run); }
function listen(): void {
  const want = [...entries].some((E) => E.visible);
  if (want === listening) return;
  listening = want;
  if (want) { window.addEventListener('scroll', kick, { passive: true }); window.addEventListener('resize', kick, { passive: true }); }
  else { window.removeEventListener('scroll', kick); window.removeEventListener('resize', kick); }
}
const io = new IntersectionObserver((list) => {
  list.forEach((en) => entries.forEach((E) => {
    if (E.el !== en.target) return;
    E.visible = en.isIntersecting;
    E.top = en.boundingClientRect.top + window.scrollY;
    E.h = en.boundingClientRect.height;
  }));
  listen(); kick();
}, { rootMargin: '40px 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });
const ro = typeof ResizeObserver !== 'undefined'
  ? new ResizeObserver((list) => list.forEach((r) => entries.forEach((E) => { if (E.el === r.target) E.h = r.borderBoxSize?.[0]?.blockSize ?? E.h; })))
  : null;

export function scrollProgress(el: Element, fn: (p: number) => void): { destroy(): void } {
  const E: Entry = { el, fn, visible: false, top: 0, h: 0, p: -1 };
  entries.add(E); io.observe(el); ro?.observe(el);
  return { destroy() { entries.delete(E); if (![...entries].some((x) => x.el === el)) { io.unobserve(el); ro?.unobserve(el); } listen(); } };
}
