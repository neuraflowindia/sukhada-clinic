/* video-way.ts — the button under "When a video visit may be enough" (VideoVisits.astro): it books a video visit, with video already
   chosen (?visit=video in its address, data-book-visit for the panel), with whoever can be booked for one: either of the two, or
   the one doctor. Where no such doctor takes bookings online it is what bookControl says: call, or WhatsApp. */
import type { SiteState } from '../../lib/site-state.ts';
import { bookControl, type Control } from '../../lib/switches.ts';
import type { Role } from '../../lib/types.ts';

/** the shown doctors who see people by video */
export const videoRoles = (site: Pick<SiteState, 'switches'>): Role[] =>
  (['physician', 'gynaecologist'] as const).filter((r) => site.switches[`videoFor.${r}`]);

/** `doctor`: the only one it can be booked with; undefined where the visitor still chooses */
export function videoWay(site: SiteState): Control | null {
  const seen = videoRoles(site), booked = seen.filter((r) => site.switches[`bookingFor.${r}`]);
  const from = booked.length ? booked : seen;
  const way = bookControl(site, from.length === 1 ? from[0] : undefined);
  if (way?.kind !== 'book') return way;
  return { ...way, label: site.t('visit:video.book'), href: `${way.href}${way.href.includes('?') ? '&' : '?'}visit=video` };
}
