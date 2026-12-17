/* carousel.ts — the engine of ui/Carousel.astro (chunk 05 plan §7.6, D-048; chunk 06 reuses it).
   One number drives everything: `pos`, the index (a real number) of the card at the centre. Each card sits at its
   wrapped distance d from it (−n/2 ≤ d < n/2), so the ninth card glides on to the first with no jump: a card leaving
   on one side fades out before it reappears, faded, on the other. Per card: x = d × step, lifted 6 px at the centre,
   scale 1 → 0.94 and opacity 1 → 0.7 as |d| goes 0 → 1, then opacity 0.7 → 0 as |d| goes 1 → 1.5 (beyond that the card
   is not painted). Transforms only; the track never scrolls (no inner scroller).
   Moving by itself: each card stays its own dwell (data-dwell, ms: 5 s + 0.2 s a word, at least 8 s), then the row
   glides one card (900 ms, --ease-inout). The dwell is counted only while it may run: not while the pointer is over
   the carousel, not while anything in it has focus, not for 10 s after a touch or a button press, not while the
   carousel is off the screen, not on a hidden tab, never under the device's reduced-motion setting (env.ts). The
   frames come from the site's one shared clock (loop.ts), which sleeps off-screen and on hidden tabs.
   Swipe (touch and pen): 10 px of sideways movement commits to a drag, which then follows the finger 1:1; a flick
   over 0.3 px/ms or a drag over half a card advances one card in the flick's direction, decided by the velocity's
   sign (apple-design §6); the card then springs home carrying the finger's speed, slightly under-damped (a flick
   carried momentum), and can be grabbed again mid-flight (every motion starts from the live `pos`).
   Reduced motion: no automatic advance; the buttons and dots cross-fade the row (opacity only).
   Accessibility: the side cards and the cards beyond are aria-hidden and inert; the list's aria-live is "off" while it
   moves by itself and "polite" once the visitor has taken over (focus, a press, reduced motion).

   Markup contract (Carousel.astro writes it):
     [data-carousel]                 the root; data-label, data-count
       [data-cs-view]                the clipped window (pointer and click target)
         [data-cs-track]             the stack (all cards share one grid cell); aria-live
           [data-cs-card]            each card; data-dwell (ms)
       [data-cs-prev] [data-cs-next] the round buttons
       [data-cs-dot]                 one per card; data-index
   CSS custom properties read from [data-cs-view]: --cs-gap (px, the visible gap between the centre card and a side
   card), --cs-side-scale (0.94). */
import { loop, type LoopHandle } from '../../scripts/loop';
import { env, onEnvChange, ready, $$ } from '../../scripts/env';

const EASE_INOUT = (t: number): number => {
  /* cubic-bezier(0.65, 0, 0.35, 1), solved for x (Newton, then bisection) — the token --ease-inout */
  const x1 = 0.65, y1 = 0, x2 = 0.35, y2 = 1;
  const bx = (u: number) => 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3;
  const by = (u: number) => 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  const dx = (u: number) => 3 * x1 * (1 - u) ** 2 + 6 * (x2 - x1) * u * (1 - u) + 3 * (1 - x2) * u * u;
  let u = t;
  for (let i = 0; i < 6; i++) { const d = dx(u); if (Math.abs(d) < 1e-6) break; u -= (bx(u) - t) / d; }
  if (u < 0 || u > 1 || Math.abs(bx(u) - t) > 1e-4) {
    let lo = 0, hi = 1; u = t;
    for (let i = 0; i < 24; i++) { if (bx(u) < t) lo = u; else hi = u; u = (lo + hi) / 2; }
  }
  return by(u);
};

const GLIDE_MS = 900;
const HOLD_MS = 10_000;
const FLICK = 0.3;        // px/ms
const SLOP = 10;          // px before a drag commits
const mqPhone = window.matchMedia('(max-width: 720px)');
const mod = (a: number, n: number): number => ((a % n) + n) % n;
const wrap = (d: number, n: number): number => { const w = mod(d + n / 2, n) - n / 2; return w; };

type Motion =
  | { kind: 'tween'; from: number; to: number; t: number; dur: number }
  | { kind: 'spring'; to: number; v: number }     // v in cards per second
  | null;

function setup(root: HTMLElement): void {
  const view = root.querySelector<HTMLElement>('[data-cs-view]');
  const track = root.querySelector<HTMLElement>('[data-cs-track]');
  const cards = $$<HTMLElement>('[data-cs-card]', root);
  const dots = $$<HTMLButtonElement>('[data-cs-dot]', root);
  const prev = root.querySelector<HTMLButtonElement>('[data-cs-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-cs-next]');
  const dotsBox = root.querySelector<HTMLElement>('[data-cs-dots]');
  const n = cards.length;
  if (!view || !track || n < 3) return;
  root.dataset.csReady = '1';

  let pos = 0;              // live value: the card at the centre
  let target = 0;           // where the row is going (an integer)
  let motion: Motion = null;
  let step = 1;             // px between card centres
  let width = 1;            // a card's layout width
  let sideScale = 0.94;
  let current = -1;         // index shown as current (aria, dots)

  /* ---------- geometry ---------- */
  const measure = (): void => {
    const cs = getComputedStyle(view);
    const gap = parseFloat(cs.getPropertyValue('--cs-gap')) || 24;
    sideScale = parseFloat(cs.getPropertyValue('--cs-side-scale')) || 0.94;
    width = cards[0].offsetWidth || 1;
    /* the visible gap between the centre card's edge and a side card's scaled edge is exactly --cs-gap */
    step = width / 2 + (width * sideScale) / 2 + gap;
    /* phones: the dots only show where the row is (too many for 44 px targets); swipe and the buttons move it */
    const phone = mqPhone.matches;
    dotsBox?.toggleAttribute('aria-hidden', phone);
    dots.forEach((b) => { b.tabIndex = phone ? -1 : 0; });
    render();
  };

  const render = (): void => {
    for (let i = 0; i < n; i++) {
      const c = cards[i];
      const d = wrap(i - pos, n);
      const a = Math.abs(d);
      if (a >= 1.5) {
        if (c.style.visibility !== 'hidden') { c.style.visibility = 'hidden'; c.style.opacity = '0'; }
        continue;
      }
      const near = Math.min(a, 1);
      const s = 1 - (1 - sideScale) * near;
      const o = a <= 1 ? 1 - 0.3 * a : 0.7 * (1.5 - a) / 0.5;
      const y = -6 * (1 - near);
      c.style.visibility = '';
      c.style.opacity = o.toFixed(3);
      c.style.transform = `translate3d(${(d * step).toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
      c.style.zIndex = String(10 - Math.round(a * 4));
    }
  };

  /* ---------- which card is current: aria, inert, dots ---------- */
  const mark = (idx: number): void => {
    if (idx === current) return;
    current = idx;
    cards.forEach((c, i) => {
      const on = i === idx;
      c.classList.toggle('is-current', on);
      c.toggleAttribute('inert', !on);
      if (on) c.removeAttribute('aria-hidden'); else c.setAttribute('aria-hidden', 'true');
    });
    dots.forEach((b, i) => { if (i === idx) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  };

  /* ---------- the frames (one shared clock) ---------- */
  let handle: LoopHandle | null = null;
  const frame = (_t: number, dt: number): boolean => {
    if (!motion) return false;
    if (motion.kind === 'tween') {
      motion.t += dt * 1000;
      const k = Math.min(1, motion.t / motion.dur);
      pos = motion.from + (motion.to - motion.from) * EASE_INOUT(k);
      if (k >= 1) { pos = motion.to; motion = null; }
    } else {
      /* a slightly under-damped spring (damping ratio 0.8, response 0.4 s): only after a flick */
      const w = (2 * Math.PI) / 0.4;
      const zeta = 0.8;
      const h = Math.min(dt, 1 / 60);
      let steps = Math.max(1, Math.round(dt / h));
      while (steps--) {
        const acc = -w * w * (pos - motion.to) - 2 * zeta * w * motion.v;
        motion.v += acc * h;
        pos += motion.v * h;
      }
      if (Math.abs(pos - motion.to) < 0.0005 && Math.abs(motion.v) < 0.005) { pos = motion.to; motion = null; }
    }
    render();
    if (!motion) settle();
    return !!motion;
  };
  const run = (): void => {
    if (!handle) handle = loop(frame, view);
    handle.wake();
  };

  const settle = (): void => {
    /* keep the numbers small; the picture does not change (positions are wrapped) */
    pos = mod(Math.round(pos), n);
    target = pos;
    autoMoving = false;
    render();
    restartDwell();
  };

  /* ---------- going somewhere ---------- */
  const glideTo = (to: number, dur = GLIDE_MS): void => {
    target = to;
    mark(mod(to, n));
    if (env.reduce) { crossFade(to); return; }
    motion = { kind: 'tween', from: pos, to, t: 0, dur };
    run();
  };
  let fading = false;
  const crossFade = (to: number): void => {
    motion = null;
    if (fading) { pos = to; render(); return; }
    fading = true;
    const out = track.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
    out.onfinish = () => {
      pos = mod(target, n); target = pos; render();
      const back = track.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
      back.onfinish = () => { back.cancel(); out.cancel(); fading = false; };
    };
  };
  const go = (delta: number): void => {
    /* from where the row is going, so two quick presses move two cards */
    const base = motion ? target : Math.round(pos);
    glideTo(base + delta);
  };
  const goIndex = (idx: number): void => {
    const base = motion ? target : Math.round(pos);
    let delta = wrap(idx - mod(base, n), n);
    if (delta === 0) return;
    if (Math.abs(delta) === n / 2) delta = Math.abs(delta);
    glideTo(base + delta, Math.min(1400, GLIDE_MS + 120 * (Math.abs(delta) - 1)));
  };

  /* ---------- the dwell: counted only while it may run ---------- */
  let inView = false;
  let hover = false;
  let focusIn = false;
  let holdUntil = 0;
  let remaining = 0;
  let timer = 0;
  let startedAt = 0;
  let holdTimer = 0;
  const dwellOf = (idx: number): number => Number(cards[idx]?.dataset.dwell) || 8000;
  const mayRun = (): boolean => !env.reduce && inView && !document.hidden && !hover && !focusIn && !dragging && !motion
    && performance.now() >= holdUntil;
  let autoMoving = false;
  /* "off" while it moves by itself (or will, once this card's dwell is over); "polite" once the visitor has taken over */
  const live = (): void => { track.setAttribute('aria-live', mayRun() || (motion && autoMoving) ? 'off' : 'polite'); };
  const pauseDwell = (): void => {
    if (timer) { clearTimeout(timer); timer = 0; remaining = Math.max(0, remaining - (performance.now() - startedAt)); }
  };
  const resumeDwell = (): void => {
    live();
    if (timer || !mayRun()) return;
    startedAt = performance.now();
    timer = window.setTimeout(() => { timer = 0; remaining = 0; autoMoving = true; live(); go(1); }, remaining);
  };
  const restartDwell = (): void => { pauseDwell(); remaining = dwellOf(mod(Math.round(pos), n)); resumeDwell(); };
  const update = (): void => { if (mayRun()) resumeDwell(); else { pauseDwell(); live(); } };
  const hold = (): void => {
    holdUntil = performance.now() + HOLD_MS;
    clearTimeout(holdTimer);
    holdTimer = window.setTimeout(update, HOLD_MS + 20);
    update();
  };

  /* ---------- the visitor ---------- */
  /* a press holds the row for 10 s; the new card's full dwell is counted once the hold is over (settle()) */
  const press = (fn: () => void): void => { autoMoving = false; hold(); fn(); };
  prev?.addEventListener('click', () => press(() => go(-1)));
  next?.addEventListener('click', () => press(() => go(1)));
  dots.forEach((b) => b.addEventListener('click', () => press(() => goIndex(Number(b.dataset.index)))));

  /* a click on a side card's glimpse brings it to the centre (side cards are inert, so the click lands on the view) */
  view.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-cs-card].is-current')) return;
    const r = view.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    if (e.clientX < mid - width / 2) press(() => go(-1));
    else if (e.clientX > mid + width / 2) press(() => go(1));
  });
  /* a drag that ends over a link in the card never follows it */
  view.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);

  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; update(); } });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hover = false; update(); } });
  root.addEventListener('focusin', () => { focusIn = true; update(); });
  root.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Node && root.contains(e.relatedTarget)) return;
    focusIn = false; update();
  });

  /* ---------- swipe ---------- */
  let dragging = false;
  let dragged = false;
  let pid = -1;
  let x0 = 0, y0 = 0, pos0 = 0;
  let committed = false;
  let hist: Array<{ x: number; t: number }> = [];
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || pid !== -1) return;
    autoMoving = false;
    hold();
    pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; committed = false; dragged = false;
    hist = [{ x: e.clientX, t: e.timeStamp }];
  });
  view.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (!committed) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx)) { pid = -1; return; }   // the page scrolls: let it
      if (Math.abs(dx) < SLOP) return;
      committed = true; dragging = true; dragged = true;
      try { view.setPointerCapture(pid); } catch { /* the pointer is gone */ }
      motion = null;            // grabbed mid-flight: start from the live value
      pos0 = pos; x0 = e.clientX;
      update();
      return;
    }
    hist.push({ x: e.clientX, t: e.timeStamp });
    if (hist.length > 6) hist.shift();
    pos = pos0 - (e.clientX - x0) / step;
    render();
  });
  const release = (e: PointerEvent): void => {
    if (e.pointerId !== pid) return;
    pid = -1;
    if (!committed) return;
    dragging = false;
    /* the velocity at release, from the last 100 ms of movement only (a finger that stopped before lifting has none) */
    const recent = hist.filter((h) => e.timeStamp - h.t <= 100);
    const a = recent[0], b = recent[recent.length - 1];
    const v = b && a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;            // px/ms, + = finger to the right
    const moved = pos - pos0;                                                    // cards
    let to = Math.round(pos0);
    if (Math.abs(v) > FLICK) to = Math.round(pos0) + (v < 0 ? 1 : -1);          // the velocity's sign decides
    else if (Math.abs(moved) > 0.5) to = Math.round(pos0) + Math.sign(moved);
    target = to;
    mark(mod(to, n));
    if (env.reduce) { pos = to; render(); settle(); hold(); return; }
    motion = { kind: 'spring', to, v: (-v * 1000) / step };
    run();
    hold();
  };
  view.addEventListener('pointerup', release);
  view.addEventListener('pointercancel', release);

  /* ---------- off-screen, hidden tab, device setting ---------- */
  const io = new IntersectionObserver((list) => { list.forEach((en) => { inView = en.isIntersecting; }); update(); }, { threshold: 0.35 });
  io.observe(view);
  document.addEventListener('visibilitychange', update);
  onEnvChange(update);
  mqPhone.addEventListener('change', measure);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(measure).observe(view);
  else window.addEventListener('resize', measure);

  measure();
  mark(0);
  remaining = dwellOf(0);
  update();
}

/** Wires every [data-carousel] in scope once. */
export function setupCarousels(scope: ParentNode = document): void {
  $$('[data-carousel]', scope).forEach((el) => {
    if (el.dataset.csWired) return;
    el.dataset.csWired = '1';
    setup(el);
  });
}

ready(() => setupCarousels());
