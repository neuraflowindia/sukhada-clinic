/* living-light.ts — wakes the living light (parts/LivingGround.astro). No per-frame work: CSS runs every movement;
   this file only switches it.
     .va-living   data-live="on" while the band is on screen (with a 10% margin) and the tab is visible; otherwise the
                  drift pauses where it is. Under reduced motion and on the lite tier CSS keeps the pools still.
     [data-scroll-rise]
                  where the browser has scroll-driven animations (animation-timeline: view()) CSS raises it from the
                  scroll; elsewhere it gets .is-rise once, as it comes into view, and plays once (600 ms). Reduced
                  motion: CSS shows it in place. (The seams' stitch draws once through the entrance engine.) */
import { $$, root } from './env';

const stillMotion = (): boolean => root.dataset.motion === 'reduce' || root.dataset.tier === 'lite';
const scrollTimelines = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()');

const onScreen = new Set<HTMLElement>();
let liveIO: IntersectionObserver | null = null;
let riseIO: IntersectionObserver | null = null;

function apply(el: HTMLElement): void {
  const on = !document.hidden && onScreen.has(el) && !stillMotion();
  if ((el.dataset.live === 'on') !== on) el.dataset.live = on ? 'on' : 'off';
}

function wireLiving(scope: ParentNode): void {
  const grounds = $$('.va-living', scope).filter((el) => !el.dataset.liveWired);
  if (!grounds.length || !('IntersectionObserver' in window)) return; /* no observer: the pools rest still */
  liveIO ??= new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) onScreen.add(el); else onScreen.delete(el);
      apply(el);
    });
  }, { rootMargin: '10% 0px' });
  grounds.forEach((el) => { el.dataset.liveWired = '1'; liveIO!.observe(el); });
}

function wireRise(scope: ParentNode): void {
  if (scrollTimelines) return; /* CSS raises them from the scroll */
  const els = $$('[data-scroll-rise]', scope).filter((el) => !el.classList.contains('is-rise'));
  if (!els.length) return;
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-rise')); return; }
  const io = riseIO ?? new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-rise');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -20% 0px' });
  riseIO = io;
  els.forEach((el) => io.observe(el));
}

let globalWired = false;
/** Wires the living grounds and the scroll-tied rise inside scope (init.ts calls it through wire()). */
export function setupLivingLight(scope: ParentNode = document): void {
  wireLiving(scope);
  wireRise(scope);
  if (globalWired) return;
  globalWired = true;
  const all = (): void => { $$('.va-living').forEach(apply); };
  document.addEventListener('visibilitychange', all);
  /* the motion setting or the measured tier can change after load (env.ts keeps the attributes current) */
  new MutationObserver(all).observe(root, { attributes: true, attributeFilter: ['data-motion', 'data-tier'] });
}
