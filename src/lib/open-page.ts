/* open-page.ts — what every route file does first: work out the site's state for this address, then answer with a
   redirect, a "not found" (with its 404) or the page.
   Why several route files and not one: Astro gives a route the styles of every template that the route file can reach.
   With one route for the whole site each page carried all the others' styles, and every new page type made Home heavier.
   So every page type has its own thin route files (src/pages/index.astro, src/pages/doctors/[role].astro,
   src/pages/internal-medicine.astro, src/pages/health-library/, src/pages/book/ … and the two language copies under src/pages/hinglish and src/pages/hi);
   src/pages/[...path].astro answers every other address. routes.ts still decides everything about an address.
   Never cached under `astro dev`. */
import { getSiteState, type SiteState } from './site-state.ts';
import { doorHasPage } from './problems.ts';
import { articleBySlug } from './articles.ts';
import type { NotFoundReason } from './routes.ts';
import type { DoorId } from './types.ts';

interface PageLike {
  url: URL;
  cookies: { get(name: string): { value: string } | undefined };
  response: { status?: number; headers: Headers };
  redirect(path: string, status?: 301 | 302 | 303 | 307 | 308): Response;
}
interface Opened {
  site: SiteState;
  /** a redirect to return at once */
  response: Response | null;
  /** set when the address has no page; the 404 status is already on the answer */
  reason: NotFoundReason | null;
}

/** A doctor, a door or an article whose words are not written yet has no page (the site map leaves it out too). */
export function isWritten(site: SiteState, page: string): boolean {
  const [kind, id] = page.split(':') as [string, string | undefined];
  if (kind === 'doctor') return site.has(`doctor:${id}.meta.title`);
  if (kind === 'door') return doorHasPage(site, id as DoorId);
  if (kind === 'article') return !!articleBySlug(site, id!);
  return true;
}

export async function openPage(Astro: PageLike): Promise<Opened> {
  const site = await getSiteState(Astro);
  const route = site.route;
  if (import.meta.env.DEV) Astro.response.headers.set('Cache-Control', 'no-store');
  if (route.kind === 'redirect') return { site, response: Astro.redirect(route.to, route.status), reason: null };
  let reason: NotFoundReason | null = route.kind === 'notFound' ? route.reason : null;
  if (route.kind === 'page' && !isWritten(site, route.page)) reason = { kind: 'unknown' };
  if (reason) Astro.response.status = 404;
  return { site, response: null, reason };
}
