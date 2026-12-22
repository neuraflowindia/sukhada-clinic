/* page-headers.ts — the answer headers that depend on the page itself; src/middleware.ts puts them on every finished page
   (the fixed ones are in vercel.json). Not under `astro dev`, whose own scripts would be blocked.
     Content-Security-Policy  scripts, frames and requests only from this site and from Cloudflare's check for people
                              (lib/booking/turnstile.ts); each small script inside the page is allowed by its own
                              hash, taken from the finished page, so changing one needs nothing here.
                              Styles stay open to inline ones: the pages place things with style attributes.
     Cache-Control            the booking pages are kept nowhere, neither by the host nor by the browser: a visit can stand on them. */
import { createHash } from 'node:crypto';

const CHECK = 'https://challenges.cloudflare.com';
const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const DATA = /\btype=["']?application\/(?:ld\+)?json/i;

/** The page's Content-Security-Policy. */
export function contentPolicy(html: string): string {
  const hashes = new Set<string>();
  for (const [, attrs, code] of html.matchAll(SCRIPT)) {
    if (!code || /\bsrc=/i.test(attrs!) || DATA.test(attrs!)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  }
  return [
    "default-src 'self'",
    `script-src 'self' ${CHECK} ${[...hashes].join(' ')}`.trimEnd(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    `frame-src ${CHECK}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** The booking pages and "My booking", in every language: astro.config.mjs keeps the same addresses out of the host's cache. */
export const isVisitPage = (pathname: string): boolean => /^\/(?:hinglish\/|hi\/)?(?:book|my-booking)(?:\/|$)/.test(pathname);
