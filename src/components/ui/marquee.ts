/* marquee.ts — the engine of ui/Marquee.astro (chunk 06 plan §4.3, §5 timeline M).
   One number drives everything: `x`, how many pixels the row has travelled. Each frame the one layer (the list) is moved to
   translate3d(−(x mod total)): `total` is the length of the real cards, and copies of the first few stand behind the
   last one, so any x, forwards or back, shows a full row. The frames come from the site's one shared clock (loop.ts),
   which counts seconds (never frames), sleeps off-screen and on a hidden tab, and carries on from where it stopped.
   The speed at any moment is the sum of:
     cruise    32 px/s × `rate`; rate goes 1 → 0 in 160 ms and 0 → 1 in 240 ms (from wherever it is). It is 0 while a
               mouse is over a card (a card, not a gap: worked out from x every frame, so it is also right when a card
               slides under a resting pointer), while a finger or button holds the row, and while the keyboard's focus is
               on the row or one of its buttons;
     momentum  what a drag had left at release; it decays to nothing in about 900 ms, so the row lands back on the cruise;
     presses   each press of a button (or ← → on the row) adds one card's length over 520 ms; quick presses add up.
   Dragging (mouse, finger, pen) and a trackpad's sideways wheel move the row one to one.
   Under reduced motion the script steps back to the plain scroller of Marquee.astro (native scrolling, the buttons jump one
   card, nothing moves by itself). When every card fits on the screen nothing moves and the buttons hide.

   Markup contract (Marquee.astro writes it):
     [data-marquee]            the window (id); data-mq="on" while it moves, data-mq-drag while it is dragged
       [data-mq-track]         the list, the one moving layer
         [data-mq-card]        each real card; [data-mq-copy] the copies made here
     [data-mq-prev], [data-mq-next]   round buttons anywhere on the page, with aria-controls="<the window's id>" */
import { loop, type LoopHandle } from '../../scripts/loop';
import { ease } from '../../scripts/ease';
import { env, onEnvChange, ready, $$ } from '../../scripts/env';

const CRUISE = 32;          // px/s, right to left
const STOP_S = 0.16;        // the cruise easing to rest
const GO_S = 0.24;          // and back
const DECAY_S = 0.22;       // time constant of the momentum: 2% left after about 0.9 s
const PRESS_S = 0.52;       // one card, by button
const MAX_FLING = 3600;     // px/s
const SLOP_MOUSE = 4;       // px before a drag commits
const SLOP_TOUCH = 8;
const mod = (a: number, n: number): number => ((a % n) + n) % n;

function setup(view: HTMLElement): void {
  const track = view.querySelector<HTMLElement>('[data-mq-track]');
  const cards = $$<HTMLElement>('[data-mq-card]', view);
  const n = cards.length;
  if (!track || !n) return;
  const buttons = (kind: 'prev' | 'next'): HTMLButtonElement[] => (view.id ? $$<HTMLButtonElement>(`[data-mq-${kind}][aria-controls="${CSS.escape(view.id)}"]`) : []);
  const prev = buttons('prev');
  const next = buttons('next');

  /* ---------- geometry ---------- */
  let step = 0;             // one card and one gap
  let cardW = 0;
  let total = 0;            // the real cards' length, gaps included
  let roomT = 0;
  let roomB = 0;
  let copies = 0;
  let on = false;           // moving (else the plain scroller)
  let x = 0;
  let drawn = NaN;

  const draw = (): void => {
    if (!on || x === drawn) return;
    drawn = x;
    track.style.transform = `translate3d(${(-mod(x, total)).toFixed(3)}px, 0, 0)`;
  };
  const addCopies = (want: number): void => {
    for (; copies < want; copies++) {
      const c = cards[copies % n]!.cloneNode(true) as HTMLElement;
      c.removeAttribute('data-mq-card');
      c.setAttribute('data-mq-copy', '');
      c.setAttribute('aria-hidden', 'true');
      c.inert = true;
      track.append(c);
    }
  };
  const measure = (): void => {
    const width = view.clientWidth;
    if (!width) return;
    const a = cards[0]!.getBoundingClientRect();
    const was = step;
    cardW = a.width;
    step = n > 1 ? cards[1]!.getBoundingClientRect().left - a.left : cardW;
    total = step * n;
    const cs = getComputedStyle(view);
    roomT = parseFloat(cs.paddingTop) || 0;
    roomB = parseFloat(cs.paddingBottom) || 0;
    const fits = total - (step - cardW) <= width;
    [...prev, ...next].forEach((b) => { b.hidden = fits; });
    const moving = !env.reduce && !fits;
    if (moving) addCopies(Math.ceil(Math.max(width, window.screen.width) / step) + 1);
    if (moving !== on) change(moving);
    else if (on && was && was !== step) x = (x / was) * step;     // resized: the same card stays where it was
    draw();
  };
  /* between the plain scroller and the moving row, keeping the place */
  const change = (moving: boolean): void => {
    if (moving) {
      const inset = parseFloat(getComputedStyle(track).paddingLeft) || 0;
      x = view.scrollLeft - inset;
      view.scrollLeft = 0;
      on = true;
      view.dataset.mq = 'on';
      drawn = NaN;
      handle.wake();
    } else {
      on = false;
      halt();
      delete view.dataset.mq;
      track.style.transform = '';
      const inset = parseFloat(getComputedStyle(track).paddingLeft) || 0;
      view.scrollLeft = mod(Math.round((x + inset) / step), n) * step;
    }
  };

  /* ---------- the speed ---------- */
  let rate = 1;
  let ramp = { from: 1, to: 1, t: 0 };
  let momentum = 0;                               // px/s
  let presses: Array<{ dist: number; t: number }> = [];
  let inside = false;                             // a mouse is in the window
  let mx = 0;
  let my = 0;
  let held = false;                               // a finger or button is down on the row
  let dragging = false;
  let focused = false;                            // the keyboard is on the row or its buttons
  const halt = (): void => { momentum = 0; presses = []; held = false; dragging = false; view.removeAttribute('data-mq-drag'); };

  const overCard = (): boolean => {
    if (!inside) return false;
    const r = view.getBoundingClientRect();
    return my >= r.top + roomT && my <= r.bottom - roomB && mod(mx - r.left + x, step) <= cardW;
  };

  const frame = (_t: number, dt: number): boolean => {
    if (!on) return false;
    if (dragging) { draw(); return true; }
    const to = held || focused || overCard() ? 0 : 1;
    if (to !== ramp.to) ramp = { from: rate, to, t: 0 };
    if (rate !== ramp.to) {
      ramp.t += dt;
      const k = Math.min(1, ramp.t / (ramp.to ? GO_S : STOP_S));
      rate = k >= 1 ? ramp.to : ramp.from + (ramp.to - ramp.from) * (1 - (1 - k) ** 2);
    }
    if (momentum) {
      const keep = Math.exp(-dt / DECAY_S);
      x += momentum * DECAY_S * (1 - keep);       // the exact distance, whatever the frame's length
      momentum *= keep;
      if (Math.abs(momentum) < 2) momentum = 0;
    }
    x += CRUISE * rate * dt;
    if (presses.length) {
      presses.forEach((p) => {
        const a = ease.inOut(Math.min(1, p.t / PRESS_S));
        p.t += dt;
        x += p.dist * (ease.inOut(Math.min(1, p.t / PRESS_S)) - a);
      });
      presses = presses.filter((p) => p.t < PRESS_S);
    }
    const still = ramp.to === 0 && rate === 0 && !momentum && !presses.length;   // never while it is about to set off (a first frame can be 0 ms long)
    if (still) { const dpr = window.devicePixelRatio || 1; x = Math.round(x * dpr) / dpr; }   // at rest the words sit on whole pixels
    draw();
    return !still || inside;                      // a resting pointer is watched: the page may scroll from under it
  };
  const handle: LoopHandle = loop(frame, view);

  /* ---------- the mouse over a card ---------- */
  const mouse = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    inside = true; mx = e.clientX; my = e.clientY;
    if (on) handle.wake();
  };
  view.addEventListener('pointerenter', mouse);
  view.addEventListener('pointermove', mouse);
  view.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { inside = false; if (on) handle.wake(); } });

  /* ---------- dragging ---------- */
  let pid = -1;
  let x0 = 0;
  let from = 0;
  let trail: Array<{ x: number; t: number }> = [];
  view.addEventListener('pointerdown', (e) => {
    if (!on || pid !== -1 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pid = e.pointerId; x0 = e.clientX;
    trail = [{ x: e.clientX, t: e.timeStamp }];
    held = true; momentum = 0;                    // a finger on the row stops it, as it would a real one
    handle.wake();
  });
  view.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    if (!dragging) {
      if (Math.abs(e.clientX - x0) < (e.pointerType === 'mouse' ? SLOP_MOUSE : SLOP_TOUCH)) return;
      dragging = true; presses = [];
      x0 = e.clientX; from = x;                   // from the live place: no jump when it commits
      view.setAttribute('data-mq-drag', '');
      try { view.setPointerCapture(pid); } catch { /* the pointer is gone */ }
    }
    trail.push({ x: e.clientX, t: e.timeStamp });
    if (trail.length > 8) trail.shift();
    x = from - (e.clientX - x0);
    handle.wake();
  });
  const release = (e: PointerEvent): void => {
    if (e.pointerId !== pid) return;
    pid = -1; held = false;
    if (dragging) {
      dragging = false;
      view.removeAttribute('data-mq-drag');
      /* the speed of the last 90 ms; a hand that stopped before letting go has none */
      const recent = trail.filter((p) => e.timeStamp - p.t <= 90);
      const a = recent[0];
      const b = recent[recent.length - 1];
      const v = e.type === 'pointerup' && a && b && b.t > a.t ? (-(b.x - a.x) / (b.t - a.t)) * 1000 : 0;
      rate = 0; ramp = { from: 0, to: 0, t: 0 };
      momentum = Math.max(-MAX_FLING, Math.min(MAX_FLING, v));
    }
    handle.wake();
  };
  /* on the window: a press that never became a drag may end outside the row */
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  /* ---------- a trackpad's sideways movement (its own glide comes with it) ---------- */
  view.addEventListener('wheel', (e) => {
    if (!on || e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();                           // never the browser's "back"
    momentum = 0;
    x += e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.clientWidth : 1);
    handle.wake();
  }, { passive: false });

  /* ---------- the buttons and the arrow keys ---------- */
  const go = (dir: 1 | -1): void => {
    if (on) { presses.push({ dist: dir * step, t: 0 }); handle.wake(); return; }
    const end = view.scrollWidth - view.clientWidth;
    const at = view.scrollLeft;
    view.scrollLeft = dir > 0 ? (at >= end - 2 ? 0 : at + step) : (at <= 2 ? end : at - step);
  };
  prev.forEach((b) => b.addEventListener('click', () => go(-1)));
  next.forEach((b) => b.addEventListener('click', () => go(1)));
  view.addEventListener('keydown', (e) => {
    if (!on || e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    focused = true;
    go(e.key === 'ArrowRight' ? 1 : -1);
  });
  [view, ...prev, ...next].forEach((el) => {
    el.addEventListener('focusin', () => { focused = el.matches(':focus-visible'); if (on) handle.wake(); });
    el.addEventListener('focusout', () => { focused = false; if (on) handle.wake(); });
  });

  onEnvChange(measure);
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(measure); ro.observe(view); ro.observe(cards[0]!); }
  else window.addEventListener('resize', measure);
  measure();
}

/** Wires every [data-marquee] in scope once, when its section comes within a screen and a half: measuring the row draws
    all its cards, which would hold up the first screen for nothing. (The section is watched, not the row: a section that is
    not drawn yet gives its insides no place.) */
export function setupMarquees(scope: ParentNode = document): void {
  $$('[data-marquee]', scope).forEach((el) => {
    if (el.dataset.mqWired) return;
    el.dataset.mqWired = '1';
    if (typeof IntersectionObserver === 'undefined') { setup(el); return; }
    const io = new IntersectionObserver((list) => {
      if (!list.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setup(el);
    }, { rootMargin: '150% 0px' });
    io.observe(el.closest('section') ?? el);
  });
}

ready(() => setupMarquees());
