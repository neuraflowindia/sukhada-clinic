/* contact-ways.ts — how "Get in touch" on Visit us (Contact.astro) is put together: which way is the large card that holds the begun
   messages, which stand beside it as tiles, and where each message leads. The switches decide:
     `enquiry` on   the card is WhatsApp's; with WhatsApp off the email's; with neither there is no card
     `whatsapp`, `call`, `email` off → that way goes · `enquiry` off → no begun messages: every way is a tile. */
import type { SiteState } from '../../lib/site-state.ts';
import { mailHref, telHref, whatsappHref, whatsappWith } from '../../lib/switches.ts';

/** `ask`: the way's name on the card of begun messages (null: it cannot be the card); `out`: it opens another app's page */
export interface Way { id: 'whatsapp' | 'call' | 'email'; icon: 'whatsapp' | 'phone' | 'mail'; href: string; label: string; ask: string | null; value: string; note: string | null; out: boolean }

export function contactWays(site: SiteState): { card?: Way; tiles: Way[]; lines: { says: string; href: string }[] } {
  const s = site.switches, { clinic } = site.practice, t = (k: string) => site.t(`visit:contact.${k}`);
  const all: Way[] = [
    { id: 'whatsapp', icon: 'whatsapp', href: whatsappHref(site), label: site.t('actions.whatsapp'), ask: t('start'), value: clinic.whatsapp.display, note: t('onlyHere'), out: true },
    { id: 'call', icon: 'phone', href: telHref(site), label: site.t('actions.call'), ask: null, value: clinic.phone.display, note: null, out: false },
    { id: 'email', icon: 'mail', href: mailHref(site), label: t('email'), ask: t('startEmail'), value: clinic.email, note: null, out: false },
  ];
  const ways = all.filter((w) => s[w.id]);
  const card = s.enquiry ? ways.find((w) => w.ask) : undefined;
  const begin = (body: string) => (card?.id === 'whatsapp' ? whatsappWith(site, body) : mailHref(site, { subject: site.t('visit:contact.emailSubject', { clinic: clinic.name[site.lang] }), body }));
  return {
    card,
    tiles: ways.filter((w) => w !== card),
    lines: card ? (['doctor', 'report', 'after'] as const).map((k) => ({ says: t(k), href: begin(t(`${k}Text`)) })) : [],
  };
}
