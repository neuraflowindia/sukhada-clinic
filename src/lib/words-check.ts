/* words-check.ts — which keys are words (translated text), and which are missing in a language.
   Pure: used by the content loader (a production build fails on any missing key), by i18n.ts (the English
   fallbacks allowed only under `astro dev`, listed in the review panel) and by scripts/check-lib.ts. */

import { LANGS, type Lang } from './types.ts';

export type Flat = Record<string, string>;

/** Flattens nested YAML into dot paths: { hero: { headline: "…" } } → { "hero.headline": "…" }. Arrays are structure, not words. */
export function flatten(value: unknown, prefix = '', out: Flat = {}): Flat {
  if (typeof value === 'string') {
    if (prefix) out[prefix] = value;
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  }
  return out;
}

const FINDER_TEXT_FIELDS = new Set(['label', 'when', 'dangerLine', 'otherwise', 'doctorNote', 'followUp']);

/** Namespaces: `words`, `finder`, `questions`, and one per page (`home`, later `visit`, …). */
export function isTextKey(namespace: string, path: string): boolean {
  if (namespace === 'finder') {
    if (path.startsWith('ui.')) return true;
    const m = /^chips\.[^.]+\.([^.]+)$/.exec(path);
    return !!m?.[1] && FINDER_TEXT_FIELDS.has(m[1]);
  }
  if (namespace === 'questions') return /^[^.]+\.(q|parts\.[^.]+)$/.test(path);
  return true;
}

/** The text keys of the English file. */
export function textKeys(namespace: string, en: Flat): string[] {
  return Object.keys(en).filter((k) => isTextKey(namespace, k));
}

export interface MissingReport {
  namespace: string;
  lang: Lang;
  missing: string[];
  /** keys present in the translation but not in English (typos, or keys English dropped) */
  extra: string[];
}

export function compareLanguage(namespace: string, lang: Lang, en: Flat, other: Flat): MissingReport {
  const wanted = textKeys(namespace, en);
  const have = new Set(Object.keys(other).filter((k) => (other[k] ?? '').trim() !== ''));
  return {
    namespace,
    lang,
    missing: wanted.filter((k) => !have.has(k)),
    extra: Object.keys(other).filter((k) => !(k in en) && isTextKey(namespace, k)),
  };
}

/**
 * The headings and buttons that must exist in all three languages already (chunk 03 plan §7, the test-line table).
 * Paragraphs may fall back to English under `astro dev`; these may not, even there.
 */
export const REQUIRED_EVERYWHERE: Record<string, string[]> = {
  /* chunk 05 (16 Dec 2026): the new Home's headings and buttons; the retired doors and "Care we share" keys
     are no longer required, so they can be deleted with their components */
  home: [
    'hero.headline',
    'body.title',
    'body.seeCare',
    'doctors.title',
    'timings.title',
    'visit.title',
    'reviews.title',
    'reviews.previous',
    'reviews.next',
    'visitUs.title',
    'questions.title',
    'questions.all',
    'questions.ask.title',
  ],
  words: [
    'actions.book',
    'actions.bookShort',
    'actions.call',
    'actions.whatsapp',
    'actions.callWhatsapp',
    'actions.callToBook',
    'actions.bookWith',
    'actions.aboutDoctor',
    'actions.directions',
    'status.openNow',
    'status.closedNow',
    'status.doctorTill',
    'status.opensTomorrow',
    'status.replyFrom',
    'emergency.short',
    'emergency.dangerHead',
    'nav.generalMedicine',
    'nav.womensHealth',
    'nav.ourDoctors',
    'nav.checkUps',
    'nav.visitUs',
    'nav.questions',
    'nav.menu',
    'theme.day',
    'theme.night',
    'display.textSize',
    'display.sound',
  ],
  finder: ['chips.olderParent.label', 'chips.womensCheckUp.label', 'chips.tryingForBaby.label'],
};

/* ---------- D-046: no sub-line under a heading (chunk 05 plan §6.4) ----------
   A heading stands alone on every page. A word key named like a sub-line (`lead`, `sub`, `subtitle`, `subline`,
   `intro`, `tagline`, `standfirst`, `strapline`, `kicker`, `blurb`, `statementTwo` …, also with a suffix such as
   `leadShort` or `subCall`) that sits directly beside a heading key (`title…`, `headline…`, `heading…`) in the same
   group fails the strict build. Allowed: the visit steps' short lines (the owner's exception) and the page's
   `meta` group (the search-result description is not shown under a heading). */
const SUB_LINE_KEY = /^(lead|sub|subtitle|subline|subheading|subtext|intro|tagline|standfirst|strap|strapline|kicker|blurb|statement(one|two|three)?)(short|long|call|off|one|two|\d)?$/i;
const HEADING_KEY = /^(title|headline|heading)/i;
const SUB_LINE_ALLOWED: RegExp[] = [/^visit\.steps\./, /^meta\./];

/** The English keys of a word file that are sub-lines under a heading (D-046); empty when the file is clean. */
export function subLinesUnderHeadings(namespace: string, en: Flat): string[] {
  const keys = textKeys(namespace, en);
  const lastPart = (k: string) => k.slice(k.lastIndexOf('.') + 1);
  const parent = (k: string) => (k.includes('.') ? k.slice(0, k.lastIndexOf('.')) : '');
  const headed = new Set(keys.filter((k) => HEADING_KEY.test(lastPart(k))).map(parent));
  return keys.filter((k) => SUB_LINE_KEY.test(lastPart(k)) && headed.has(parent(k)) && !SUB_LINE_ALLOWED.some((re) => re.test(k)));
}

/** Word-file ids look like `words/en`, `finder/hi`, `questions/hinglish`, `pages/home/en` → namespace and language. */
export function splitWordsId(id: string): { namespace: string; lang: Lang } | null {
  const parts = id.split('/');
  const lang = parts.pop() as Lang;
  if (!LANGS.includes(lang)) return null;
  const namespace = parts[0] === 'pages' ? parts.slice(1).join('/') : parts.join('/');
  return { namespace, lang };
}
