/* plates.ts — the plate registry for the art components: plates.yaml (through site.plates) joined with the pictures
   made before every dev, build and check by scripts/make-images.mjs (public/img/plates/, listed in
   src/generated/images.json: AVIF and WebP at 256 / 512 / 1024, content-named; no image function on the server, no
   PNG shipped), and with the line drawing and silhouette from src/assets/plates/.
   Everything here runs on the server; nothing of it is sent to the browser except the markup it helps draw. */
import type { SiteState } from '../../lib/site-state.ts';
import type { Lang } from '../../lib/types.ts';

export type Ellipse = [number, number, number, number];
export interface PlateEffect {
  kind: 'beat' | 'duct' | 'glow' | 'glint' | 'still' | 'breath' | 'warmth';
  origin?: [number, number];
  glow?: Array<[number, number, number]>;
  duct?: string;
  glint?: [number, number, number, number];
}
export interface PlateDef {
  key: string;
  kind: 'organ' | 'object' | 'bisque';
  colour: string;
  lines: string;
  silhouette: string;
  size: { w: number; h: number };
  alt: Record<Lang, string>;
  effect: PlateEffect;
  regions: Record<string, Ellipse[]>;
}
/** One picture in several widths and two formats (scripts/make-images.mjs). */
export interface PictureSet {
  w: number;
  h: number;
  widths: number[];
  avif: Record<string, string>;
  webp: Record<string, string>;
}
interface ImageManifest {
  plates: Record<string, PictureSet>;
  shadows: Record<string, string>;
  portraits: Record<string, PictureSet>;
  /** photographs of the doctors' certificates (practice.yaml `certificates`) */
  certificates: Record<string, PictureSet>;
  /** the body figure's layers and organ atlas (chunk 05 §10.1; scripts/make-body-layers.mjs) */
  body: Record<string, PictureSet>;
  /** every other folder of src/assets under its own name: `desk`, `tray` … (scripts/make-images.mjs) */
  [folder: string]: Record<string, PictureSet | string>;
}
const manifestFile = import.meta.glob<ImageManifest>('../../generated/images.json', { eager: true, import: 'default' });
const manifest: ImageManifest | undefined = Object.values(manifestFile)[0];
const NO_MANIFEST = 'src/generated/images.json is missing: run `npm run images` (it runs by itself before dev, build and check)';

/** A picture in all its widths: `kind` is its folder in src/assets ('plates', 'portraits', 'desk', 'tray' …), `key` its file name. */
export function pictureSet(kind: string, key: string): PictureSet {
  if (!manifest) throw new Error(NO_MANIFEST);
  const set = manifest[kind]?.[key];
  if (!set || typeof set === 'string') throw new Error(`No ${kind} picture "${key}" in src/generated/images.json: run \`npm run images\``);
  return set;
}

/** The link-preview picture of an article (public/img/share/): the path of its JPEG. */
export function sharePicture(key: string): string | undefined {
  const file = manifest?.share?.[key];
  return typeof file === 'string' ? file : undefined;
}

/** srcset text for one format: "url 256w, url 512w, …". */
export const srcset = (set: PictureSet, fmt: 'avif' | 'webp'): string =>
  set.widths.map((w) => `${set[fmt][String(w)]} ${w}w`).join(', ');

/** The fallback src: the WebP nearest 512 px wide. */
export const fallbackSrc = (set: PictureSet): string => {
  const w = set.widths.reduce((best, x) => (Math.abs(x - 512) < Math.abs(best - 512) ? x : best), set.widths[0]!);
  return set.webp[String(w)]!;
};

export interface PlateFiles {
  def: PlateDef;
  picture: PictureSet;
  /** the line drawing's paths (d attributes), in the drawing's own order: outline first */
  paths: string[];
  /** the silhouette's address (the examination light is masked to it) */
  silhouetteUrl: string;
  /** the baked shadow's address (public/img/plates/shadows/) */
  shadowUrl: string | null;
}

const lineFiles = import.meta.glob<string>('../../assets/plates/*-lines.svg', { eager: true, query: '?raw', import: 'default' });
const silhouetteFiles = import.meta.glob<string>('../../assets/plates/*-silhouette.svg', { eager: true, query: '?url', import: 'default' });

const byName = <T>(files: Record<string, T>, name: string): T | undefined => {
  const hit = Object.keys(files).find((p) => p.endsWith(`/${name}`));
  return hit ? files[hit] : undefined;
};

const pathCache = new Map<string, string[]>();
function parsePaths(svg: string): string[] {
  const out: string[] = [];
  for (const m of svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)) out.push(m[1]!);
  return out;
}

/** The plate `key` with its files; throws a clear error when the registry or a file is missing (a build fault). */
export function plateFiles(site: SiteState, key: string): PlateFiles {
  const list = ((site.plates as { plates?: PlateDef[] }).plates ?? []);
  const def = list.find((p) => p.key === key);
  if (!def) throw new Error(`Plate "${key}" is not in src/data/plates.yaml`);
  const picture = pictureSet('plates', def.colour.replace(/\.png$/, ''));
  let paths = pathCache.get(def.lines);
  if (!paths) {
    const raw = byName(lineFiles, def.lines);
    if (!raw) throw new Error(`Plate "${key}": src/assets/plates/${def.lines} is missing`);
    paths = parsePaths(raw);
    pathCache.set(def.lines, paths);
  }
  const silhouetteUrl = byName(silhouetteFiles, def.silhouette);
  if (!silhouetteUrl) throw new Error(`Plate "${key}": src/assets/plates/${def.silhouette} is missing`);
  const shadowUrl = manifest?.shadows[key] ?? null;
  return { def, picture, paths, silhouetteUrl, shadowUrl };
}

/** The padding of the baked shadow around the plate, in percent (scripts/make-plate-shadows.mjs PAD). */
export const SHADOW_PAD = 14;
