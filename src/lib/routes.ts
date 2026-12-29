/* routes.ts — every address of the site, for 24 pages × 3 languages.
   Every page route (src/pages, through src/lib/open-page.ts) asks `resolve()` which page and language an address is;
   everything else asks `path()` for an address (links to pages not built yet already carry their final addresses)
   and `alternates()` for the language switch and, later, hreflang. Pure: no Astro imports.

   Page keys: home · doctors · doctor:<role> · door:<general|women> · checkUps · visit · emergency ·
   questions · library · article:<slug> · book · bookConfirmed · myBooking · privacy · terms · cancellations
   `care:<id>` is not a page: `path()` answers with that problem's section of its door's page. */

import { LANG_META } from './i18n.ts';
import { DOOR_OF_ROLE, LANGS, ROLES, type Care, type DoorId, type Lang, type Practice, type Role, type Switches } from './types.ts';

export type Template = 'T1' | 'T2' | 'T3' | 'T4' | 'T6' | 'T7' | 'T8' | 'T9' | 'T10' | 'T11';

export interface RouteContext {
  care: Care;
  practice: Practice;
  /** the library's articles (articles.yaml), each with its doctor */
  articles?: ReadonlyArray<{ slug: string; author: Role }>;
}

export type NotFoundReason =
  | { kind: 'unknown' }
  | { kind: 'bookingOff' }
  | { kind: 'doctorOff'; otherDoor: DoorId | null }
  | { kind: 'sectionOff'; switchKey: string };

export type Resolution =
  | { kind: 'page'; lang: Lang; page: string; template: Template; englishPath: string }
  | { kind: 'redirect'; to: string; status: 301 | 302 }
  | { kind: 'notFound'; lang: Lang; reason: NotFoundReason; englishPath: string }
  | { kind: 'dev'; name: string };

interface PageDef {
  key: string;
  englishPath: string;
  template: Template;
}

const STATIC_PAGES: PageDef[] = [
  { key: 'home', englishPath: '/', template: 'T1' },
  { key: 'doctors', englishPath: '/doctors', template: 'T3' },
  { key: 'checkUps', englishPath: '/check-ups', template: 'T6' },
  { key: 'visit', englishPath: '/visit', template: 'T6' },
  { key: 'emergency', englishPath: '/emergency', template: 'T6' },
  { key: 'questions', englishPath: '/questions', template: 'T7' },
  { key: 'library', englishPath: '/health-library', template: 'T8' },
  { key: 'book', englishPath: '/book', template: 'T9' },
  { key: 'bookConfirmed', englishPath: '/book/confirmed', template: 'T9' },
  { key: 'myBooking', englishPath: '/my-booking', template: 'T9' },
  { key: 'privacy', englishPath: '/privacy', template: 'T10' },
  { key: 'terms', englishPath: '/terms', template: 'T10' },
  { key: 'cancellations', englishPath: '/cancellations-and-refunds', template: 'T10' },
];

/** Every page with its English address. */
export function allPages(ctx: RouteContext): PageDef[] {
  return [
    ...STATIC_PAGES,
    ...ROLES.map((r) => ({ key: `doctor:${r}`, englishPath: `/doctors/${r}`, template: 'T2' as const })),
    ...ctx.care.doors.map((d) => ({ key: `door:${d.id}`, englishPath: d.path, template: 'T4' as const })),
    ...(ctx.articles ?? []).map((a) => ({ key: `article:${a.slug}`, englishPath: `/health-library/${a.slug}`, template: 'T8' as const })),
  ];
}

function withPrefix(englishPath: string, lang: Lang): string {
  const prefix = LANG_META[lang].prefix;
  if (!prefix) return englishPath;
  return englishPath === '/' ? prefix : `${prefix}${englishPath}`;
}

/** A page's address in a language: path('care:diabetes', 'hi') → "/hi/internal-medicine#diabetes"; path('home', 'hinglish') → "/hinglish". */
export function path(ctx: RouteContext, pageKey: string, lang: Lang): string {
  const englishPath = pageKey.startsWith('care:')
    ? ctx.care.pages.find((p) => p.id === pageKey.slice(5))?.path
    : allPages(ctx).find((p) => p.key === pageKey)?.englishPath;
  if (!englishPath) throw new Error(`routes: no page "${pageKey}"`);
  return withPrefix(englishPath, lang);
}

/** The same page in each language that is switched on (the language switch; later hreflang). */
export function alternates(englishPath: string, switches: Switches): Partial<Record<Lang, string>> {
  const out: Partial<Record<Lang, string>> = {};
  for (const lang of languagesOn(switches)) out[lang] = withPrefix(englishPath, lang);
  return out;
}

export function languagesOn(switches: Switches): Lang[] {
  return LANGS.filter((l) => {
    const key = LANG_META[l].switchKey;
    return !key || switches[key] !== false;
  });
}

/** Splits "/hi/womens-health" → { lang: 'hi', rest: '/womens-health' }. */
export function splitLang(pathname: string): { lang: Lang; rest: string } {
  for (const lang of LANGS) {
    const prefix = LANG_META[lang].prefix;
    if (!prefix) continue;
    if (pathname === prefix) return { lang, rest: '/' };
    if (pathname.startsWith(`${prefix}/`)) return { lang, rest: pathname.slice(prefix.length) || '/' };
  }
  return { lang: 'en', rest: pathname };
}

function normalize(pathname: string): string {
  let p = pathname.replace(/\/{2,}/g, '/').toLowerCase();
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p || '/';
}

/** Shortcut and forwarding addresses, English rest → English target (may carry a #section). */
function shortcut(rest: string, ctx: RouteContext): string | null {
  const fixed: Record<string, string> = {
    '/contact': '/visit#contact',
    '/fees': '/visit#fees',
    '/timings': '/visit#timings',
    '/about': '/doctors',
    '/appointment': '/book',
    '/appointments': '/book',
    /* the pages of the clinic's earlier website at the same address (saved links, Google) */
    '/treatment': '/doctors',
    '/about-clinic': '/doctors',
    '/meet-doctor': '/doctors',
    '/booking': '/book',
    '/booking-details': '/my-booking',
    '/booking-help': '/my-booking',
  };
  if (fixed[rest]) return fixed[rest];
  /* /dr-sanjay, and with the surname as the earlier website had it: /dr-sanjay-gupta */
  const dr = /^\/dr-([a-z-]+)$/.exec(rest);
  if (dr) {
    const doc = ctx.practice.doctors.find((d) => dr[1] === d.name.slug || dr[1] === d.name.full.en.replace(/^Dr\.\s*/, '').trim().toLowerCase().replace(/\s+/g, '-'));
    return doc ? `/doctors/${doc.role}` : null;
  }
  /* a problem typed as an address of its own: /womens-health/pcos → /womens-health#pcos (under either door) */
  const typed = /^\/([a-z-]+)\/([a-z0-9-]+)$/.exec(rest);
  if (typed && ctx.care.doors.some((d) => d.path === `/${typed[1]}`)) return ctx.care.pages.find((p) => p.id === typed[2])?.path ?? null;
  return null;
}

/**
 * What an address is. `switches` applies the control room (switched-off pages show the not-found page with
 * a helpful line; a switched-off language forwards to English). `dev` allows the dev-only addresses /_<name>.
 */
export function resolve(pathname: string, ctx: RouteContext, switches: Switches, opts: { dev: boolean }): Resolution {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    /* keep it as typed */
  }
  const norm = normalize(decoded);
  /* written as an address again: a Hindi letter left bare in a redirect stops the answer */
  if (norm !== decoded) return { kind: 'redirect', to: norm.split('/').map(encodeURIComponent).join('/'), status: 301 };

  if (/^\/_[a-z-]+$/.test(norm)) return opts.dev ? { kind: 'dev', name: norm.slice(2) } : { kind: 'notFound', lang: 'en', reason: { kind: 'unknown' }, englishPath: norm };

  const { lang, rest } = splitLang(norm);

  const target = shortcut(rest, ctx);
  if (target) return { kind: 'redirect', to: withPrefix(target, lang), status: 301 };

  const page = allPages(ctx).find((p) => p.englishPath === rest);
  if (!page) return { kind: 'notFound', lang, reason: { kind: 'unknown' }, englishPath: rest };

  /* a language switched off forwards to the English page */
  if (!languagesOn(switches).includes(lang)) return { kind: 'redirect', to: page.englishPath, status: 302 };

  const off = switchedOff(page.key, ctx, switches);
  if (off) return { kind: 'notFound', lang, reason: off, englishPath: rest };
  return { kind: 'page', lang, page: page.key, template: page.template, englishPath: rest };
}

function switchedOff(key: string, ctx: RouteContext, s: Switches): NotFoundReason | null {
  const [kind, param] = key.split(':') as [string, string | undefined];
  const shown = (r: Role) => s[`show.${r}`] !== false;
  const otherDoor = (r: Role): DoorId | null => {
    const other = ROLES.find((x) => x !== r)!;
    return shown(other) ? DOOR_OF_ROLE[other] : null;
  };
  switch (kind) {
    case 'doctor': {
      const r = param as Role;
      return shown(r) ? null : { kind: 'doctorOff', otherDoor: otherDoor(r) };
    }
    case 'door': {
      const r = (Object.keys(DOOR_OF_ROLE) as Role[]).find((x) => DOOR_OF_ROLE[x] === param)!;
      return shown(r) ? null : { kind: 'doctorOff', otherDoor: otherDoor(r) };
    }
    case 'book':
    case 'bookConfirmed':
    case 'myBooking':
      return s.booking === false ? { kind: 'bookingOff' } : null;
    case 'library':
      return s.library === false ? { kind: 'sectionOff', switchKey: 'library' } : null;
    case 'article': {
      if (s.library === false) return { kind: 'sectionOff', switchKey: 'library' };
      const r = ctx.articles!.find((a) => a.slug === param)!.author;
      return shown(r) ? null : { kind: 'doctorOff', otherDoor: otherDoor(r) };
    }
    case 'checkUps':
      return s.checkUpsPage === false ? { kind: 'sectionOff', switchKey: 'packages' } : null;
    default:
      return null;
  }
}

/** A small helper bound to one context, handed to components as `site.routes`. */
export function makeRoutes(ctx: RouteContext, switches: Switches) {
  return {
    path: (pageKey: string, lang: Lang) => path(ctx, pageKey, lang),
    alternates: (englishPath: string) => alternates(englishPath, switches),
    languagesOn: () => languagesOn(switches),
    all: () => allPages(ctx),
  };
}

export type Routes = ReturnType<typeof makeRoutes>;
