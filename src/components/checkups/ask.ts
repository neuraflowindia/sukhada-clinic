/* ask.ts — a question about a test or a vaccine goes to one doctor, by name: a link for each doctor shown, on WhatsApp with the message
   begun, or a call while WhatsApp is off; none while both are off. Callers: TestList, Vaccines. */
import { plain } from '../../lib/i18n.ts';
import type { SiteState } from '../../lib/site-state.ts';
import { callHref, reachable, whatsappLink } from '../../lib/switches.ts';

export interface Ask { label: string; icon: 'whatsapp' | 'phone'; link: ReturnType<typeof whatsappLink> }
export function doctorsToAsk(site: SiteState, message: string): Ask[] {
  const { whatsapp, call } = site.switches;
  if (!whatsapp && !call) return [];
  return reachable(site).map((d) => ({
    label: site.t('checkups:tests.askDoctor', { doctor: d.name.short[site.lang] }),
    icon: whatsapp ? 'whatsapp' : 'phone',
    link: whatsapp ? whatsappLink(site, plain(site.t(message)), d.role) : { href: callHref(site, d.role) },
  }));
}
