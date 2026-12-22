/* hosted.ts — the copy of the website that is online before the practice's real details are in (chunk 04 plan §14,
   §0.1 rows 7–8). The deployment sets SITE_HOSTED=1; it is read on every request, never baked into the build, so the
   same build runs on this computer unchanged.
   On the hosted copy:
     - search engines are asked not to list any page (an X-Robots-Tag header from src/middleware.ts and a robots
       meta tag from layouts/Base.astro); robots.txt is not used to block crawling, so crawlers can read that request;
     - every link that would phone, text, email or WhatsApp a number or address gets `data-inert` (server) and a
       click on it does nothing (the inline script below, also covering the booking panel's links, which are drawn in
       the browser). The links keep their address and look, so the page looks and reads exactly as it will.
       The public numbers (DIALABLE below: 112, the ambulances, the poison line, the line for mental health) stay dialable:
       they are real, never invented.
       A WhatsApp link without a number (wa.me/?text=: the visitor picks who gets their own slip) reaches nobody of the
       practice's and stays live too. */

export function isHosted(): boolean {
  return typeof process !== 'undefined' && process.env?.SITE_HOSTED === '1';
}

/** Public numbers that always stay dialable (practice.yaml `emergency`), without spaces. */
export const DIALABLE = ['112', '108', '102', '14416', '1800116117'];

const CONTACT = /^(?:tel:|sms:|mailto:|https?:\/\/(?:wa\.me|api\.whatsapp\.com|(?:www\.)?whatsapp\.com)\/)/i;

/** True when a link address would reach a person of the practice (a public number does not). */
export function isContactHref(href: string): boolean {
  const h = href.trim().replace(/&amp;/g, '&');
  if (!CONTACT.test(h) || /^https:\/\/wa\.me\/\?text=/i.test(h)) return false;
  const tel = /^tel:\s*(\+?[\d\s-]+)$/i.exec(h);
  return !(tel && DIALABLE.includes(tel[1].replace(/[\s-]/g, '')));
}

/** Server: adds data-inert to every contact link in a page's HTML. Returns the page and how many links it marked. */
export function markInert(html: string): { html: string; count: number } {
  let count = 0;
  const out = html.replace(/<a\b([^>]*?)\bhref=(["'])(.*?)\2([^>]*)>/gis, (whole, pre: string, q: string, href: string, post: string) => {
    if (!isContactHref(href) || /\bdata-inert\b/.test(whole)) return whole;
    count++;
    return `<a${pre}href=${q}${href}${q}${post} data-inert>`;
  });
  return { html: out, count };
}

/** Browser: cancels a click (or a middle-click) on any contact link, including links drawn after the page loaded. */
export const inertScript = `(function(){var ok=/^(tel:(${DIALABLE.join('|')})$|https:\\/\\/wa\\.me\\/\\?text=)/i,bad=/^(tel:|sms:|mailto:|https?:\\/\\/(wa\\.me|api\\.whatsapp\\.com|(www\\.)?whatsapp\\.com)\\/)/i;function stop(e){var t=e.target,a=t&&t.closest?t.closest('a[href]'):null;if(!a)return;var h=(a.getAttribute('href')||'').replace(/[\\s-]+/g,'');if(ok.test(h)||!bad.test(h))return;e.preventDefault();e.stopImmediatePropagation()}document.addEventListener('click',stop,true);document.addEventListener('auxclick',stop,true)})();`;
