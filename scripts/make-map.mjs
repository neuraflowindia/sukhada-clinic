/* make-map.mjs — the chart map's extract (Home "Visit us", chunk 03 plan §5 row 7), made by hand, never by a build:
     node scripts/make-map.mjs                       read OpenStreetMap once around the pin and write the extract
     node scripts/make-map.mjs --save-raw <file>     also keep the raw answer (outside the project) to re-process later
     node scripts/make-map.mjs --from-raw <file>     re-process a kept answer without reading the service again
   It reads the clinic's pin and landmark from src/data/practice.yaml, sends ONE anonymous bounding-box query to a
   public Overpass service (no account, no cost; the query holds only the box and the kinds of map features), and
   writes src/data/map/around-the-clinic.geojson: roads by class, building blocks, parks, water, the route from the
   landmark to the door (worked out here on the road network), the landmark and the door, all simplified and clipped
   to the box. src/components/art/ChartMap.astro draws it at build or server time; a new pin means running this again.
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
/* the landmark's place name: the words before "crossing" in the English landmark ("… behind the Patrakarpuram crossing …") */
const landmarkText = String(practice.clinic.landmark.en);
const landmarkName = (landmarkText.match(/the ([A-Z][\w-]+(?: [A-Z][\w-]+)*) (?:crossing|chauraha|circle|square|chowk)/) || [])[1] || '';

/* ---------- the box (metres around the pin) ---------- */
const HALF_W = 900, HALF_H = 700;
const M_LAT = 111320, M_LNG = 111320 * Math.cos((pin.lat * Math.PI) / 180);
const box = { s: pin.lat - HALF_H / M_LAT, n: pin.lat + HALF_H / M_LAT, w: pin.lng - HALF_W / M_LNG, e: pin.lng + HALF_W / M_LNG };
const bb = [box.s, box.w, box.n, box.e].map((v) => v.toFixed(6)).join(',');

const QUERY = `[out:json][timeout:90];
(
  way["highway"](${bb});
  way["building"](${bb});
  way["leisure"~"^(park|garden|playground|pitch|common)$"](${bb});
  way["landuse"~"^(grass|recreation_ground|village_green|meadow|reservoir|basin|forest)$"](${bb});
  way["natural"~"^(water|wood|scrub|grassland)$"](${bb});
  way["waterway"~"^(river|canal|stream|drain)$"](${bb});
  node["name"~"${landmarkName.replace(/[^\w ]/g, '') || 'crossing'}",i](${bb});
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
const inBox = ([x, y], pad = 0) => Math.abs(x) <= HALF_W + pad && Math.abs(y) <= HALF_H + pad;

function rdp(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  let max = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    /* a closed ring's ends meet: measure from that point instead of along a chord of no length */
    const d = len < 1e-6 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len;
    if (d > max) { max = d; at = i; }
  }
  if (max <= tol) return [pts[0], pts[pts.length - 1]];
  return [...rdp(pts.slice(0, at + 1), tol).slice(0, -1), ...rdp(pts.slice(at), tol)];
}

/** Lines: keep the runs inside the box (with one point beyond each end so they leave the frame cleanly). */
function clipLine(pts, pad = 60) {
  const runs = [];
  let run = [];
  pts.forEach((p, i) => {
    if (inBox(p, pad)) {
      if (!run.length && i > 0) run.push(pts[i - 1]);
      run.push(p);
    } else if (run.length) { run.push(p); runs.push(run); run = []; }
  });
  if (run.length) runs.push(run);
  return runs.filter((r) => r.length > 1);
}

const ROAD_CLASS = {
  motorway: 'major', trunk: 'major', primary: 'major', secondary: 'major', motorway_link: 'major', trunk_link: 'major', primary_link: 'major', secondary_link: 'major',
  tertiary: 'major', tertiary_link: 'major', unclassified: 'street', residential: 'street', living_street: 'street', road: 'street',
  service: 'lane', track: 'lane', pedestrian: 'lane',
};
/* the network a visitor can follow from the landmark to the door (no footpaths through blocks) */
const ROUTABLE = new Set(Object.keys(ROAD_CLASS));

const features = [];
const graph = new Map(); // node id → [{ to, d }]
const nodePos = new Map(); // node id → metres
const mainNodes = new Set(); // nodes on main roads (tertiary and above): where a visitor turns off
const addEdge = (a, b, d) => { (graph.get(a) || graph.set(a, []).get(a)).push({ to: b, d }); };
let landmark = null;

for (const el of raw.elements) {
  const tags = el.tags || {};
  if (el.type === 'node') {
    if (tags.name && landmarkName && new RegExp(landmarkName, 'i').test(tags.name)) {
      const p = toM([el.lon, el.lat]);
      const score = /chauraha|crossing|circle|chowk|junction/i.test(tags.name) || tags.highway || tags.junction ? 0 : 1;
      if (!landmark || score < landmark.score) landmark = { id: el.id, p, name: tags.name, score };
    }
    continue;
  }
  if (el.type === 'way' && el.geometry) {
    const pts = el.geometry.filter(Boolean).map((g) => toM([g.lon, g.lat]));
    if (tags.highway && ROAD_CLASS[tags.highway]) {
      if (ROUTABLE.has(tags.highway) && tags.access !== 'private' && el.nodes) {
        el.nodes.forEach((id, i) => { const g = el.geometry[i]; if (g) nodePos.set(id, toM([g.lon, g.lat])); });
        if (ROAD_CLASS[tags.highway] === 'major' && !/link$/.test(tags.highway)) el.nodes.forEach((id) => mainNodes.add(id));
        for (let i = 1; i < el.nodes.length; i++) {
          const a = el.nodes[i - 1], b = el.nodes[i], pa = nodePos.get(a), pb = nodePos.get(b);
          if (!pa || !pb) continue;
          const d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) * (ROAD_CLASS[tags.highway] === 'lane' ? 1.25 : 1);
          addEdge(a, b, d);
          addEdge(b, a, d); // on foot or by auto: both ways
        }
        if (landmarkName && tags.name && new RegExp(landmarkName, 'i').test(tags.name) && !landmark) {
          /* a named road only: its node nearest the pin stands for the landmark */
          let best = null;
          el.nodes.forEach((id) => { const p = nodePos.get(id); if (p && (!best || Math.hypot(...p) < Math.hypot(...best.p))) best = { id, p }; });
          if (best) landmark = { ...best, name: tags.name, score: 2 };
        }
      }
      for (const run of clipLine(pts)) features.push({ kind: 'road', cls: ROAD_CLASS[tags.highway], pts: rdp(run, 1.6) });
      continue;
    }
    if (tags.waterway === 'river' || tags.waterway === 'canal') {
      for (const run of clipLine(pts, 200)) features.push({ kind: 'river', pts: rdp(run, 2) });
      continue;
    }
    if (tags.waterway) continue;
    const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.5;
    if (!closed || !pts.some((p) => inBox(p, 20))) continue;
    const ring = rdp(pts, tags.building ? 0.8 : 1.5);
    if (ring.length < 4) continue;
    const area = Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
    if (tags.building) { if (area >= 12) features.push({ kind: 'block', pts: ring }); continue; }
    if (tags.natural === 'water' || tags.landuse === 'reservoir' || tags.landuse === 'basin') { features.push({ kind: 'water', pts: ring }); continue; }
    if (area >= 300) features.push({ kind: 'park', pts: ring });
  }
  if (el.type === 'relation' && el.members) {
    const kind = (el.tags || {}).natural === 'water' ? 'water' : 'park';
    for (const m of el.members) {
      if (m.role !== 'outer' || !m.geometry) continue;
      const pts = m.geometry.filter(Boolean).map((g) => toM([g.lon, g.lat]));
      const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 0.5;
      if (closed && pts.some((p) => inBox(p, 20))) features.push({ kind, pts: rdp(pts, 2) });
    }
  }
}

/* ---------- the route: shortest way on the road network from the landmark to the road nearest the door ---------- */
function nearestNode(p) {
  let best = null, bd = Infinity;
  for (const [id, q] of nodePos) { if (!graph.has(id)) continue; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = id; } }
  return best;
}
/** Distances along the roads from one node to every other (Dijkstra; a few thousand nodes). */
function distancesFrom(from) {
  const dist = new Map([[from, 0]]), prev = new Map(), done = new Set();
  const queue = [[0, from]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, u] = queue.shift();
    if (done.has(u)) continue;
    done.add(u);
    for (const { to: v, d: w } of graph.get(u) || []) {
      const nd = d + w;
      if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); queue.push([nd, v]); }
    }
  }
  return { dist, prev };
}

const endId = nearestNode([0, 0]);
const { dist, prev } = distancesFrom(endId);
let startId = null;
if (landmark) startId = graph.has(landmark.id) ? landmark.id : nearestNode(landmark.p);
else {
  /* no place of that name in OpenStreetMap: the crossing on a main road nearest the door ALONG THE ROADS (at least
     120 m away, where three or more ways meet) stands for it; the label still comes from the page's words */
  let best = null;
  for (const id of mainNodes) {
    const dd = dist.get(id);
    if (dd === undefined || dd < 120 || (graph.get(id)?.length ?? 0) < 3) continue;
    if (!best || dd < best.d) best = { id, d: dd };
  }
  startId = best?.id ?? null;
  console.warn(`No OpenStreetMap place named like "${landmarkName}" in the box; the nearest main-road crossing on the way (${best ? Math.round(best.d) : '?'} m) stands for it.`);
}
if (!startId || !dist.has(startId)) throw new Error('The landmark and the door are not joined by roads in the extract; widen the box.');
const path = [startId];
while (path[path.length - 1] !== endId) path.push(prev.get(path[path.length - 1]));
const route = rdp([...path.map((id) => nodePos.get(id)), [0, 0]], 0.8);
const routeLen = route.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) : 0), 0);

/* ---------- keep only what a view of this route can show (the extract stays small in the repository) ---------- */
const KEEP_W = Math.min(HALF_W, Math.max(...route.map((p) => Math.abs(p[0]))) + 380);
const KEEP_H = Math.min(HALF_H, Math.max(...route.map((p) => Math.abs(p[1]))) + 320);
const inKeep = ([x, y], pad = 0) => Math.abs(x) <= KEEP_W + pad && Math.abs(y) <= KEEP_H + pad;
const kept = [];
for (const f of features) {
  if (f.kind === 'road' || f.kind === 'river') {
    let run = [];
    f.pts.forEach((p, i) => {
      if (inKeep(p, 40)) { if (!run.length && i > 0) run.push(f.pts[i - 1]); run.push(p); }
      else if (run.length) { run.push(p); kept.push({ ...f, pts: run }); run = []; }
    });
    if (run.length > 1) kept.push({ ...f, pts: run });
  } else if (f.pts.some((p) => inKeep(p))) kept.push(f);
}
features.length = 0;
features.push(...kept.filter((f) => f.pts.length > 1));

/* ---------- write ---------- */
const line = (pts) => ({ type: 'LineString', coordinates: pts.map(toLL) });
const poly = (pts) => ({ type: 'Polygon', coordinates: [[...pts.map(toLL)]] });
const fc = {
  type: 'FeatureCollection',
  meta: {
    source: 'OpenStreetMap, read once through the public Overpass service', licence: 'ODbL', attribution: 'Map data © OpenStreetMap contributors',
    read: (fromRaw ? 'from a kept answer, ' : '') + new Date().toISOString().slice(0, 10), osmBase: raw.osm3s?.timestamp_osm_base ?? null,
    pin, box: { south: +box.s.toFixed(6), west: +box.w.toFixed(6), north: +box.n.toFixed(6), east: +box.e.toFixed(6) }, halfWidthM: Math.round(KEEP_W), halfHeightM: Math.round(KEEP_H), queryHalfWidthM: HALF_W, queryHalfHeightM: HALF_H,
    landmark: landmark ? landmark.name : null, routeMetres: Math.round(routeLen),
  },
  features: [
    ...features.map((f) => ({ type: 'Feature', properties: f.cls ? { kind: f.kind, class: f.cls } : { kind: f.kind }, geometry: f.kind === 'road' || f.kind === 'river' ? line(f.pts) : poly(f.pts) })),
    { type: 'Feature', properties: { kind: 'route' }, geometry: line(route) },
    { type: 'Feature', properties: { kind: 'landmark', name: landmark?.name ?? null }, geometry: { type: 'Point', coordinates: toLL(route[0]) } },
    { type: 'Feature', properties: { kind: 'door' }, geometry: { type: 'Point', coordinates: toLL([0, 0]) } },
  ],
};
writeFileSync(OUT, JSON.stringify(fc) + '\n');
const count = (k) => features.filter((f) => f.kind === k).length;
console.log(`Wrote ${OUT.slice(ROOT.length + 1)}: ${count('road')} road runs, ${count('block')} blocks, ${count('park')} parks, ${count('water')} water, ${count('river')} river runs; landmark ${landmark ? `"${landmark.name}"` : 'not found'}; route ${Math.round(routeLen)} m.`);
