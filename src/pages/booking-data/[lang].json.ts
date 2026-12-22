/* /booking-data/<language>.json — the booking panel's words, doctors and everyday words, in one language (loader.ts asks for
   it at the first touch of a Book control). Built from the same site state as the pages, and cached like them. */
import type { APIRoute } from 'astro';
import { bookingData } from '../../components/parts/booking/data.ts';
import { LANG_META } from '../../lib/i18n.ts';
import { getSiteState } from '../../lib/site-state.ts';
import { LANGS, type Lang } from '../../lib/types.ts';

export const GET: APIRoute = async ({ params, url, cookies }) => {
  const lang = LANGS.find((l) => l === params.lang) as Lang | undefined;
  if (!lang) return new Response(null, { status: 404 });
  /* the address decides the language: the state of that language's own booking page */
  const site = await getSiteState({ url: new URL(`${LANG_META[lang].prefix}/book`, url), cookies });
  if (!site.switches.booking) return new Response(null, { status: 404 });
  return new Response(JSON.stringify(bookingData(site)), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': import.meta.env.DEV ? 'no-store' : 'public, max-age=60' } });
};
