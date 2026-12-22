/* site-map.ts — what /robots.txt and /sitemap.xml say. Both follow the one switch the "do not list me" request follows
   (lib/hosted.ts): while the copy online is hidden, robots.txt lets search engines in, so that they can read that request on
   every page, and there is no site map; once it is open, robots.txt names the site map, and that lists every page in every
   language that is switched on. A page the practice switched off is not in it, nor are the two pages about one person's visit. */
import { isWritten } from './open-page.ts';
import { resolve } from './routes.ts';
import { LANG_META } from './i18n.ts';
import type { SiteState } from './site-state.ts';
import type { Lang } from './types.ts';

const PERSONAL = ['bookConfirmed', 'myBooking'];

export function robotsText(site: SiteState, hidden: boolean): string {
  return ['User-agent: *', 'Disallow:', ...(hidden ? [] : ['', `Sitemap: ${root(site)}/sitemap.xml`]), ''].join('\n');
}

export function siteMapXml(site: SiteState): string {
  const urls = site.routes
    .all()
    .filter((p) => !PERSONAL.includes(p.key) && resolve(p.englishPath, site, site.switches, { dev: false }).kind === 'page' && isWritten(site, p.key))
    .flatMap((p) => {
      const langs = Object.entries(site.routes.alternates(p.englishPath)) as Array<[Lang, string]>;
      const links = [...langs.map(([l, href]) => [LANG_META[l].htmlLang, href]), ['x-default', p.englishPath]]
        .map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${root(site)}${href}"/>`)
        .join('');
      return langs.map(([, href]) => `<url><loc>${root(site)}${href}</loc>${links}</url>`);
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

const root = (site: SiteState): string => site.settings.siteUrl.replace(/\/$/, '');
