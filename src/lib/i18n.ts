/* i18n.ts — the three languages and the words.
   The address decides the language (site map §7): English unprefixed, /hinglish, /hi. Nothing here reads files;
   the words arrive from the source layer through getSiteState, and components use `site.t()` / `site.rich()`.

   Keys: "namespace:path". The namespace is `words` (the shared word list, the default when no namespace is
   given), `finder`, `questions`, or a page id (`home`). Examples:
     site.t('actions.book')                    → "Book a visit"
     site.t('home:hero.headline')              → "Your family doctor and your gynaecologist, in one clinic."
     site.rich('home:hero.headline')           → [{ text: "Your family … in ", key: false }, { text: "one clinic", key: true }, { text: ".", key: false }]
     site.t('actions.bookWith', { doctor: site.practice… })   per-call values fill {doctor}, {time}, …
   *Asterisks* in a word file mark the heading's one crimson key word: `t()` drops them, `rich()` returns them as
   `key: true` segments for the component to wrap (e.g. <em class="key">). Hindi shows the key word without italics. */

import { joinList } from './clock.ts';
import { flatten, type Flat } from './words-check.ts';
import { LANGS, type Lang } from './types.ts';

export interface LangMeta {
  id: Lang;
  /** address prefix: "", "/hinglish", "/hi" */
  prefix: string;
  /** the <html lang> value */
  htmlLang: string;
  /** Open Graph locale */
  ogLocale: string;
  /** the language switch's label, always in its own script */
  label: string;
  /** the control-room switch that can take this language off the site (English has none) */
  switchKey: string | null;
}

export const LANG_META: Record<Lang, LangMeta> = {
  en: { id: 'en', prefix: '', htmlLang: 'en-IN', ogLocale: 'en_IN', label: 'English', switchKey: null },
  hinglish: { id: 'hinglish', prefix: '/hinglish', htmlLang: 'hi-Latn', ogLocale: 'hi_IN', label: 'Hinglish', switchKey: 'lang.hinglish' },
  hi: { id: 'hi', prefix: '/hi', htmlLang: 'hi', ogLocale: 'hi_IN', label: 'हिंदी', switchKey: 'lang.hindi' },
};

export { LANGS };

export interface Segment {
  text: string;
  /** true for the crimson key word */
  key: boolean;
}

export type Vars = Record<string, string | number>;

/** Fills {placeholders}. An unknown placeholder is an error (never shown to a visitor as "{name}"). */
export function format(template: string, vars: Vars, keyForErrors = ''): string {
  return template.replace(/\{([\w.-]+)\}/g, (_whole, name: string) => {
    if (!(name in vars)) throw new Error(`Words: "${keyForErrors}" uses {${name}}, which has no value.`);
    return String(vars[name]);
  });
}

/** Splits *key word* markers into segments. */
export function splitKey(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), key: false });
    out.push({ text: m[1] ?? '', key: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), key: false });
  return out;
}

export const stripKey = (text: string) => text.replace(/\*([^*]+)\*/g, '$1');

/** No line break straight after a hyphen inside a word ("स्त्री-रोग", "follow-up"): a word joiner (U+2060, invisible,
    ignored by screen readers) follows each such hyphen (final check, c). A middle dot never starts a line either
    ("Physician · Diabetologist", "नीला दरवाज़ा · फ़र्स्ट फ़्लोर"): the space before it becomes a no-break space, so a
    line may break only after the dot. */
export const keepHyphens = (text: string) =>
  text.replace(/(\p{L}\p{M}*)-(?=\p{L})/gu, '$1-\u2060').replace(/ \u00B7 /g, '\u00A0\u00B7 ');

/** Words that leave the page (the tab, a search result, a note, a message): without those invisible joiners. */
export const plain = (text: string): string => text.replace(/\u2060/g, '');

/** "₹700", "₹1,200", "₹1,10,000" (Indian grouping). */
export function formatRupees(amount: number): string {
  const s = String(Math.round(amount));
  if (s.length <= 3) return `₹${s}`;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${rest},${last3}`;
}

export interface FallbackUse {
  key: string;
  lang: Lang;
}

/**
 * The words of one page view, in one language. Built by getSiteState; components only call its methods.
 * A key missing in Hinglish or Hindi falls back to English only when `allowFallback` (astro dev); otherwise it throws.
 */
export class Words {
  readonly lang: Lang;
  private readonly flat: Record<string, { en: Flat; local: Flat }>;
  private vars: Vars;
  private readonly allowFallback: boolean;
  /** keys that fell back to English during this render (shown in the review panel) */
  readonly fallbacksUsed = new Set<string>();

  constructor(opts: { lang: Lang; bundles: Record<string, Partial<Record<Lang, unknown>>>; vars?: Vars; allowFallback: boolean }) {
    this.lang = opts.lang;
    this.allowFallback = opts.allowFallback;
    this.vars = { ...(opts.vars ?? {}) };
    this.flat = {};
    for (const [ns, files] of Object.entries(opts.bundles)) {
      this.flat[ns] = { en: flatten(files.en ?? {}), local: flatten(files[opts.lang] ?? {}) };
    }
  }

  /** Adds standard values ({physician}, {fee.physician} …); see buildVars in site-state.ts. */
  addVars(vars: Vars): void {
    Object.assign(this.vars, vars);
  }

  get values(): Readonly<Vars> {
    return this.vars;
  }

  private split(key: string): [string, string] {
    const i = key.indexOf(':');
    return i === -1 ? ['words', key] : [key.slice(0, i), key.slice(i + 1)];
  }

  has(key: string): boolean {
    const [ns, path] = this.split(key);
    return !!this.flat[ns]?.en[path];
  }

  /** The template as written (markers and placeholders kept). */
  raw(key: string): string {
    const [ns, path] = this.split(key);
    const files = this.flat[ns];
    const en = files?.en[path];
    if (en === undefined) throw new Error(`Words: no English text for "${key}".`);
    if (this.lang === 'en') return en;
    const local = files?.local[path];
    if (local !== undefined && local.trim() !== '') return local;
    if (!this.allowFallback) throw new Error(`Words: "${key}" has no ${this.lang} text (only astro dev may fall back to English).`);
    this.fallbacksUsed.add(key);
    return en;
  }

  /** Plain text: placeholders filled, key-word markers dropped. */
  t(key: string, vars: Vars = {}): string {
    return keepHyphens(stripKey(format(this.raw(key), { ...this.vars, ...vars }, key)));
  }

  /** Segments with the key word marked. */
  rich(key: string, vars: Vars = {}): Segment[] {
    return splitKey(keepHyphens(format(this.raw(key), { ...this.vars, ...vars }, key)));
  }

  /** "a, b and c" in this language. */
  list(items: string[]): string {
    return joinList(items, this.lang);
  }
}

/** A number stays on the line of the word before it: "Sector 18," never breaks between the two. */
export const keepNumbers = (text: string): string => text.replace(/ (?=\d+(,|$))/g, '\u00A0');

/** The street line of the address as pages show it: its numbers and the area's name ("Indira Nagar") never part at a line's end. */
export function streetLine(address: { line1: Record<Lang, string>; area: Record<Lang, string> }, lang: Lang): string {
  const area = address.area[lang].replaceAll('\u00A0', ' ');
  return keepNumbers(address.line1[lang]).replace(area, area.replaceAll(' ', '\u00A0'));
}
