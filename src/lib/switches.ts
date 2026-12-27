/* switches.ts — what the control-room switches change, in one place: the combination table of website plan §5.
   Components never test raw switch pairs themselves; they ask these functions, so every sentence that names a
   feature or a channel adjusts by itself. Nothing is hidden with CSS: a switched-off part is simply not rendered.

   `site.switches` holds every key of switches.yaml (defaults merged with the dev override) plus derived keys:
     bothDoctors          both doctors shown
     videoFor.<role>      video visits on for that shown doctor (`video` × `video.<role>` × `show.<role>`)
     videoAny             video visits with at least one shown doctor
     bookingFor.<role>    online booking on for that shown doctor (`booking` × `booking.<role>` × `show.<role>`)
     checkUpsPage         the check-ups page exists (`packages` or `vaccines` or `homeCollection`) */

import { formatRupees } from './i18n.ts';
import { ROLES, type Role, type Switches } from './types.ts';
import type { SiteState } from './site-state.ts';

export function deriveSwitches(raw: Switches): Switches {
  const s: Switches = { ...raw };
  const on = (k: string) => s[k] !== false;
  for (const r of ROLES) {
    s[`videoFor.${r}`] = on('video') && on(`video.${r}`) && on(`show.${r}`);
    s[`bookingFor.${r}`] = on('booking') && on(`booking.${r}`) && on(`show.${r}`);
  }
  s.bothDoctors = on('show.physician') && on('show.gynaecologist');
  s.videoAny = ROLES.some((r) => s[`videoFor.${r}`]);
  s.checkUpsPage = on('packages') || on('vaccines') || on('homeCollection');
  return s;
}

/** Conditions written in word files: `fees`, `!fees`, `fees & booking`. Unknown keys are an error. */
export function evalCondition(cond: string | undefined, s: Switches): boolean {
  if (!cond || !cond.trim()) return true;
  return cond.split('&').every((atom) => {
    const a = atom.trim();
    const neg = a.startsWith('!');
    const key = neg ? a.slice(1).trim() : a;
    if (!(key in s)) throw new Error(`Condition "${cond}": "${key}" is not a switch or derived key.`);
    return neg ? !s[key] : !!s[key];
  });
}

/** The control room's guards (website plan §5), shown as warnings in the dev review panel. */
export function guardWarnings(s: Switches): string[] {
  const out: string[] = [];
  /* the ready-made questions (`enquiry`) open WhatsApp or an email, so they are no way to reach the clinic of their own */
  if (!s.call && !s.whatsapp && !s.email && !s.booking) out.push('No way to reach the clinic is left on (phone, WhatsApp, email and booking). The control room refuses this.');
  if (s.booking && !s.payment && !s['payment.atClinic']) out.push('Booking is on but both ways to pay are off. The control room refuses this.');
  if (!s.call && !s.whatsapp && !s.booking) out.push('Calls, WhatsApp and booking are all off. The control room refuses this.');
  return out;
}

/* ---------- people ---------- */

export function shownRoles(site: Pick<SiteState, 'switches'>): Role[] {
  return ROLES.filter((r) => site.switches[`show.${r}`] !== false);
}

export function doctorName(site: SiteState, role: Role, form: 'short' | 'full' | 'first' = 'short'): string {
  const d = site.practice.doctors.find((x) => x.role === role);
  if (!d) throw new Error(`No doctor with role "${role}"`);
  return d.name[form][site.lang];
}

/* ---------- links ---------- */

export function telHref(site: SiteState, number = site.practice.clinic.phone.tel): string {
  return `tel:${number}`;
}

export function whatsappHref(site: SiteState, role?: Role): string {
  return whatsappWith(site, role ? site.t('whatsappMessage.bookWith', { doctor: doctorName(site, role) }) : site.t('whatsappMessage.question'));
}

/** The clinic's WhatsApp with a message of the page's own already written. */
export function whatsappWith(site: SiteState, text: string): string {
  return `https://wa.me/${site.practice.clinic.whatsapp.number}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp without a number: the visitor picks who gets it (sharing the way to the clinic, an article …). */
export function shareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** An email to the clinic, with a subject or a text already written. */
export function mailHref(site: SiteState, { subject, body }: { subject?: string; body?: string } = {}): string {
  const q = [subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(body)}`].filter(Boolean).join('&');
  return `mailto:${site.practice.clinic.email}${q ? `?${q}` : ''}`;
}

export function directionsHref(site: SiteState): string {
  const { lat, lng } = site.practice.clinic.pin;
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/* ---------- booking controls ---------- */

export interface Control {
  kind: 'book' | 'call' | 'whatsapp' | 'directions';
  label: string;
  href: string;
  /** set on Book controls: the booking panel loader opens the panel for this doctor */
  doctor?: Role;
}

/**
 * Every "Book" control: "Book a visit" / "Book with Dr. …"; when booking is off, "Call to book (with Dr. …)",
 * or "WhatsApp to book …" when calls are off; null when nothing is left (the control is not drawn).
 * Book controls are real links to /book that work without scripts.
 */
export function bookControl(site: SiteState, role?: Role): Control | null {
  const s = site.switches;
  if (role && !s[`show.${role}`]) return null;
  const bookingOn = role ? !!s[`bookingFor.${role}`] : !!s.booking;
  const doctor = role ? doctorName(site, role) : undefined;
  if (bookingOn) {
    const query = role ? `?doctor=${role}` : '';
    return {
      kind: 'book',
      label: doctor ? site.t('actions.bookWith', { doctor }) : site.t('actions.book'),
      href: `${site.routes.path('book', site.lang)}${query}`,
      doctor: role,
    };
  }
  if (s.call) return { kind: 'call', label: doctor ? site.t('actions.callToBookWith', { doctor }) : site.t('actions.callToBook'), href: telHref(site) };
  if (s.whatsapp) return { kind: 'whatsapp', label: doctor ? site.t('actions.whatsappToBookWith', { doctor }) : site.t('actions.whatsappToBook'), href: whatsappHref(site, role) };
  return null;
}

/**
 * The phone action bar (website plan §3.1 and §5): Call · WhatsApp · Book (25 / 30 / 45 %);
 * `whatsapp` off → Call · Book; `call` off → WhatsApp · Book; both off → Book; `booking` off → Call · WhatsApp · Directions.
 */
export function actionBar(site: SiteState): Control[] {
  const s = site.switches;
  const out: Control[] = [];
  if (s.call) out.push({ kind: 'call', label: site.t('actions.call'), href: telHref(site) });
  if (s.whatsapp) out.push({ kind: 'whatsapp', label: site.t('actions.whatsapp'), href: whatsappHref(site) });
  if (s.booking) out.push({ kind: 'book', label: site.t('actions.bookShort'), href: site.routes.path('book', site.lang) });
  else out.push({ kind: 'directions', label: site.t('actions.directions'), href: directionsHref(site) });
  return out;
}

/* ---------- sentences that follow the switches ---------- */

/** "on WhatsApp or by phone" / "on WhatsApp" / "by phone" / "at the clinic" (`whatsapp` × `call`). */
export function channelsPhrase(site: SiteState): string {
  const s = site.switches;
  if (s.whatsapp && s.call) return site.t('channels.both');
  if (s.whatsapp) return site.t('channels.whatsapp');
  if (s.call) return site.t('channels.call');
  return site.t('channels.none');
}

/** "Call or WhatsApp us" / "Call us" / "WhatsApp us" / "Write to us" (`whatsapp` × `call`), for sentences that start with the action. */
export function contactUsPhrase(site: SiteState): string {
  const s = site.switches;
  if (s.whatsapp && s.call) return site.t('contactUs.both');
  if (s.whatsapp) return site.t('contactUs.whatsapp');
  if (s.call) return site.t('contactUs.call');
  return site.t('contactUs.none');
}

/** How a laboratory report reaches the patient, while the clinic sends reports (`reports.sent`): "on WhatsApp", else the channels
    that are on ("by SMS or by email"); "" when none: it is collected at the desk. */
export function messageChannelsPhrase(site: SiteState): string {
  const s = site.switches;
  if (!s['reports.sent']) return '';
  if (s['msg.whatsapp']) return site.t('messageChannels.whatsapp');
  const rest = [s['msg.sms'] ? site.t('messageChannels.sms') : null, s['msg.email'] ? site.t('messageChannels.email') : null].filter(
    (x): x is string => !!x,
  );
  return rest.join(` ${site.t('messageChannels.or')} `);
}

/** "₹700 with Dr. Arjun", one per shown doctor. */
function feeItems(site: SiteState, kind: 'fee' | 'videoFee'): string[] {
  return site.practice.doctors
    .filter((d) => site.switches[`show.${d.role}`] && (kind === 'fee' || site.switches[`videoFor.${d.role}`]))
    .map((d) => site.t('fees.withDoctor', { fee: formatRupees(d[kind]), doctor: d.name.short[site.lang] }));
}

/** {feeList}: "₹700 with Dr. Arjun and ₹900 with Dr. Meera"; {videoFeeList}: the same for video visits. */
export function feeListVars(site: SiteState): { feeList: string; videoFeeList: string } {
  return { feeList: site.words.list(feeItems(site, 'fee')), videoFeeList: site.words.list(feeItems(site, 'videoFee')) };
}

/**
 * The fee line on Visit us and Home's visit section (`fees` × `booking`, and `payment`):
 *   both on      "₹700 with Dr. Arjun, ₹900 with Dr. Meera. No fee for a follow-up within 7 days. Pay by UPI, card or cash."
 *   fees off     "Your fee is shown when you book, and you can ask us on WhatsApp or by phone."
 *   booking off  the fee line (the Book control beside it already reads "Call to book")
 *   both off     "Please ask us about fees on WhatsApp or by phone."
 */
export function feeLine(site: SiteState): string {
  const s = site.switches;
  const channels = channelsPhrase(site);
  if (!s.fees) return s.booking ? site.t('fees.shownWhenBooking', { channels }) : site.t('fees.askUs', { channels });
  const list = feeItems(site, 'fee').join(', ');
  const pay = s.payment || !s.booking ? site.t('fees.pay') : site.t('fees.payAtClinic');
  return `${list}${site.lang === 'hi' ? '।' : '.'} ${site.t('fees.followUpSentence')} ${pay}`;
}

/** A doctor card's fee line ("₹700 a visit · no fee for a follow-up within 7 days"), or null when `fees` is off. */
export function doctorFeeLine(site: SiteState, role: Role): string | null {
  if (!site.switches.fees) return null;
  const d = site.practice.doctors.find((x) => x.role === role)!;
  return `${site.t('fees.perVisit', { fee: formatRupees(d.fee) })}\u00A0· ${site.t('fees.followUp')}`;
}

/** The "Video visits" tag on a doctor card: only while video visits are on for that shown doctor. */
export function videoTagShown(site: SiteState, role: Role): boolean {
  return !!site.switches[`videoFor.${role}`];
}

/** The check-ups page's title and menu label (`packages` × `vaccines` × `homeCollection`); null when the page goes. */
export function checkUpsTitle(site: SiteState): string | null {
  const s = site.switches;
  if (!s.checkUpsPage) return null;
  if (s.packages && s.vaccines) return site.t('checkUps.all');
  if (!s.packages && s.vaccines) return site.t('checkUps.noPackages');
  if (s.packages && !s.vaccines) return site.t('checkUps.noVaccines');
  return site.t('checkUps.testsOnly');
}

/** Reviews: 'off' (`reviews` off), 'rating' (`reviews.quotes` off: the rating and the Google link only), 'full'. */
export function reviewsMode(site: SiteState): 'off' | 'rating' | 'full' {
  if (!site.switches.reviews) return 'off';
  return site.switches['reviews.quotes'] ? 'full' : 'rating';
}

/* ---------- Home's switch-dependent keys (website plan §4.1) ---------- */

export function homeKeys(site: SiteState) {
  const roles = shownRoles(site);
  const one = roles.length === 1 ? roles[0] : null;
  return {
    heroHeadline: one === 'physician' ? 'home:hero.headlinePhysician' : one === 'gynaecologist' ? 'home:hero.headlineGynaecologist' : 'home:hero.headline',
    doctorsTitle: one ? 'home:doctors.titleOne' : 'home:doctors.title',
    /** parts that are not drawn at all */
    showLibraryLine: !!site.switches.library,
    reviews: reviewsMode(site),
  } as const;
}

/* ---------- the hosted build (chunk 04: reserved for the lead) ----------
   The lead adds here the hosted build's rules (no indexing, contact links that do not dial or open WhatsApp), so
   every part asks one place. The phone action bar (parts/ActionBar.astro) and the footer (parts/SiteFooter.astro)
   take every link from telHref / whatsappHref / actionBar above, so a rule set here reaches them with no change. */
