/* helpers.ts — a page's state as the site works it out (getSiteState on the real files), with switches turned and the day
   chosen the way the review panel does it: through its cookie. */
import { DEV_COOKIE, serializeOverrides, type DevOverrides } from '../../src/lib/dev-overrides.ts';
import { LANG_META } from '../../src/lib/i18n.ts';
import { getSiteState, type SiteState } from '../../src/lib/site-state.ts';
import { LANGS, type Lang } from '../../src/lib/types.ts';

export { LANGS };

/** What Astro hands a page: its address and its cookies. */
export function visit(path: string, overrides?: DevOverrides) {
  return {
    url: new URL(path, 'http://localhost'),
    cookies: { get: (name: string) => (overrides && name === DEV_COOKIE ? { value: serializeOverrides(overrides) } : undefined) },
  };
}
export const siteAt = (path: string, overrides?: DevOverrides): Promise<SiteState> => getSiteState(visit(path, overrides));

/** "/visit" in a language: "/hi/visit". */
export const inLang = (path: string, lang: Lang): string => (path === '/' ? LANG_META[lang].prefix || '/' : LANG_META[lang].prefix + path);

/** A state of Home with these switches turned off (or on: `{ payment: true }`). */
export const siteWith = (switches: Record<string, boolean>, lang: Lang = 'en', more: DevOverrides = {}): Promise<SiteState> => siteAt(inLang('/', lang), { ...more, switches });
export const off = (...keys: string[]): Record<string, boolean> => Object.fromEntries(keys.map((k) => [k, false]));

/** Without the hard spaces and the invisible joiners, which are not what a test looks at. */
export const read = (text: string | null | undefined): string => (text ?? '').replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
