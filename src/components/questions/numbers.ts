/* numbers.ts — the numbers an answer names, as links: 112 and the ambulances as red calls (a plain link, never filled: the one
   filled call of a page is the danger line's), the doctors' own as blue links. Only what its switch allows; the words of the
   answer stay exactly as the bank has them. */
import type { SiteState } from '../../lib/site-state.ts';
import { callHref, mailHref, reachable, telHref } from '../../lib/switches.ts';

export interface NumberLink { text: string; href: string; urgent?: boolean; out?: boolean }
export type Piece = string | NumberLink;

export function numberLinks(site: SiteState): NumberLink[] {
  const { emergency: e } = site.practice, s = site.switches;
  return [
    ...[e.general, e.ambulance, e.pregnancyTransport].map((n) => ({ text: n, href: telHref(n), urgent: true })),
    ...reachable(site).flatMap((d) => [
      ...(s.call ? [{ text: d.phone.display, href: callHref(site, d.role) }] : []),
      { text: d.email, href: mailHref(site, d.role) },
    ]),
  ];
}

const escape = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text cut at its numbers. */
export function withNumbers(text: string, links: NumberLink[]): Piece[] {
  if (!links.length) return [text];
  const cut = new RegExp(`(?<![\\d\\w])(${links.map((l) => escape(l.text)).sort((a, b) => b.length - a.length).join('|')})(?![\\d\\w])`);
  return text.split(cut).filter(Boolean).map((t) => links.find((l) => l.text === t) ?? t);
}
