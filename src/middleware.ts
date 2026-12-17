/* middleware.ts — runs on every page request. Only on the hosted copy (SITE_HOSTED=1, see lib/hosted.ts): asks search
   engines not to list the page, and marks every contact link inert in the page's HTML. On this computer it does
   nothing. */
import { defineMiddleware } from 'astro:middleware';
import { isHosted, markInert } from './lib/hosted.ts';

export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  if (!isHosted()) return response;
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('text/html')) return response;
  const { html, count } = markInert(await response.text());
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.set('X-Inert-Links', String(count));
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
});
