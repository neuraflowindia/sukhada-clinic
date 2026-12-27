/* env.ts — what every engine needs to know about the visitor's device, set before first paint by the inline script
   in Base.astro and kept current here:
     html[data-motion="reduce"|"full"]  the device's own reduced-motion setting (never a control on the page; rule 10.9)
     html[data-tier="lite"|"full"]      the automatic lighter tier (weight rule 11): reduced motion, or 4 processor cores
                                        or fewer, or 4 GB of memory or less (set before first paint), or a frame rate
                                        below 45 a second on average over the first second after load (measured here,
                                        once). Pointer lights and tilt rest still and lit; glass becomes paper; the
                                        draw-ins (plates, engravings) become one fade. Entrances stay (short).
   Storage keys (the visitor's own device; a blocked storage only means the choice lasts this visit). */
export const root = document.documentElement;

export const KEYS = {
  theme: 'site.theme',
  textSize: 'site.textSize',
  lang: 'site.lang',
  sound: 'site.sound',
} as const;

export const store = {
  get(k: string): string | null {
    try { return window.localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string): void {
    try { window.localStorage.setItem(k, v); } catch { /* storage blocked: the choice lasts this visit */ }
  },
};

const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
const mqLaptop = window.matchMedia('(min-width: 900px)');

type Nav = Navigator & { deviceMemory?: number };
function lowEnd(): boolean {
  const n = navigator as Nav;
  /* An iPhone or iPad always says it has 4 cores, however strong it is: there the frame-rate test below decides alone.
     (The first-paint script in Base.astro holds the same rule.) */
  const counts = !CSS.supports('-webkit-touch-callout', 'none');
  return (counts && typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 4)
    || (typeof n.deviceMemory === 'number' && n.deviceMemory <= 4);
}

export const env = {
  /** The device asks for less motion. */
  get reduce(): boolean { return root.dataset.motion === 'reduce'; },
  /** The automatic lighter tier. */
  get lite(): boolean { return root.dataset.tier === 'lite'; },
  /** A mouse or trackpad (pointer lights and tilt only exist there). */
  get fine(): boolean { return mqFine.matches; },
  /** Laptop widths (the heading reveal and tilt). */
  get laptop(): boolean { return mqLaptop.matches; },
  /** Pointer-following effects may run: fine pointer, not reduced, not the lighter tier. */
  get pointerFx(): boolean { return mqFine.matches && !this.reduce && !this.lite; },
};

const listeners = new Set<() => void>();
export function onEnvChange(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function emitEnv(): void { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

function applyMotion(): void {
  root.dataset.motion = mqReduce.matches ? 'reduce' : 'full';
  root.dataset.tier = mqReduce.matches || lowEnd() ? 'lite' : 'full';
}
mqReduce.addEventListener('change', () => { applyMotion(); emitEnv(); });

/* the frame-rate test: one second of frames right after load, once; below 45 a second → the lighter tier */
function measureFrames(): void {
  if (root.dataset.tier === 'lite' || document.hidden) return;
  let n = 0;
  const t0 = performance.now();
  const step = (t: number): void => {
    n++;
    if (document.hidden) return;                          // a hidden tab says nothing about the device
    if (t - t0 < 1000) { requestAnimationFrame(step); return; }
    const fps = (n - 1) / ((t - t0) / 1000);
    if (fps < 45) { root.dataset.tier = 'lite'; root.dataset.tierReason = 'frames'; emitEnv(); }
  };
  requestAnimationFrame(step);
}
if (document.readyState === 'complete') measureFrames(); else window.addEventListener('load', measureFrames, { once: true });
mqFine.addEventListener('change', emitEnv);

/** Runs fn once the document has finished parsing (module scripts already run then; this guards odd orders). */
export function ready(fn: () => void): void {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
  else fn();
}

export const $$ = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = document): T[] => Array.from(scope.querySelectorAll<T>(sel));
