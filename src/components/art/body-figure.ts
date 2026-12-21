/* body-figure.ts — the layered porcelain body (chunk 05 §7.2, §8 timeline H; BodyFigure.astro draws it).
   Two halves, both safe to import on the server (nothing touches the page at import time):
     layoutBand()         the label layout of the tall band (pure: the server draws the 1920 × 1080 defaults with it,
                          the page redraws on resize). Both doctors' heading rows start at one height and each column
                          fills downward: Dr. Arjun's labels at the height of their organs, then his other problems;
                          Dr. Meera's other problems straight under her heading, then her labels, lifted towards the
                          heading so their pointers pass her wrist rather than her hand. Labels at least 52 px apart,
                          pointers straight, never steeper than 30°, matched to the slots by the shortest total
                          length (so no two pointers cross).
     setupBodyFigure()    the page side of one figure: the assembly (timeline H: it waits for the organ atlas and the
                          vessels, and never hides what a failsafe or an earlier stage already showed), the life at
                          rest (heartbeat, circulation light, breath; CSS loops that pause off screen and on a hidden
                          tab), and the organ lighting a label, a chip or the organ itself asks for.
   Every coordinate comes from src/assets/body/body-meta.json and body-organs.json (the band's own label points are
   fractions of those organs' boxes), so a new body picture with the same file names and JSON shapes needs no change. */

/* ---------------------------------------------------------------- the label layout (pure) */

export interface LabelSpec {
  /** the label's key (its word key: thyroid, lungs, heart, …) */
  key: string;
  /** the organ point the pointer ends at, as fractions of the figure (x of its width, y of its height) */
  ax: number;
  ay: number;
}
export interface Placed {
  key: string;
  /** the chip's vertical centre, px from the figure's top */
  y: number;
  /** the chip's inner end (the edge nearest the figure), px from the figure's left */
  x: number;
  /** the organ point, px */
  ax: number;
  ay: number;
  /** the pointer: from the organ point towards the chip, px and degrees (0 = to the right) */
  len: number;
  ang: number;
}
export interface SideOpts {
  /** the least distance between two labels' centres, px */
  gap?: number;
  /** lift the labels until the lowest sits just above the lowest organ point (the column steps outward as needed) */
  lift?: boolean;
  /** the highest a label's centre may sit, px from the figure's top */
  minY?: number;
}
export interface SideLayout {
  placed: Placed[];
  /** the column the side's chips (and its heading) line up on, px from the figure's left */
  col: number;
}

const TAN30 = Math.tan(Math.PI / 6);
/** the slope a lifted column aims for (a hair under 30°, so no chip has to step out of line) */
const TAN_AIM = TAN30 * 0.97;
/** where the chips end: Dr. Arjun's at 7% of the figure's width (his column runs down past the hand, whose edge is at 10%),
    Dr. Meera's from 88% (clear of the arms, on the band) */
export const COL_A = 0.07;
export const COL_M = 0.88;
/** the farthest out a lifted column may step (Dr. Meera's side), in figure widths */
const COL_M_MAX = 0.98;
/** the longest pointer a lifted column may draw, px (the brief: about 220) */
const MAX_LEN = 224;
/** the gap between a pointer's end and its chip, px */
const PTR_GAP = 8;
/** a chip is 44 px tall: its centre sits 22 px below its top */
const CHIP_HALF = 22;
/** from a heading's bottom edge to the first chip's centre */
const HEAD_TO_CHIP = 12 + CHIP_HALF;
/** the distance between rows of a stacked chip list */
const ROW = 52;

type Item = { key: string; i: number; ax: number; ay: number; want: number };

/** every ordering of a short list (the matching below tries them all; clusters hold at most a handful of labels) */
function* orders<T>(list: T[]): Generator<T[]> {
  if (list.length <= 1) { yield list.slice(); return; }
  for (let k = 0; k < list.length; k++) {
    const rest = [...list.slice(0, k), ...list.slice(k + 1)];
    for (const tail of orders(rest)) yield [list[k]!, ...tail];
  }
}

/** the members to the slots with the shortest total pointer length: such a matching never crosses two pointers */
function match(members: Item[], slots: number[], col: number): Item[] {
  if (members.length > 7) return [...members].sort((a, b) => a.want - b.want || a.i - b.i);
  let best: Item[] = members, bestCost = Infinity;
  for (const o of orders(members)) {
    let cost = 0;
    o.forEach((it, n) => { cost += Math.hypot(col - it.ax, slots[n]! - it.ay); });
    if (cost < bestCost - 1e-6) { bestCost = cost; best = o; }
  }
  return best;
}

/**
 * Lays out one side's labels for a figure `H` px tall (its width is H × 2/3).
 * side 'a' = Dr. Arjun, left of the figure (chips end at COL_A of the width); 'm' = Dr. Meera, right (from COL_M).
 */
export function layoutSide(specs: LabelSpec[], side: 'a' | 'm', H: number, opts: SideOpts = {}): SideLayout {
  const { gap = 52, lift = false, minY = -Infinity } = opts;
  const W = (H * 2) / 3;
  const col0 = (side === 'a' ? COL_A : COL_M) * W;
  if (!specs.length) return { placed: [], col: col0 };
  /* two labels on one organ point: the second dot sits a few px lower */
  const seen = new Map<string, number>();
  const items: Item[] = specs.map((s, i) => {
    const id = `${s.ax.toFixed(4)},${s.ay.toFixed(4)}`;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    const ax = s.ax * W, ay = s.ay * H + n * 7;
    return { key: s.key, i, ax, ay, want: ay };
  });
  /* clusters: merge neighbours closer than `gap`, centre each cluster on its members' wishes, repeat */
  let clusters: Item[][] = [...items].sort((a, b) => a.want - b.want || a.i - b.i).map((it) => [it]);
  const span = (c: Item[]) => (c.length - 1) * gap;
  const top = (c: Item[]) => c.reduce((s, x) => s + x.want, 0) / c.length - span(c) / 2;
  for (let guard = 0; guard < 50; guard++) {
    let merged = false;
    for (let k = 0; k < clusters.length - 1; k++) {
      const a = clusters[k]!, b = clusters[k + 1]!;
      if (top(b) < top(a) + span(a) + gap - 0.01) {
        clusters.splice(k, 2, [...a, ...b]);
        merged = true;
        break;
      }
    }
    if (!merged) break;
  }
  const base = clusters.map((c) => c.map((_, n) => top(c) + n * gap));
  const first = base[0]![0]!, last = base[base.length - 1]![base[base.length - 1]!.length - 1]!;
  const maxAy = Math.max(...items.map((x) => x.ay));
  /* the whole side moves as one: up (lift) as far as the 30° limit lets the column reach, never above minY */
  const assign = (s: number) => {
    const rows = new Map<Item, number>();
    clusters.forEach((c, k) => {
      const slots = base[k]!.map((y) => y + s);
      match(c, slots, col0).forEach((it, n) => rows.set(it, slots[n]!));
    });
    const needCol = side === 'm'
      ? Math.max(col0, ...items.map((it) => it.ax + Math.abs(rows.get(it)! - it.ay) / TAN_AIM + PTR_GAP))
      : Math.min(col0, ...items.map((it) => it.ax - Math.abs(rows.get(it)! - it.ay) / TAN_AIM - PTR_GAP));
    const longest = Math.max(...items.map((it) => Math.hypot(needCol - it.ax, rows.get(it)! - it.ay) - PTR_GAP));
    return { rows, needCol, longest };
  };
  const sFloor = minY - first;
  const sLift = lift ? Math.min(0, maxAy - 0.012 * H - last) : 0;
  let s = Math.max(sLift, sFloor);
  let pick = assign(s);
  if (lift && side === 'm') {
    const sEnd = Math.max(0, sFloor);
    while ((pick.needCol > COL_M_MAX * W || pick.longest > MAX_LEN) && s < sEnd) {
      s = Math.min(sEnd, s + 2);
      pick = assign(s);
    }
  }
  const col = lift && side === 'm' ? Math.min(pick.needCol, COL_M_MAX * W) : col0;
  /* pointers: never steeper than 30°; where a slot is still too far from its organ, that chip steps outward */
  const placed = items.map((it) => {
    const y = pick.rows.get(it)!;
    const dx = Math.abs(col - it.ax) - PTR_GAP;
    let x = col;
    const need = Math.abs(y - it.ay) / TAN30;
    if (dx < need) x = side === 'a' ? it.ax - need - PTR_GAP : it.ax + need + PTR_GAP;
    const ex = side === 'a' ? x + PTR_GAP : x - PTR_GAP;
    const vx = ex - it.ax, vy = y - it.ay;
    return {
      key: it.key, y: round(y), x: round(x), ax: round(it.ax), ay: round(it.ay),
      len: round(Math.hypot(vx, vy)), ang: round((Math.atan2(vy, vx) * 180) / Math.PI),
    };
  });
  return { placed, col: round(col) };
}

/** One side's labels (the layout without the band around it). */
export function placeSide(specs: LabelSpec[], side: 'a' | 'm', H: number, opts: SideOpts = {}): Placed[] {
  return layoutSide(specs, side, H, opts).placed;
}

export interface BandGroupIn {
  side: 'a' | 'm';
  /** the labels on the figure */
  specs: LabelSpec[];
  /** how many plain chips (problems without an organ in the picture) the side lists */
  more: number;
}
export interface BandGroupOut extends SideLayout {
  /** the heading's bottom edge, px from the figure's top (the same for both doctors) */
  hy: number;
  /** the top of the plain chips, px from the figure's top */
  my: number;
}

/**
 * The band's whole label layout for a figure `H` px tall: both heading rows at one height (the higher of what each
 * side needs); Dr. Arjun's plain chips under his labels, Dr. Meera's stacked straight under her heading with her
 * labels below them.
 */
export function layoutBand(groups: BandGroupIn[], H: number): BandGroupOut[] {
  const stack = (n: number) => (n ? n * ROW - 8 : 0);
  /* Dr. Meera's labels sit below her stacked chips: 20 px between the stack's foot and the first label's top */
  const belowStack = (n: number) => 12 + stack(n) + (n ? 20 : 0) + CHIP_HALF;
  const free = groups.map((g) => layoutSide(g.specs, g.side, H, { lift: g.side === 'm' }));
  const natural = groups.map((g, i) => {
    const ys = free[i]!.placed.map((p) => p.y);
    if (!ys.length) return H * 0.3;
    return g.side === 'a' ? Math.min(...ys) - HEAD_TO_CHIP : Math.min(...ys) - belowStack(g.more);
  });
  const hy = round(Math.min(...natural));
  return groups.map((g, i) => {
    if (g.side === 'a') {
      const L = free[i]!;
      const ys = L.placed.map((p) => p.y);
      return { ...L, hy, my: round(ys.length ? Math.max(...ys) + HEAD_TO_CHIP : hy + 12) };
    }
    const L = layoutSide(g.specs, 'm', H, { lift: true, minY: hy + belowStack(g.more) });
    return { ...L, hy, my: round(hy + 12) };
  });
}
const round = (n: number): number => Math.round(n * 10) / 10;

/* ---------------------------------------------------------------- the page side */

export interface BodyFigureHandle {
  /** Lights these organs (null: none). The others ease to 80%. */
  light(organs: string[] | null): void;
  /** Keeps these organs lit while their card is open, whatever the pointer does (null: let go). The others ease to 55%. */
  pin(organs: string[] | null): void;
  /** Starts the touch cue, or ends it for good (a card has been opened). */
  cue(on: boolean): void;
  /** The organ a finger means: the nearest organ that opens a card, by its centre, inside its box or within `reach` px. */
  nearest(clientX: number, clientY: number, reach?: number): HTMLElement | null;
  /** One circulation light now (pointing at the heart), on the full tier. */
  flow(): void;
  /** Skips the assembly to its settled state (a mode change mid-way). */
  settle(): void;
}

const handles = new WeakMap<HTMLElement, BodyFigureHandle>();
const doc = (): HTMLElement => document.documentElement;

const decode = (img: HTMLImageElement): Promise<void> =>
  (img.complete && img.naturalWidth ? Promise.resolve() : new Promise<void>((res) => {
    img.addEventListener('load', () => res(), { once: true });
    img.addEventListener('error', () => res(), { once: true });
  })).then(() => (img.decode ? img.decode().catch(() => undefined) : undefined));

/** Wires one [data-bf] figure (safe to call again: it returns the same handle). */
export function setupBodyFigure(root: HTMLElement): BodyFigureHandle {
  const known = handles.get(root);
  if (known) return known;
  const reduce = (): boolean => doc().dataset.motion === 'reduce';
  const lite = (): boolean => doc().dataset.tier === 'lite';
  let done = root.dataset.asm !== 'pre' && root.dataset.asm !== 'run';
  let timers: number[] = [];

  const settle = (): void => {
    timers.forEach((t) => clearTimeout(t));
    timers = [];
    root.dataset.asm = 'done';
    done = true;
    root.classList.add('is-alive');
  };

  /* ---- timeline H: the organs wait for their atlas, the vessels for their pictures ---- */
  if (root.dataset.asm === 'pre') {
    const t0 = Number(root.dataset.t0) || 0;
    const atlas = new Image();
    atlas.src = root.dataset.atlas ?? '';
    const vessels = Array.from(root.querySelectorAll<HTMLImageElement>('.bf-v img'));
    const organsReady = root.dataset.atlas ? decode(atlas) : Promise.resolve();
    const vesselsReady = Promise.all(vessels.map(decode));
    Promise.all([organsReady, vesselsReady]).then(() => {
      if (done || root.dataset.asm !== 'pre') return;
      const now = performance.now() - t0;
      if (now > 3300) { settle(); return; }   // the failsafe has shown (or is about to show) it all: never hide it again
      const at = (ms: number): number => Math.max(0, ms - now);
      const d3 = at(700);
      const d4 = at(750);
      const d5 = Math.max(at(1300), d4 + 550);
      const d5v = d5 + 200;
      const d6 = Math.max(at(2600), d5v + 1200);
      const s = root.style;
      s.setProperty('--bf-d3', `${d3}ms`);
      s.setProperty('--bf-d4', `${d4}ms`);
      s.setProperty('--bf-d5', `${d5}ms`);
      s.setProperty('--bf-d5v', `${d5v}ms`);
      if (lite()) root.dataset.asmLite = '';   // taken once: a tier change during the run must not restart it
      root.dataset.asm = 'run';
      timers.push(window.setTimeout(settle, d6));
    });
  } else if (!reduce()) {
    root.classList.add('is-alive');
  }

  /* ---- life at rest: only while on the screen and the tab is shown ---- */
  let onScreen = false;
  const sync = (): void => { root.classList.toggle('is-off', !onScreen || document.hidden); };
  const io = new IntersectionObserver((list) => { list.forEach((en) => { onScreen = en.isIntersecting; }); sync(); }, { rootMargin: '60px 0px' });
  io.observe(root);
  document.addEventListener('visibilitychange', sync);

  /* ---- organ lighting ---- */
  const organs = Array.from(root.querySelectorAll<HTMLElement>('.bf-o'));
  let pinned: string[] = [];
  const light = (names: string[] | null): void => {
    const set = new Set([...(names ?? []), ...pinned]);
    if (set.size) root.dataset.lit = [...set].join(' '); else delete root.dataset.lit;
    organs.forEach((o) => o.classList.toggle('is-lit', set.has(o.dataset.organ ?? '')));
  };
  const pin = (names: string[] | null): void => {
    pinned = names ?? [];
    if (pinned.length) root.dataset.pin = pinned.join(' '); else delete root.dataset.pin;
    organs.forEach((o) => o.classList.toggle('is-pinned', pinned.includes(o.dataset.organ ?? '')));
    light(null);
  };

  /* ---- which organ a point means ---- */
  const hitEls = Array.from(root.querySelectorAll<HTMLElement>('.bf-hit[data-problem]'));
  const nearest = (x: number, y: number, reach = 36): HTMLElement | null => {
    let best: HTMLElement | null = null, least = Infinity;
    for (const h of hitEls) {
      const r = h.getBoundingClientRect();
      if (!r.width) continue;
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      if ((inside || d <= reach) && d < least) { least = d; best = h; }
    }
    return best;
  };

  /* ---- the touch cue: at each turn of its loop the ring moves on to the next organ, which warms for a moment ---- */
  const ring = root.querySelector<HTMLElement>('.bf-cue');
  const round = (ring?.dataset.round ?? '').split(' ').filter(Boolean).map((s) => s.split(','));
  let turn = 0, hintOff = 0;
  const hint = (name: string | null): void => organs.forEach((o) => o.classList.toggle('is-hint', !!name && o.dataset.organ === name));
  const warm = (): void => {
    if (reduce() || !ring?.classList.contains('is-on')) return;
    window.clearTimeout(hintOff);
    hint(round[turn]?.[0] ?? null);
    hintOff = window.setTimeout(() => hint(null), 1300);
  };
  ring?.addEventListener('animationstart', warm);
  ring?.addEventListener('animationiteration', () => {
    turn = (turn + 1) % round.length;
    const [, x, y] = round[turn]!;
    ring.style.left = `${x}%`;
    ring.style.top = `${y}%`;
    warm();
  });
  const cue = (on: boolean): void => {
    if (!ring || !round.length) return;
    ring.classList.toggle('is-on', on);
    if (!on) { window.clearTimeout(hintOff); hint(null); }
  };
  const rings = Array.from(root.querySelectorAll<HTMLElement>('.bf-ring'));
  let flowing = 0;
  const flow = (): void => {
    if (reduce() || lite() || !done) return;
    const now = performance.now();
    if (now - flowing < 2600) return;
    flowing = now;
    rings.forEach((r) => {
      const inward = r.dataset.ring === 'veins';
      r.animate(
        inward
          ? [{ transform: 'scale(1)', opacity: 0 }, { transform: 'scale(0.86)', opacity: 1, offset: 0.15 }, { transform: 'scale(0.04)', opacity: 0 }]
          : [{ transform: 'scale(0.04)', opacity: 0 }, { transform: 'scale(0.18)', opacity: 1, offset: 0.15 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 1600, delay: inward ? 800 : 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'none' },
      );
    });
  };
  /* pointing at an organ on the figure lights it; the heart also sends one circulation light. A pinned organ stays lit */
  root.addEventListener('pointerover', (e) => {
    const o = (e.target as Element).closest<HTMLElement>('.bf-hit');
    if (!o || (e as PointerEvent).pointerType === 'touch') return;
    const names = (o.dataset.organs ?? '').split(' ').filter(Boolean);
    light(names);
    root.dispatchEvent(new CustomEvent('bf:organ', { bubbles: true, detail: { organs: names } }));
    if (names.includes('heart')) flow();
  });
  root.addEventListener('pointerout', (e) => {
    const o = (e.target as Element).closest('.bf-hit');
    const to = (e as PointerEvent).relatedTarget as Element | null;
    if (!o || (to && o.contains(to))) return;
    light(null);
    root.dispatchEvent(new CustomEvent('bf:organ', { bubbles: true, detail: { organs: [] } }));
  });

  const handle: BodyFigureHandle = { light, pin, cue, nearest, flow, settle };
  handles.set(root, handle);
  return handle;
}
