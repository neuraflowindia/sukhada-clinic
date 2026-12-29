/* make-map.mjs — the chart map's extract (Home "Visit us", Visit us), made by hand, never by a build:
     node scripts/make-map.mjs                       read OpenStreetMap once around the pin and write the extract
     node scripts/make-map.mjs --save-raw <file>     also keep the raw answer (outside the project) to re-process later
     node scripts/make-map.mjs --from-raw <file>     re-process a kept answer without reading the service again
   It reads the clinic's pin and its landmark from src/data/practice.yaml, sends ONE anonymous bounding-box query to a
   public Overpass service (no account, no cost; the query holds only the box and the kinds of map features), and
   writes src/data/map/around-the-clinic.geojson: roads by class, the ground between the streets as blocks (worked out here from
   the street network), parks, water, metro stations, the way from the landmark's crossing to the door (worked out here on the road
   network, the way traffic runs), the crossing and the door, all simplified and cut to what the pages show.
   src/components/art/ChartMap.astro draws it at build or server time; a new pin means running this again.
   Map data © OpenStreetMap contributors, under the Open Database Licence (ODbL). */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'src/data/map/around-the-clinic.geojson');
const args = process.argv.slice(2);
const argAfter = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };

/* ---------- the pin and the landmark ---------- */
const practice = parse(readFileSync(resolve(ROOT, 'src/data/practice.yaml'), 'utf8'));
const pin = practice.clinic.pin;
/* the crossing the way starts from: the name right before "crossing(s)" in the English landmark ("… and Munshi Pulia crossings").
   OpenStreetMap may write it in one word, so the spaces are free */
const landmarkName = (String(practice.clinic.landmark.en).match(/([A-Z][\w-]+(?: [A-Z][\w-]+)*) (?:crossing|chauraha|circle|square|chowk)s?\b/) || [])[1];
if (!landmarkName) throw new Error('practice.yaml clinic.landmark.en names no crossing: the way has no start.');
const isLandmark = new RegExp(landmarkName.replace(/ /g, '\\s*'), 'i');

/* ---------- the box (metres around the pin): far enough on every side for the crossing and the page-high map ---------- */
const FAR = { w: 1500, e: 2100, n: 1500, s: 1500 };
const M_LAT = 111320, M_LNG = 111320 * Math.cos((pin.lat * Math.PI) / 180);
const box = { s: pin.lat - FAR.s / M_LAT, n: pin.lat + FAR.n / M_LAT, w: pin.lng - FAR.w / M_LNG, e: pin.lng + FAR.e / M_LNG };
const bb = [box.s, box.w, box.n, box.e].map((v) => v.toFixed(6)).join(',');

const QUERY = `[out:json][timeout:90];
(
  way["highway"](${bb});
  way["leisure"~"^(park|garden|playground|pitch|common)$"](${bb});
  way["landuse"~"^(grass|recreation_ground|village_green|meadow|reservoir|basin|forest)$"](${bb});
  way["natural"~"^(water|wood|scrub|grassland)$"](${bb});
  way["waterway"~"^(river|canal)$"](${bb});
  node["station"="subway"](${bb});
);
out geom;
(
  relation["natural"="water"](${bb});
  relation["leisure"="park"](${bb});
);
out geom(${bb});`;

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const ATTEMPTS = Number(argAfter('--attempts') ?? 9);

async function readOverpass() {
  let wait = 4000;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const url = ENDPOINTS[attempt % ENDPOINTS.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'chart-map-extract/1.0 (static website build)', Accept: 'application/json' },
        body: new URLSearchParams({ data: QUERY }).toString(),
        signal: AbortSignal.timeout(100_000),
      });
      const text = await res.text();
      if (res.ok && text.trim().startsWith('{')) return JSON.parse(text);
      console.warn(`${new URL(url).host}: ${res.status}; trying again in ${wait / 1000} s`);
    } catch (e) {
      console.warn(`${new URL(url).host}: ${e.message}; trying again in ${wait / 1000} s`);
    }
    await new Promise((r) => setTimeout(r, wait));
    wait = Math.min(wait * 1.6, 90_000);
  }
  throw new Error('No Overpass service answered. Nothing was written; try again later.');
}

const fromRaw = argAfter('--from-raw');
const raw = fromRaw ? JSON.parse(readFileSync(fromRaw, 'utf8')) : await readOverpass();
const saveRaw = argAfter('--save-raw');
if (saveRaw && !fromRaw) writeFileSync(saveRaw, JSON.stringify(raw));

/* ---------- geometry helpers: local metres (x east, y north) around the pin ---------- */
const toM = ([lng, lat]) => [(lng - pin.lng) * M_LNG, (lat - pin.lat) * M_LAT];
const toLL = ([x, y]) => [+(pin.lng + x / M_LNG).toFixed(6), +(pin.lat + y / M_LAT).toFixed(6)];
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const areaOf = (ring) => ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Which points of a line stay when everything nearer than `tol` metres to it is let go (Ramer, Douglas, Peucker). */
function keep(pts, tol, from = 0, to = pts.length - 1) {
  if (to - from < 2) return [from, to];
  const [ax, ay] = pts[from], [bx, by] = pts[to], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  let max = -1, at = from;
  for (let i = from + 1; i < to; i++) {
    const [px, py] = pts[i];
    /* a closed ring's ends meet: measure from that point instead of along a chord of no length */
    const d = len < 1e-6 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
    if (d > max) { max = d; at = i; }
  }
  return max <= tol ? [from, to] : [...keep(pts, tol, from, at).slice(0, -1), ...keep(pts, tol, at, to)];
}
const rdp = (pts, tol) => keep(pts, tol).map((i) => pts[i]);

/* Only what still reads at the scale of a map this wide: main roads and streets. Service lanes, tracks and footpaths stay out */
const ROAD_CLASS = {
  motorway: 'major', trunk: 'major', primary: 'major', secondary: 'major', motorway_link: 'major', trunk_link: 'major', primary_link: 'major', secondary_link: 'major',
  tertiary: 'major', tertiary_link: 'major', unclassified: 'street', residential: 'street', living_street: 'street', road: 'street',
};
const ONE_WAY = (tags) => tags.oneway === 'yes' || tags.junction === 'roundabout';
const CLOSED = new Set(['private', 'no']);

const features = [];
const graph = new Map();     // node id → [{ to, d }]: the way traffic may go
const streets = new Map();   // node id → Map(neighbour id → road class): the streets on the ground, both ways (for the blocks)
const nodePos = new Map();   // node id → metres
const crossing = new Set();  // the nodes of the landmark's crossing
const segments = [];         // [a, b, one way]: where the door can lie
const lanes = [];            // the streets as they were read: those that lead on are drawn, once that is known
const into = (map, key, made) => map.get(key) ?? (map.set(key, made), made);

for (const el of raw.elements) {
  const tags = el.tags || {};
  if (el.type === 'node') {
    if (tags.station === 'subway') features.push({ kind: 'metro', name: tags.name, pts: [toM([el.lon, el.lat])] });
    continue;
  }
  if (el.type === 'way' && el.geometry) {
    const pts = el.geometry.filter(Boolean).map((g) => toM([g.lon, g.lat]));
    const cls = ROAD_CLASS[tags.highway];
    if (cls) {
      if (cls === 'major' || !el.nodes) features.push({ kind: 'road', cls, pts: rdp(pts, 3) });
      else lanes.push({ ids: el.nodes, pts });
      if (CLOSED.has(tags.access) || !el.nodes) continue;
      el.nodes.forEach((id, i) => nodePos.set(id, pts[i]));
      if (tags.junction && isLandmark.test(tags.name ?? '')) el.nodes.forEach((id) => crossing.add(id));
      for (let i = 1; i < el.nodes.length; i++) {
        const a = el.nodes[i - 1], b = el.nodes[i], d = gap(pts[i - 1], pts[i]);
        into(graph, a, []).push({ to: b, d });
        if (!ONE_WAY(tags)) into(graph, b, []).push({ to: a, d });
        if (tags.bridge) continue;                       // a flyover crosses the streets below without meeting them, and no door stands on it
        segments.push([a, b, ONE_WAY(tags)]);
        into(streets, a, new Map()).set(b, cls);
        into(streets, b, new Map()).set(a, cls);
      }
      continue;
    }
    if (tags.highway) continue;
    if (tags.waterway) { features.push({ kind: 'river', pts: rdp(pts, 2) }); continue; }
    if (pts.length < 4 || gap(pts[0], pts.at(-1)) > 0.5) continue;
    const ring = rdp(pts, 2.5);
    if (ring.length < 4) continue;
    if (tags.natural === 'water' || tags.landuse === 'reservoir' || tags.landuse === 'basin') features.push({ kind: 'water', pts: ring });
    else if (Math.abs(areaOf(ring.slice(1))) >= 700) features.push({ kind: 'park', pts: ring });
  }
  if (el.type === 'relation' && el.members) {
    const kind = tags.natural === 'water' ? 'water' : 'park';
    for (const m of el.members) {
      if (m.role !== 'outer' || !m.geometry) continue;
      const pts = m.geometry.filter(Boolean).map((g) => toM([g.lon, g.lat]));
      if (pts.length > 3 && gap(pts[0], pts.at(-1)) < 0.5) features.push({ kind, pts: rdp(pts, 2.5) });
    }
  }
}

/* ---------- the blocks: the ground between the streets, each drawn in from its streets by half their width ---------- */
const HALF_STREET = { street: 6.5, major: 13 };
/* a street that ends inside a block does not cut it: dead ends are let go until every street leads on */
for (let ends = [0]; ends.length;) {
  ends = [...streets].filter(([, to]) => to.size < 2).map(([id]) => id);
  for (const id of ends) { for (const to of streets.get(id).keys()) streets.get(to)?.delete(id); streets.delete(id); }
}
for (const { ids, pts } of lanes) {
  let run = [];
  ids.forEach((id, i) => {
    if (!run.length) run.push(pts[i]);
    if (i + 1 < ids.length && streets.get(id)?.has(ids[i + 1])) { run.push(pts[i + 1]); return; }
    if (run.length > 1) features.push({ kind: 'road', cls: 'street', pts: rdp(run, 3) });
    run = [];
  });
}
const angle = (a, b) => { const p = nodePos.get(a), q = nodePos.get(b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
const round = new Map([...streets].map(([id, to]) => [id, [...to.keys()].sort((a, b) => angle(id, a) - angle(id, b))]));

/** The ring moved inwards, every side by its own distance; null when nothing worth drawing is left. */
function drawnIn(ring, off) {
  let sides = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length], len = gap(p, q), dir = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    return { dir, at: [p[0] - dir[1] * off[i], p[1] + dir[0] * off[i]] };
  });
  while (sides.length > 2) {
    const n = sides.length;
    const corners = sides.map((b, i) => {
      const a = sides[(i + n - 1) % n], cross = a.dir[0] * b.dir[1] - a.dir[1] * b.dir[0];
      if (Math.abs(cross) < 0.09) return b.at;
      const k = ((b.at[0] - a.at[0]) * b.dir[1] - (b.at[1] - a.at[1]) * b.dir[0]) / cross;
      return [a.at[0] + a.dir[0] * k, a.at[1] + a.dir[1] * k];
    });
    /* a side that has turned round was too short to stand: its neighbours meet without it */
    const gone = sides.findIndex((s, i) => { const p = corners[i], q = corners[(i + 1) % n]; return (q[0] - p[0]) * s.dir[0] + (q[1] - p[1]) * s.dir[1] <= 0; });
    if (gone < 0) return corners;
    sides = sides.filter((_, i) => i !== gone);
  }
  return null;
}
const walked = new Set();
for (const [from, tos] of round) for (const to of tos) {
  if (walked.has(`${from} ${to}`)) continue;
  const ids = [];
  for (let a = from, b = to; !walked.has(`${a} ${b}`);) {
    walked.add(`${a} ${b}`);
    ids.push(a);
    const next = round.get(b), i = next.indexOf(a);
    [a, b] = [b, next[(i + next.length - 1) % next.length]];   // the sharpest turn to the left: once round the ground on the left hand
  }
  const pts = ids.map((id) => nodePos.get(id)), size = areaOf(pts);
  if (size < 900 || size > 90_000) continue;                   // the slip between two carriageways; a wood, a campus, the land outside
  const kept = keep([...pts, pts[0]], 2.5).slice(0, -1);
  if (kept.length < 3) continue;
  const off = kept.map((k, i) => {
    let half = 0;
    for (let j = k; j !== (kept[i + 1] ?? pts.length); j++) half = Math.max(half, HALF_STREET[streets.get(ids[j]).get(ids[(j + 1) % ids.length])]);
    return half;
  });
  const block = drawnIn(kept.map((k) => pts[k]), off);
  if (block && areaOf(block) > 350 && areaOf(block) < size) features.push({ kind: 'block', pts: [...block, block[0]] });
}

/* ---------- the way: along the roads, as traffic runs, from the landmark's crossing to the door ---------- */
if (!crossing.size) throw new Error(`No crossing named like "${landmarkName}" in the box.`);
/* the door lies on the street nearest the pin */
let door = null;
for (const [a, b, one] of segments) {
  const p = nodePos.get(a), q = nodePos.get(b), len = gap(p, q) || 1;
  const k = Math.min(1, Math.max(0, -(p[0] * (q[0] - p[0]) + p[1] * (q[1] - p[1])) / len ** 2)), at = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  if (!door || Math.hypot(...at) < door.off) door = { a, b, one, at, off: Math.hypot(...at) };
}
nodePos.set('door', door.at);
into(graph, door.a, []).push({ to: 'door', d: gap(nodePos.get(door.a), door.at) });
if (!door.one) into(graph, door.b, []).push({ to: 'door', d: gap(nodePos.get(door.b), door.at) });
/* Dijkstra from every point of the crossing at once: the way leaves it where it leaves for the clinic */
const dist = new Map([...crossing].map((id) => [id, 0])), prev = new Map(), done = new Set(), queue = [...crossing].map((id) => [0, id]);
while (queue.length && !done.has('door')) {
  queue.sort((a, b) => a[0] - b[0]);
  const [d, u] = queue.shift();
  if (done.has(u)) continue;
  done.add(u);
  for (const { to: v, d: w } of graph.get(u) ?? []) if (d + w < (dist.get(v) ?? Infinity)) { dist.set(v, d + w); prev.set(v, u); queue.push([d + w, v]); }
}
if (!done.has('door')) throw new Error('The crossing and the door are not joined by roads in the extract; widen the box.');
const path = ['door'];
while (prev.has(path[0])) path.unshift(prev.get(path[0]));
const route = rdp(path.map((id) => nodePos.get(id)), 0.8);
const routeLen = route.reduce((s, p, i) => (i ? s + gap(p, route[i - 1]) : 0), 0);

/* ---------- keep only what a view of this way can show (the extract stays small in the repository) ---------- */
const wide = Math.max(...route.map((p) => p[0])) - Math.min(...route.map((p) => p[0]));
const view = {
  x0: Math.max(-FAR.w, Math.min(...route.map((p) => p[0])) - wide * 0.75), x1: Math.min(FAR.e, Math.max(...route.map((p) => p[0])) + wide * 0.65),
  y0: Math.max(-FAR.s, Math.min(...route.map((p) => p[1])) - wide * 1.15), y1: Math.min(FAR.n, Math.max(...route.map((p) => p[1])) + wide * 1.15),
};
const inView = ([x, y], pad = 0) => x > view.x0 - pad && x < view.x1 + pad && y > view.y0 - pad && y < view.y1 + pad;
const kept = [];
for (const f of features) {
  if (f.kind !== 'road' && f.kind !== 'river') { if (f.pts.some((p) => inView(p))) kept.push(f); continue; }
  /* a line keeps one point beyond each end of what is seen, so that it leaves the frame cleanly */
  let run = [];
  f.pts.forEach((p, i) => {
    if (inView(p, 40)) { if (!run.length && i > 0) run.push(f.pts[i - 1]); run.push(p); }
    else if (run.length) { run.push(p); kept.push({ ...f, pts: run }); run = []; }
  });
  if (run.length > 1) kept.push({ ...f, pts: run });
}

/* ---------- write ---------- */
const line = (pts) => ({ type: 'LineString', coordinates: pts.map(toLL) });
const poly = (pts) => ({ type: 'Polygon', coordinates: [pts.map(toLL)] });
const point = (p) => ({ type: 'Point', coordinates: toLL(p) });
const shape = { road: line, river: line, metro: ([p]) => point(p) };
const fc = {
  type: 'FeatureCollection',
  meta: {
    source: 'OpenStreetMap, read once through the public Overpass service', licence: 'ODbL', attribution: 'Map data © OpenStreetMap contributors',
    read: new Date().toISOString().slice(0, 10), osmBase: raw.osm3s?.timestamp_osm_base ?? null,
    pin, view: Object.fromEntries(Object.entries(view).map(([k, v]) => [k, Math.round(v)])), landmark: landmarkName, routeMetres: Math.round(routeLen),
  },
  features: [
    ...kept.map((f) => ({ type: 'Feature', properties: { kind: f.kind, ...(f.cls && { class: f.cls }), ...(f.name && { name: f.name }) }, geometry: (shape[f.kind] ?? poly)(f.pts) })),
    { type: 'Feature', properties: { kind: 'route' }, geometry: line(route) },
    { type: 'Feature', properties: { kind: 'landmark', name: landmarkName }, geometry: point(route[0]) },
    { type: 'Feature', properties: { kind: 'door' }, geometry: point(route.at(-1)) },
  ],
};
writeFileSync(OUT, JSON.stringify(fc) + '\n');
const count = (k) => kept.filter((f) => f.kind === k).length;
console.log(`Wrote ${OUT.slice(ROOT.length + 1)}: ${count('road')} road runs, ${count('block')} blocks, ${count('park')} parks, ${count('water')} water, ${count('river')} river runs, ${count('metro')} metro; from ${landmarkName} ${Math.round(routeLen)} m, the pin ${Math.round(door.off)} m from the street.`);
