/* plates.ts — the rendered organ plates: the entrance line → form → colour, the examination light, tilt, examination
   (pointer, keyboard, tap) and the regions the finder lights. The markup is drawn by the server (the art Plate
   component; contract in motion.css); this module only switches classes and moves two small layers by transform.
   Rebuilt to the measured weight rules (notes/board-lag-diagnosis.md):
   - a plate lives ONLY while it is examined (pointer over it, keyboard focus, or a tap on touch screens); there is no
     "comes alive while passing the middle of the screen" (focusExam is gone); a tapped plate rests again when it
     leaves the screen, so nothing runs off screen;
   - the living state is CSS (opacity glows; the heart's beat and the lungs' breath scale the one picture layer);
   - the light and the tilt follow the pointer only while it is over the plate (light.ts: listeners on enter/leave,
     cached rectangle, time-based easing, will-change only while moving);
   - the entrance: data-plate-enter="draw" plays Draw (the main contours draw, 700 ms) → Form (the porcelain form
     rises, 250 ms) → Colour (the colour floods in, 400 ms from 150 ms) when the plate is first reached, or when
     plateEnter() is called by a section's own choreography (data-plate-enter="manual"); data-plate-delay staggers
     plates. At most about 30 stroked paths draw at once on the whole page: a plate waits its turn when more are
     drawing. The device's reduced-motion setting: a 200 ms cross-fade, lit and still. The lighter tier: no pointer
     light, no tilt, and the entrance is a single fade. */
import { env, $$ } from './env';
import { track } from './light';

/* ---------- the draw budget: about 30 stroked paths drawing at once, page-wide ---------- */
const BUDGET = 30;
let drawing = 0;
const queue: Array<{ n: number; go: () => void }> = [];
function takeBudget(n: number): Promise<void> {
  return new Promise((resolve) => {
    const go = (): void => { drawing += n; resolve(); };
    if (drawing === 0 || drawing + n <= BUDGET) go(); else queue.push({ n, go });
  });
}
function giveBack(n: number): void {
  drawing = Math.max(0, drawing - n);
  while (queue.length && (drawing === 0 || drawing + queue[0]!.n <= BUDGET)) queue.shift()!.go();
}

/* ---------- one plate ---------- */
const STEP = { line: 700, form: 250 };
const wait = (ms: number): Promise<void> => new Promise((r) => window.setTimeout(r, ms));
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** Plays one plate's entrance (Draw → Form → Colour). Resolves when it rests in colour (or in line, for line plates). */
export async function plateEnter(plate: HTMLElement, delay = 0): Promise<void> {
  if (plate.dataset.plateEntered) return;
  plate.dataset.plateEntered = '1';
  const lineOnly = plate.dataset.plateRest === 'line';
  const drawn = $$('.va-plate-line > path', plate);
  drawn.forEach((p, i) => p.style.setProperty('--i', String(Math.min(i, 6))));
  if (env.reduce || env.lite) {
    /* reduced motion: a 200 ms cross-fade; the lighter tier: one fade of the resting state, no drawing */
    plate.classList.add('is-pre', 'is-fade'); await frame();
    if (delay && !env.reduce) await wait(delay);
    plate.classList.add('is-line', 'is-colour'); plate.classList.remove('is-pre');
    await wait(env.reduce ? 260 : 520); plate.classList.remove('is-line', 'is-colour', 'is-fade');
    return;
  }
  plate.classList.add('is-pre');
  if (delay) await wait(delay);
  await takeBudget(drawn.length);
  await frame();
  plate.classList.add('is-line');
  if (lineOnly) { await wait(STEP.line + 220); giveBack(drawn.length); plate.classList.remove('is-pre', 'is-line'); return; }
  await wait(STEP.line);
  giveBack(drawn.length);
  plate.classList.add('is-form');
  await wait(STEP.form);
  /* the colour picture may still be on its way (first-screen plates start before load): wait for it, briefly */
  const pic = plate.querySelector<HTMLImageElement>('img');
  if (pic && !pic.complete) await Promise.race([pic.decode().catch(() => undefined), wait(1200)]);
  plate.classList.add('is-colour');
  plate.classList.remove('is-pre');
  await wait(700);
  plate.classList.remove('is-line', 'is-form', 'is-colour');
}

/** Lights a plate's named region (the finder's chips: plates.yaml regions), the whole plate at low strength ('all'),
    or nothing (null). Opacity only (420 ms); the regions are drawn by the server (art Plate component). Several
    names may be given, separated by spaces. Returns false when the plate has no such region (the caller may then
    light the whole plate). */
export function lightPlate(plate: Element | null, region: string | null): boolean {
  if (!(plate instanceof HTMLElement)) return false;
  const want = new Set((region ?? '').split(/\s+/).filter(Boolean));
  let found = want.size === 0;
  $$('.va-plate-region', plate).forEach((r) => {
    const on = want.has(r.dataset.region ?? '');
    if (on) found = true;
    r.classList.toggle('is-lit', on);
  });
  if (want.size) plate.setAttribute('data-lit', [...want].join(' '));
  else plate.removeAttribute('data-lit');
  return found;
}

/* a tapped plate rests again as soon as it leaves the screen */
const restIO = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (en.isIntersecting) return;
    restIO.unobserve(en.target);
    (en.target as HTMLElement).dispatchEvent(new CustomEvent('site:plate-rest'));
  });
});

function mountPlate(plate: HTMLElement): void {
  if (plate.dataset.plateWired) return;
  plate.dataset.plateWired = '1';
  const stage = plate.querySelector<HTMLElement>('.va-plate-stage') ?? plate;
  const lightEl = plate.querySelector<HTMLElement>('.va-plate-light > i');
  const tilt = plate.hasAttribute('data-plate-tilt');
  let examined = false;

  const setExamined = (on: boolean): void => {
    if (examined === on) return;
    examined = on;
    plate.classList.toggle('is-examined', on);
    if (on) restIO.observe(plate); else { restIO.unobserve(plate); stage.style.transform = ''; }
  };

  /* the examination light and tilt: only while the pointer is over the plate (mouse and trackpad) */
  if (lightEl || tilt) {
    track(stage, {
      from: (w, h) => [w * 0.3, h * 0.2],   // the light starts at its resting place by the window
      layers: () => [lightEl, tilt && env.laptop ? stage : null],
      onFrame: (x, y, _near, w, h) => {
        if (lightEl) lightEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        if (tilt && examined && env.laptop) {
          const mx = Math.min(1, Math.max(0, x / w)), my = Math.min(1, Math.max(0, y / h));
          stage.style.transform = `translateY(-4px) perspective(1100px) rotateY(${((mx - 0.5) * 5).toFixed(2)}deg) rotateX(${((0.5 - my) * 5).toFixed(2)}deg)`;
        }
      },
      onLeave: () => { if (lightEl) lightEl.style.transform = ''; stage.style.transform = ''; },
    });
  }

  /* examination: hover (mouse), keyboard focus, tap */
  const mouseLike = (e: PointerEvent): boolean => e.pointerType === 'mouse' || e.pointerType === 'pen';
  plate.addEventListener('pointerenter', (e) => { if (mouseLike(e)) setExamined(true); });
  plate.addEventListener('pointerleave', (e) => { if (mouseLike(e) && !plate.matches(':focus-within')) setExamined(false); });
  plate.addEventListener('focusin', () => setExamined(true));
  plate.addEventListener('focusout', (e) => { if (!plate.contains(e.relatedTarget as Node | null)) setExamined(false); });
  plate.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') setExamined(!examined); });
  plate.addEventListener('site:plate-rest', () => setExamined(false));

  /* the entrance: first-screen plates (data-plate-load) play on load; others are armed as they come within 15% of a
     screen (blank only if still below it) and play when a quarter is visible. A plate already on the screen when it
     is armed stays as it is (in colour). */
  if (plate.dataset.plateEnter !== 'draw') return;
  const delay = Number(plate.dataset.plateDelay || 0);
  if (plate.hasAttribute('data-plate-load')) {
    const go = (): void => { void plateEnter(plate, delay); };
    go();   // at once (not at the load event); plateEnter waits for the colour picture itself
    return;
  }
  armIO.observe(plate);
}

const runIO = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (!en.isIntersecting) return;
    runIO.unobserve(en.target);
    const plate = en.target as HTMLElement;
    void plateEnter(plate, Number(plate.dataset.plateDelay || 0));
  });
}, { threshold: 0.25 });
const armIO = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (!en.isIntersecting) return;
    armIO.unobserve(en.target);
    if (en.boundingClientRect.top < window.innerHeight - 4) return;
    (en.target as HTMLElement).classList.add('is-pre');
    runIO.observe(en.target);
  });
}, { rootMargin: '0px 0px 15% 0px' });

/** Wires every plate in scope (safe to call again). */
export function setupPlates(scope: ParentNode = document): void {
  $$('.va-plate[data-plate]', scope).forEach(mountPlate);
}
