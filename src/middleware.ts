/* middleware.ts — runs on every page request.
   The finished site: gives each page the headers of lib/page-headers.ts.
   The hosted copy (SITE_HOSTED=1, see lib/hosted.ts): asks search engines not to list the page, and marks every contact
   link inert in the page's HTML.
   Under `astro dev` on this computer it does nothing. */
import { defineMiddleware } from 'astro:middleware';
import { isHosted, markInert } from './lib/hosted.ts';
import { contentPolicy, isVisitPage } from './lib/page-headers.ts';

export const onRequest = defineMiddleware(async ({ url }, next) => {
  const response = await next();
  const hosted = isHosted();
  if (!hosted && !import.meta.env.PROD) return response;
  if (hosted) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  const type = response.headers.get('content-type') ?? '';
  if (!type.includes('text/html')) return response;

  let html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  if (hosted) {
    const marked = markInert(html);
    html = marked.html;
    headers.set('X-Inert-Links', String(marked.count));
  }
  if (import.meta.env.PROD) {
    headers.set('Content-Security-Policy', contentPolicy(html));
    if (isVisitPage(url.pathname)) headers.set('Cache-Control', 'private, no-store');
  }
  return new Response(html, { status: response.status, statusText: response.statusText, headers });
});
