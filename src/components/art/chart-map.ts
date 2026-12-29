/* chart-map.ts — the chart map's geometry (server only), worked out ONCE per pin and kept: the OpenStreetMap extract
   (src/data/map/around-the-clinic.geojson, made by scripts/make-map.mjs) projected to local metres around the pin, and the two
   pictures of it: the framed card (set for the smallest one, 4:3 at a 360 px phone, 328 × 246) and the page-high map of Visit us.
   Each holds one path string per layer with only what it can show, the way, and where its names sit. ChartMap.astro draws them
   in the page's language; nothing here depends on words. */

export type Pt = [number, number];
/** where a name stands: over or under its point */
export type Side = 'up' | 'down';
/** a point's place from a view's centre, in metres */
export interface Off { dx: number; dy: number }
interface Feature { properties: { kind: string; class?: string }; geometry: { type: string; coordinates: unknown } }
/** `view`: the metres around the pin that the extract covers, x east and y north */
interface Extract { meta: { pin: { lat: number; lng: number }; view: { x0: number; x1: number; y0: number; y1: number } }; features: Feature[] }

/** One picture of the map. */
export interface ChartView {
  /** what must always be seen (W × H metres), the whole drawing (OW × OH), and the view's centre in the drawing */
  W: number; H: number; OW: number; OH: number; cx: number; cy: number;
  layers: { blocks: string; parks: string; water: string; river: string; street: string; major: string };
  routeD: string;
  /** the ends of the way: the landmark's crossing and the clinic, from the view's centre */
  start: Off; door: Off;
}
export interface ChartGeometry {
  card: ChartView & {
    /** each end's place in the view, in % (to lean names inwards near the view's sides) */
    startAt: { x: number; y: number }; doorAt: { x: number; y: number };
    startSide: Side; clinicSide: Side;
    /** how far the way comes towards each name, for every pixel along it (the names keep that much more room) */
    lean: number };
  /** Visit us: the way across the middle, with a little more room beyond the door */
  wide: ChartView & {
    /** the main road past the door: where its name lies, and how it runs there (degrees) */
    road: Off & { deg: number };
    /** the metro station nearest the start of the way, when the map has one */
    metro: Off | null };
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
  /* the card's own frame: 4 : 3, the phone's map */
  const ASPECT = 4 / 3;
  const stale = Math.abs(data.meta.pin.lat - pin.lat) > 1e-6 || Math.abs(data.meta.pin.lng - pin.lng) > 1e-6;
  if (stale) console.warn('ChartMap: the clinic pin has moved since the map extract was made; run node scripts/make-map.mjs again.');
  /* local metres around the pin (x east, y south, so SVG's y runs down) */
  const M_LAT = 111320;
  const M_LNG = 111320 * Math.cos((pin.lat * Math.PI) / 180);
  const toM = ([lng, lat]: Pt): Pt => [(lng - pin.lng) * M_LNG, -(lat - pin.lat) * M_LAT];
  const all = data.features;
  const lines = (kind: string, cls?: string): Pt[][] =>
    all.filter((f) => f.properties.kind === kind && (!cls || f.properties.class === cls)).map((f) => (f.geometry.coordinates as Pt[]).map(toM));
  const rings = (kind: string): Pt[][] => all.filter((f) => f.properties.kind === kind).map((f) => (f.geometry.coordinates as Pt[][])[0]!.map(toM));
  const points = (kind: string): Pt[] => all.filter((f) => f.properties.kind === kind).map((f) => toM(f.geometry.coordinates as Pt));

  const route = lines('route')[0]!, start = route[0]!, door = route.at(-1)!;
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
  const far = (p: Pt, q: Pt): number => Math.hypot(p[0] - q[0], p[1] - q[1]);

  /* the names' sides: the clinic's stands on the side of the road where the clinic is (the pin itself lies there, at 0), the
     landmark's on the other; a pin right on the road takes the side the way leaves freer */
  const way = Math.atan2(door[1] - start[1], door[0] - start[0]);
  const clinicSide: Side = Math.abs(door[1]) > 2 ? (door[1] < 0 ? 'down' : 'up') : Math.sin(way) <= 0 ? 'up' : 'down';
  const startSide: Side = clinicSide === 'down' ? 'up' : 'down';

  const xs = route.map((p) => p[0]), ys = route.map((p) => p[1]);
  const long = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys);
  const midX = (Math.max(...xs) + Math.min(...xs)) / 2, midY = (Math.max(...ys) + Math.min(...ys)) / 2;

  /** A picture that holds the view (W × H round its centre) and `ow` × `oh` metres of streets round that, as far as the extract goes:
      the page places it like a camera (ChartMap's CSS), and a frame of another shape shows more of the streets. Only what it can
      show goes into the page (with a margin for the roads that leave it). */
  const v = data.meta.view;
  const picture = (centre: Pt, W: number, H: number, ow: number, oh: number): ChartView => {
    const ox = Math.max(v.x0, centre[0] - ow / 2), oy = Math.max(-v.y1, centre[1] - oh / 2);
    const OW = Math.min(v.x1, centre[0] + ow / 2) - ox, OH = Math.min(-v.y0, centre[1] + oh / 2) - oy, M = 30;
    const seen = (pts: Pt[]): boolean => pts.some(([x, y]) => x > ox - M && x < ox + OW + M && y > oy - M && y < oy + OH + M);
    const d = (pts: Pt[], close = false): string => {
      let s = '', px = 0, py = 0;
      pts.forEach(([x, y], i) => {
        const X = Math.round(x - ox), Y = Math.round(y - oy);
        if (i === 0) s += `M${X} ${Y}`;
        else if (X !== px || Y !== py) s += `l${X - px} ${Y - py}`;
        px = X; py = Y;
      });
      return close ? s + 'z' : s;
    };
    /* a closed ring's last point is its first: the `z` draws that side */
    const join = (list: Pt[][], close = false): string => list.filter(seen).map((p) => d(close ? p.slice(0, -1) : p, close)).join('');
    const from = (p: Pt): Off => ({ dx: +(p[0] - centre[0]).toFixed(1), dy: +(p[1] - centre[1]).toFixed(1) });
    return {
      W: Math.round(W), H: Math.round(H), OW: Math.round(OW), OH: Math.round(OH), cx: +(centre[0] - ox).toFixed(1), cy: +(centre[1] - oy).toFixed(1),
      layers: {
        blocks: join(rings('block'), true), parks: join(rings('park'), true), water: join(rings('water'), true),
        river: join(lines('river')), street: join(lines('road', 'street')), major: join(lines('road', 'major')),
      },
      routeD: route.map(([x, y], i) => `${i ? 'L' : 'M'}${(x - ox).toFixed(1)} ${(y - oy).toFixed(1)}`).join(''),
      start: from(start), door: from(door),
    };
  };

  /* the card: the way takes two thirds of the width, or half of the height; the pin and the clinic's name stand over (or under) the
     door, so the way lies a little off the middle. The drawing is taller than the view: beside a column of words the frame is nearly square */
  const cW = Math.max(long / 0.66, (high / 0.5) * ASPECT, 560), cH = cW / ASPECT;
  const cc: Pt = [midX, midY + (clinicSide === 'up' ? -1 : 1) * cH * 0.12];
  const pct = (p: Pt) => ({ x: clamp(((p[0] - cc[0]) / cW) * 100 + 50, 4, 96), y: clamp(((p[1] - cc[1]) / cH) * 100 + 50, 4, 96) });
  const card = { ...picture(cc, cW, cH, cW * 1.06, cH * 1.45), startAt: pct(start), doorAt: pct(door), startSide, clinicSide,
    lean: +clamp(((start[1] - door[1]) * (clinicSide === 'down' ? 1 : -1)) / Math.max(1, Math.abs(start[0] - door[0])), 0, 0.4).toFixed(3) };

  /* the page-high map: the door a little way in from one side, the start near the other, each with room for its name */
  const wW = Math.max(long / 0.6, high / 0.5), wc: Pt = [midX + (Math.sign(door[0] - start[0]) || 1) * wW * 0.1, midY];
  const wide = picture(wc, wW, wW * 0.84, wW * 1.24, wW * 1.5);

  /* the main road past the door: its stretch that lies nearest a point 110 m further on in the way's own direction */
  const on: Pt = [door[0] + Math.cos(way) * 110, door[1] + Math.sin(way) * 110];
  let road = { ...wide.door, deg: 0 }, best = Infinity;
  for (const r of lines('road', 'major')) for (let i = 1; i < r.length; i++) {
    const [a, b] = [r[i - 1]!, r[i]!], len = far(a, b);
    if (Math.abs(b[0] - a[0]) < len * 0.8) continue;       // a road that crosses it
    const k = clamp(((on[0] - a[0]) * (b[0] - a[0]) + (on[1] - a[1]) * (b[1] - a[1])) / len ** 2, 0, 1), p: Pt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    if (far(p, on) >= best) continue;
    best = far(p, on);
    road = { dx: +(p[0] - wc[0]).toFixed(1), dy: +(p[1] - wc[1]).toFixed(1), deg: +((Math.atan((b[1] - a[1]) / (b[0] - a[0])) * 180) / Math.PI).toFixed(1) };
  }
  const near = points('metro').sort((a, b) => far(a, start) - far(b, start))[0];
  const metro = near ? { dx: +(near[0] - wc[0]).toFixed(1), dy: +(near[1] - wc[1]).toFixed(1) } : null;
  return { card, wide: { ...wide, road, metro }, stale };
}
