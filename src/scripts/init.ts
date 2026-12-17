/* init.ts — loaded once by Base.astro on every page (cross-document view transitions, no client router, so this runs
   on each page load). It wires the engines to the markup through data attributes; parts never call engines at load
   themselves unless they need their own choreography.
     .va-card--live, .bg-grid--live        follow the one examination light (light.ts track())
     [data-enter], [data-enter-load]       the section's entrance, once (entrances.ts, motion.css)
     [data-reveal="head"|"fade"]           the heading reveal and body fades (heading-reveal.ts)
     .va-plate[data-plate]                 the organ plates (plates.ts)
     [data-theme-toggle] …                 the Display settings (theme.ts)
     .va-living, [data-scroll-rise]        the living light and the footer ground's scroll-tied rise (living-light.ts)
     [data-tick="bar"]                     the phone action bar's short status (ActionBar.astro's own script, clock-hook.ts)
     [data-clock]                          the time lines: ONE clock, src/lib/clock-client.ts startClock(), redraws
                                           them at load and each minute (clock-hook.ts never touches them)
   Exports the engines for parts with their own scripts. */
import { ready, $$ } from './env';
import { track } from './light';
import { setupEntrances } from './entrances';
import { setupHeadingReveal } from './heading-reveal';
import { setupPlates } from './plates';
import { setupSettings } from './theme';
import { startClock } from '../lib/clock-client';
import { setupLivingLight } from './living-light';

export { track } from './light';
export { loop, time } from './loop';
export { scrollProgress } from './scroll-progress';
export { plateEnter, setupPlates, lightPlate } from './plates';
export { setupEntrances } from './entrances';
export { setupHeadingReveal } from './heading-reveal';
export { tween, ease } from './ease';
export { registerClock, onMinute } from './clock-hook';
export { setTheme, setTextSize, setSound, settings } from './theme';
export { env } from './env';
export { setupLivingLight } from './living-light';

const num = (v: string | undefined, d: number): number => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

/* a live card's section keeps its cards' layers warm while the pointer is inside it (finish.css [data-warm]) */
const warmed = new WeakSet<Element>();
function warm(card: HTMLElement): void {
  const host = card.closest('section') ?? card.parentElement;
  if (!host || warmed.has(host)) return;
  warmed.add(host);
  const mark = (on: boolean): void => {
    host.querySelectorAll<HTMLElement>('.va-card--live').forEach((c) => c.toggleAttribute('data-warm', on));
  };
  host.addEventListener('pointerenter', (e) => {
    const kind = (e as PointerEvent).pointerType;
    if (kind === 'mouse' || kind === 'pen') mark(true);
  });
  host.addEventListener('pointerleave', () => mark(false));
}
function wireLight(scope: ParentNode): void {
  $$('.va-card--live, .bg-grid--live', scope).forEach((el) => {
    if (el.dataset.lightWired) return;
    el.dataset.lightWired = '1';
    track(el);
    if (el.classList.contains('va-card--live')) warm(el);
  });
}
/** Wires everything inside scope (the whole page at load; parts that add markup later may call it on their node). */
export function wire(scope: ParentNode = document): void {
  wireLight(scope);
  setupEntrances(scope);
  setupPlates(scope);
  setupLivingLight(scope);
}

ready(() => {
  setupSettings();
  startClock();
  wire(document);
  // the heading reveal measures line breaks, so it waits for the fonts
  const heads = (): void => { window.setTimeout(() => setupHeadingReveal(document), 60); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(heads, heads); else heads();
});
