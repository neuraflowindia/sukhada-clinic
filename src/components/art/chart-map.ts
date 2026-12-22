/* chart-map.ts — the chart map's geometry (server only), worked out ONCE per pin and kept: the OpenStreetMap extract
   (src/data/map/around-the-clinic.geojson, made by scripts/make-map.mjs) projected to local metres around the pin,
   the view (the route in about the middle 55%, with room for the pin and both labels at the smallest frame, 4:3 at a
   360 px phone, 328 × 246),
   one path string per layer (only what can be seen), the route, and where the two labels sit. ChartMap.astro draws it
   in the page's language; nothing here depends on words. */

export type Pt = [number, number];
export type Side = 'left' | 'right' | 'up' | 'down';
interface Feature { properties: { kind: string; class?: string }; geometry: { type: string; coordinates: unknown } }
interface Extract { meta: { pin: { lat: number; lng: number }; halfWidthM: number; halfHeightM: number }; features: Feature[] }

export interface ChartGeometry {
  /** the view (W × H metres, the route and labels) and the whole drawing (OW × OH), and the view's centre in it */
  camera: { W: number; H: number; OW: number; OH: number; cx: number; cy: number };
  layers: { blocks: string; parks: string; water: string; river: string; lane: string; street: string; major: string };
  routeD: string;
  /** in the drawing's own units */
  start: Pt; door: Pt;
  /** each point's offset from the view's centre, in metres (the labels and the pin are placed from it) */
  startFrom: { dx: number; dy: number }; doorFrom: { dx: number; dy: number };
  /** each point's place in the view, in % (to lean labels inwards near the view's sides) */
  startAt: { x: number; y: number }; doorAt: { x: number; y: number };
  startSide: Side; clinicSide: Side;
  /** how far the way dips below its start within the first 170 m to the right (metres): a name under the start clears it */
  startDrop: number;
  /** the last clear turn of the way (over 60°, more than 40 m before the door), in the drawing's units; null when there is none */
  turn: Pt | null;
  /** the page-high map's own view (Visit us): the way's box plus room, a little more of it to the right for the names; and
      each point's offset from its centre, in metres */
  wide: { W: number; H: number; cx: number; cy: number; start: { dx: number; dy: number }; turn: { dx: number; dy: number } | null; door: { dx: number; dy: number };
    /** where the way leaves its first road, and that road's angle (its name lies on it from there on); and the middle of the
        park at the turn, when one lies within 60 m of it */
    road: { dx: number; dy: number; deg: number } | null; park: { dx: number; dy: number } | null };
  /** the extract was made for another pin (run the script again) */
  stale: boolean;
}

const files = import.meta.glob('../../data/map/*.geojson', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const rawText = files['../../data/map/around-the-clinic.geojson'];
const data: Extract | null = rawText ? (JSON.parse(rawText) as Extract) : null;
const cache = new Map<string, ChartGeometry | null>();

/** The geometry for this pin, or null when there is no extract yet. */
export function chartGeometry(pin: { lat: number; lng: number }): ChartGeometry | null {
  const key = `${pin.lat},${pin.lng}`;
  if (cache.has(key)) return cache.get(key)!;
  const g = build(pin);
  cache.set(key, g);
  return g;
}

function build(pin: { lat: number; lng: number }): ChartGeometry | null {
  if (!data) { console.warn('ChartMap: src/data/map/around-the-clinic.geojson is missing; run node scripts/make-map.mjs.'); return null; }
  /* the drawing's own frame: 4 : 3, the phone's map (chunk 04 §0.1 row 16; 328 × 246 at 360 px) */
  const ASPECT = 4 / 3;
  const stale = Math.abs(data.meta.pin.lat - pin.lat) > 1e-6 || Math.abs(data.meta.pin.lng - pin.lng) > 1e-6;
  if (stale) console.warn('ChartMap: the clinic pin has moved since the map extract was made; run node scripts/make-map.mjs again.');
  /* local metres around the pin (x east, y south, so SVG's y runs down) */
  const M_LAT = 111320;
  const M_LNG = 111320 * Math.cos((pin.lat * Math.PI) / 180);
  const toM = ([lng, lat]: Pt): Pt => [(lng - pin.lng) * M_LNG, -(lat - pin.lat) * M_LAT];

  const feats = data.features;
  const lines = (kind: string, cls?: string): Pt[][] =>
    feats.filter((f) => f.properties.kind === kind && (!cls || f.properties.class === cls) && f.geometry.type === 'LineString')
      .map((f) => (f.geometry.coordinates as Pt[]).map(toM));
  const rings = (kind: string): Pt[][] =>
    feats.filter((f) => f.properties.kind === kind && f.geometry.type === 'Polygon').map((f) => ((f.geometry.coordinates as Pt[][])[0] ?? []).map(toM));
  const point = (kind: string): Pt | null => {
    const f = feats.find((x) => x.properties.kind === kind && x.geometry.type === 'Point');
    return f ? toM(f.geometry.coordinates as Pt) : null;
  };

  const route = lines('route')[0] ?? [];
  const start = point('landmark') ?? route[0] ?? ([0, 0] as Pt);
  const door = point('door') ?? ([0, 0] as Pt);

  /* the labels' sides first: each label goes the way the route does not (the pin always stands above the door) */
  const DIRS: Record<Side, Pt> = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
  const span = Math.max(...route.map((p) => Math.hypot(p[0] - door[0], p[1] - door[1])), 1);
  function freestSide(at: Pt, order: Side[]): Side {
    const near = route.filter((p) => { const d = Math.hypot(p[0] - at[0], p[1] - at[1]); return d > 1 && d < span * 0.6; });
    let best = order[0]!, bestScore = -1;
    for (const side of order) {
      const [ux, uy] = DIRS[side];
      /* the smallest angle between this side and any nearby part of the route: larger is clearer */
      const score = near.length ? Math.min(...near.map((p) => { const vx = p[0] - at[0], vy = p[1] - at[1]; return Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / Math.hypot(vx, vy)))); })) : Math.PI;
      if (score > bestScore + 0.15) { best = side; bestScore = score; }
    }
    return best;
  }
  /* the start's name is long: it stands under or over its point, leaning inwards, as beside it it would run off a phone's map */
  const startSide = freestSide(start, ['down', 'up']);
  const clinicSide = freestSide(door, ['right', 'down', 'left']);

  /* the view: the route takes about the middle 55%, with room kept for the pin and both labels, inside the extract */
  const halfW = data.meta.halfWidthM, halfH = data.meta.halfHeightM;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const pts0 = [...route, door, start];
  const bx0 = Math.min(...pts0.map((p) => p[0])), bx1 = Math.max(...pts0.map((p) => p[0]));
  const by0 = Math.min(...pts0.map((p) => p[1])), by1 = Math.max(...pts0.map((p) => p[1]));
  let W = Math.max((bx1 - bx0) / 0.55, ((by1 - by0) / 0.55) * ASPECT, 560);
  /* the room each label and the pin need, as a share of the frame (set for the smallest frame, 328 × 246) */
  const room = (at: Pt, side: Side, wShare: number, hShare: number, Wm: number): Pt[] => {
    const Hm = Wm / ASPECT;
    const [ux, uy] = DIRS[side];
    return [at, [at[0] + ux * Wm * wShare, at[1] + uy * Hm * hShare]];
  };
  let box = { x0: bx0, x1: bx1, y0: by0, y1: by1 };
  for (let i = 0; i < 2; i++) {
    const extra = [...room(start, startSide, 0.5, 0.16, W), ...room(door, clinicSide, 0.5, 0.2, W), [door[0], door[1] - (W / ASPECT) * 0.27] as Pt];
    const all = [...pts0, ...extra];
    const ex0 = Math.min(...all.map((p) => p[0])), ex1 = Math.max(...all.map((p) => p[0]));
    const ey0 = Math.min(...all.map((p) => p[1])), ey1 = Math.max(...all.map((p) => p[1]));
    W = Math.max(W, (ex1 - ex0) / 0.92, ((ey1 - ey0) / 0.92) * ASPECT);
    box = { x0: ex0, x1: ex1, y0: ey0, y1: ey1 };
  }
  let H = W / ASPECT;
  W = Math.min(W, 2 * halfW - 40); H = Math.min(H, 2 * halfH - 40, W / ASPECT); W = H * ASPECT;
  const cx = clamp((box.x0 + box.x1) / 2, -halfW + W / 2 + 20, halfW - W / 2 - 20);
  const cy = clamp((box.y0 + box.y1) / 2, -halfH + H / 2 + 20, halfH - H / 2 - 20);
  const vx = cx - W / 2, vy = cy - H / 2;

  /* The drawing holds more than the view, so a frame of any shape can show it: the page places it like a camera
     (ChartMap's CSS: the view always fits the frame, centred; a taller or wider frame shows more of the streets).
     Frames from 0.7 (a tall laptop column) to 1.8 wide are covered. */
  const OW = Math.min(Math.max(W, H * 1.8) + 80, 2 * halfW), OH = Math.min(Math.max(H, W / 0.7) + 80, 2 * halfH);
  const ox = clamp(cx - OW / 2, -halfW, halfW - OW), oy = clamp(cy - OH / 2, -halfH, halfH - OH);

  /* only what the drawing can show (with a margin for roads that leave it) goes into the page */
  const M = 30;
  const visible = (pts: Pt[]) => pts.some(([x, y]) => x > ox - M && x < ox + OW + M && y > oy - M && y < oy + OH + M);
  const r0 = (n: number) => Math.round(n);
  const d = (pts: Pt[], close = false) => {
    let s = '', px = 0, py = 0;
    pts.forEach(([x, y], i) => {
      const X = r0(x - ox), Y = r0(y - oy);
      if (i === 0) s += `M${X} ${Y}`;
      else if (X !== px || Y !== py) s += `l${X - px} ${Y - py}`;
      px = X; py = Y;
    });
    return close ? s + 'z' : s;
  };
  const join = (list: Pt[][], close = false) => list.filter(visible).map((p) => d(p, close)).join('');
  const routeD = route.map(([x, y], i) => `${i ? 'L' : 'M'}${(x - ox).toFixed(1)} ${(y - oy).toFixed(1)}`).join('');

  const layers = {
    blocks: join(rings('block'), true),
    parks: join(rings('park'), true),
    water: join(rings('water'), true),
    river: join(lines('river')),
    lane: join(lines('road', 'lane')),
    street: join(lines('road', 'street')),
    major: join(lines('road', 'major')),
  };

  /* HTML labels in % of the frame */
  const pct = ([x, y]: Pt) => ({ x: clamp(((x - vx) / W) * 100, 4, 96), y: clamp(((y - vy) / H) * 100, 4, 96) });
  const doorAt = pct(door);
  const startAt = pct(start);

  /* the camera: the view's size and centre within the drawing, and each point's place from the view's centre */
  const camera = { W: +W.toFixed(1), H: +H.toFixed(1), OW: Math.round(OW), OH: Math.round(OH), cx: +(cx - ox).toFixed(1), cy: +(cy - oy).toFixed(1) };
  const from = (p: Pt) => ({ dx: +(p[0] - cx).toFixed(1), dy: +(p[1] - cy).toFixed(1) });

  /* the turn to say aloud: the last corner of more than 60° that is not the few steps in front of the door */
  let turnAt: Pt | null = null;
  for (let i = route.length - 2, left = 0; i > 0; i--) {
    const [a, b, c] = [route[i - 1]!, route[i]!, route[i + 1]!];
    left += Math.hypot(c[0] - b[0], c[1] - b[1]);
    const bend = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    if (bend > Math.PI / 3 && left > 40) { turnAt = b; break; }
  }
  const ww = Math.round((bx1 - bx0) / 0.6), wh = Math.round((by1 - by0) / 0.545);
  const wc: Pt = [(bx0 + bx1) / 2 + ww * 0.1, (by0 + by1) / 2];
  const off = (p: Pt) => ({ dx: +(p[0] - wc[0]).toFixed(1), dy: +(p[1] - wc[1]).toFixed(1) });
  /* the names that lie on the map: the road the way starts on (from the first corner of more than 45°), and the park at the turn */
  let road: { dx: number; dy: number; deg: number } | null = null;
  for (let i = 1; i < route.length - 1; i++) {
    const [a, b, c] = [route[i - 1]!, route[i]!, route[i + 1]!];
    const run = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (Math.abs(Math.sin(Math.atan2(c[1] - b[1], c[0] - b[0]) - run)) > Math.SQRT1_2) { road = { ...off(b), deg: +((run * 180) / Math.PI).toFixed(1) }; break; }
  }
  const middle = (r: Pt[]): Pt => { const q = r.slice(0, -1); return [q.reduce((n, p) => n + p[0], 0) / q.length, q.reduce((n, p) => n + p[1], 0) / q.length]; };
  const near = turnAt && rings('park').map(middle).map((p) => ({ p, d: Math.hypot(p[0] - turnAt![0], p[1] - turnAt![1]) })).sort((a, b) => a.d - b.d)[0];
  const wide = { W: ww, H: wh, cx: +(wc[0] - ox).toFixed(1), cy: +(wc[1] - oy).toFixed(1), start: off(start), turn: turnAt && off(turnAt), door: off(door), road, park: near && near.d < 60 ? off(near.p) : null };
  const turn: Pt | null = turnAt && [turnAt[0] - ox, turnAt[1] - oy];
  const startDrop = Math.round(Math.max(0, ...route.filter((p) => p[0] >= start[0] && p[0] - start[0] < 170).map((p) => p[1] - start[1])));
  return { startDrop, turn, wide, camera, layers, routeD, start: [start[0] - ox, start[1] - oy], door: [door[0] - ox, door[1] - oy], startFrom: from(start), doorFrom: from(door), startAt, doorAt, startSide, clinicSide, stale };
}
