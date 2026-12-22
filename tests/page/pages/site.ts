/* site.ts — the website's own state (words, switches, hours, addresses) for a test: the real code on the real files
   (content-files.ts stands in for Astro's reader). What a test wants different (a switch, the hour, a holiday, leave) goes
   in the way the review panel's cookie does. */
import { serializeOverrides, type DevOverrides } from '../../../src/lib/dev-overrides.ts';
import { getSiteState, type SiteState } from '../../../src/lib/site-state.ts';

export type { SiteState };
export const siteAt = (path: string, change: DevOverrides = {}): Promise<SiteState> =>
  getSiteState({ url: new URL(`http://localhost${path}`), cookies: { get: () => ({ value: serializeOverrides(change) }) } });
