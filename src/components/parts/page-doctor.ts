/* page-doctor.ts — whose page this is: the doctor's own page, their page of problems, or an article they wrote. The top line
   and the phone's bar then say when that doctor is here, not when the clinic opens (SiteFrame.astro, `doctor`). Any other
   page: null. A doctor who is switched off has no page. */
import type { SiteState } from '../../lib/site-state.ts';
import { ROLES, type Role } from '../../lib/types.ts';

export function pageDoctor(site: SiteState): Role | null {
  if (site.route.kind !== 'page') return null;
  const [kind, id] = site.route.page.split(':');
  const role = kind === 'doctor' ? id
    : kind === 'door' ? site.care.doors.find((d) => d.id === id)?.lead
    : kind === 'article' ? site.articles.find((a) => a.slug === id)?.author
    : undefined;
  return ROLES.find((r) => r === role && site.switches[`show.${r}`] !== false) ?? null;
}
