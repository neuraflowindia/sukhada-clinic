/* switches.ts — what the control-room switches change, in one place: the combination table of website plan §5.
   Components never test raw switch pairs themselves; they ask these functions, so every sentence that names a
   feature or a channel adjusts by itself. Nothing is hidden with CSS: a switched-off part is simply not rendered.

   `site.switches` holds every key of switches.yaml (defaults merged with the dev override) plus derived keys:
     bothDoctors          both doctors shown
     videoFor.<role>      video visits on for that shown doctor (`video` × `video.<role>` × `show.<role>`)
     videoAny             video visits with at least one shown doctor
     bookingFor.<role>    online booking on for that shown doctor (`booking` × `booking.<role>` × `show.<role>`)
     checkUpsPage         the check-ups page exists (`packages` or `vaccines` or `homeCollection`) */

import { formatRupees, plain } from './i18n.ts';
import { ROLES, type Doctor, type Practice, type Role, type Switches } from './types.ts';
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

const hasRating = ({ clinic: { google } }: Practice): boolean => google.rating !== undefined && google.reviewCount !== undefined;

/** A part whose fact is missing stays off, whatever its switch says: a page never stops half drawn, and never shows an empty number.
    Scans need the scan-law registration; the reviews need a review, or the rating on Google. */
export function withFacts(raw: Switches, practice: Practice): Switches {
  const c = practice.clinic, s: Switches = { ...raw };
  if (!c.pndtRegistration) s.ultrasound = false;
  if (!practice.reviews.length) s['reviews.quotes'] = false;
  if (!s['reviews.quotes'] && !hasRating(practice)) s.reviews = false;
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

/** The control room's guards, shown as warnings in the dev review panel. */
export function guardWarnings(s: Switches): string[] {
  const out: string[] = [];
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

/** A link that dials this number as it stands (112, an ambulance, a doctor's own). */
export function telHref(number: string): string {
  return `tel:${number.replace(/[^+\d]/g, '')}`;
}

/* The clinic has no number of its own: each doctor has one, which is also their WhatsApp. So a link
   that belongs to one doctor (`role`) reaches that doctor; so does every link while only one doctor is shown. Everywhere else a
   link leads to both doctors' numbers on Visit us, and with scripts it opens them on the spot (parts/ReachSheet.astro, which
   finds these links by their address: CALL_AT and WHATSAPP_AT). */

export const CALL_AT = '#call';
export const WHATSAPP_AT = '#whatsapp';

const doctorOf = (site: SiteState, role: Role) => site.practice.doctors.find((d) => d.role === role)!;

/** The doctor a link reaches: the one asked for, or the only one shown; undefined: the visitor picks. */
function reached(site: SiteState, role?: Role | null): Role | undefined {
  const shown = shownRoles(site);
  return role && shown.includes(role) ? role : shown.length === 1 ? shown[0] : undefined;
}

/** The doctors whose numbers a general place shows, in their order. */
export function reachable(site: SiteState): Doctor[] {
  const shown = shownRoles(site);
  return site.practice.doctors.filter((d) => shown.includes(d.role));
}

/** True while a general link lets the visitor pick the doctor. */
export const picksDoctor = (site: SiteState, role?: Role | null): boolean => !reached(site, role);

export function callHref(site: SiteState, role?: Role | null): string {
  const r = reached(site, role);
  return r ? telHref(doctorOf(site, r).phone.tel) : `${site.routes.path('visit', site.lang)}${CALL_AT}`;
}

/** WhatsApp with a question already begun. */
export function whatsappHref(site: SiteState, role?: Role | null): string {
  return whatsappWith(site, site.t('whatsappMessage.question'), role);
}

/** WhatsApp with the wish for a visit with this doctor already written. */
export function whatsappBookHref(site: SiteState, role: Role): string {
  return whatsappWith(site, site.t('whatsappMessage.bookWith', { doctor: doctorName(site, role) }), role);
}

/** WhatsApp with a message of the page's own already written. */
export function whatsappWith(site: SiteState, text: string, role?: Role | null): string {
  const r = reached(site, role);
  if (!r) return `${site.routes.path('visit', site.lang)}${WHATSAPP_AT}`;
  return `https://wa.me/${doctorOf(site, r).whatsapp.number}?text=${encodeURIComponent(plain(text))}`;
}

/** What an <a> to `href` needs besides it: WhatsApp opens beside the page, everything else in it. */
export const outside = (href: string): { target?: '_blank'; rel?: 'noopener' } => (href.startsWith('https://') ? { target: '_blank', rel: 'noopener' } : {});

/** Everything on an <a> that opens WhatsApp with the page's own words: spread it on the link. `data-say` hands the words on to
    the dialog that asks which doctor (parts.ts). */
export function whatsappLink(site: SiteState, text: string = site.t('whatsappMessage.question'), role?: Role | null): { href: string; target?: '_blank'; rel?: 'noopener'; 'data-say'?: string } {
  const href = whatsappWith(site, text, role);
  return { href, ...outside(href), ...(picksDoctor(site, role) && { 'data-say': plain(text) }) };
}

/** What stands under "Call" or "WhatsApp" on a large tile: the number it reaches, or whom ("Dr. … or Dr. …"). */
export function reaches(site: SiteState, kind: 'phone' | 'whatsapp', role?: Role | null): string {
  const r = reached(site, role);
  return r ? doctorOf(site, r)[kind].display : site.t('reach.who');
}

/** {phones}: every doctor's number in a sentence, "94150 49410 (Dr. …) or 98386 55095 (Dr. …)"; with one doctor, the number. */
export function phonesPhrase(site: SiteState): string {
  const all = reachable(site);
  return all.length === 1 ? all[0]!.phone.display : all.map((d) => site.t('reach.number', { phone: d.phone.display, doctor: d.name.short[site.lang] })).join(` ${site.t('reach.or')} `);
}

/** WhatsApp without a number: the visitor picks who gets it (sharing the way to the clinic, an article …). */
export function shareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(plain(text))}`;
}

/** An email to one doctor, with a subject or a text already written. */
export function mailHref(site: SiteState, role: Role, { subject, body }: { subject?: string; body?: string } = {}): string {
  const q = [subject && `subject=${encodeURIComponent(plain(subject))}`, body && `body=${encodeURIComponent(plain(body))}`].filter(Boolean).join('&');
  return `mailto:${doctorOf(site, role).email}${q ? `?${q}` : ''}`;
}

/** The clinic's own entry on Google Maps (its pin is practice.yaml `clinic.pin`). */
const MAPS_PLACE_ID = 'ChIJj_6O2v9XmTkRd0SEwaOMDPY';
/** The way to the clinic in Google Maps, in Google's documented form: the name and address (what the map app shows, and finds by if
    the entry is ever gone) with the entry itself, so that it opens on the clinic and not on a spot beside it. */
export function directionsHref(site: SiteState): string {
  const { name, address: a } = site.practice.clinic;
  const destination = `${name.en}, ${a.line1.en}, ${a.city.en} ${a.postcode}`.replace(/\u00a0/g, ' ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&destination_place_id=${MAPS_PLACE_ID}`;
}

/* ---------- booking controls ---------- */

export interface Control {
  kind: 'book' | 'call' | 'whatsapp' | 'directions';
  label: string;
  href: string;
  /** the doctor this control belongs to; on Book controls the booking panel opens for them */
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
  if (s.call) return { kind: 'call', label: doctor ? site.t('actions.callToBookWith', { doctor }) : site.t('actions.callToBook'), href: callHref(site, role), doctor: role };
  if (s.whatsapp) return { kind: 'whatsapp', label: doctor ? site.t('actions.whatsappToBookWith', { doctor }) : site.t('actions.whatsappToBook'), href: role ? whatsappBookHref(site, role) : whatsappHref(site), doctor: role };
  return null;
}

/**
 * The phone action bar: Call · WhatsApp · Book (25 / 30 / 45 %);
 * `whatsapp` off → Call · Book; `call` off → WhatsApp · Book; both off → Book; `booking` off → Call · WhatsApp · Directions.
 * On a page of one doctor (`role`) every part of it is that doctor's.
 */
export function actionBar(site: SiteState, role?: Role | null): Control[] {
  const s = site.switches;
  const out: Control[] = [];
  if (s.call) out.push({ kind: 'call', label: site.t('actions.call'), href: callHref(site, role) });
  if (s.whatsapp) out.push({ kind: 'whatsapp', label: site.t('actions.whatsapp'), href: whatsappHref(site, role) });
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

/** The shown doctors' fees of one kind (a doctor without a video fee has none). */
function feesOf(site: SiteState, kind: 'fee' | 'videoFee'): Array<{ fee: number; doctor: string }> {
  return reachable(site)
    .filter((d) => d[kind] !== undefined && (kind === 'fee' || site.switches[`videoFor.${d.role}`]))
    .map((d) => ({ fee: d[kind]!, doctor: d.name.short[site.lang] }));
}

/** One fee for both doctors, or null when they differ or only one doctor is shown. */
export function sharedFee(site: SiteState, kind: 'fee' | 'videoFee' = 'fee'): number | null {
  const fees = feesOf(site, kind);
  return fees.length > 1 && fees.every((f) => f.fee === fees[0]!.fee) ? fees[0]!.fee : null;
}

function feeItems(site: SiteState, kind: 'fee' | 'videoFee'): string[] {
  const same = sharedFee(site, kind);
  if (same !== null) return [site.t('fees.withEither', { fee: formatRupees(same) })];
  return feesOf(site, kind).map((f) => site.t('fees.withDoctor', { fee: formatRupees(f.fee), doctor: f.doctor }));
}

/** {feeList}: "₹1,000 with either doctor", or, when the fees differ, "₹700 with one and ₹900 with the other"; {videoFeeList}: the same for video visits. */
export function feeListVars(site: SiteState): { feeList: string; videoFeeList: string } {
  return { feeList: site.words.list(feeItems(site, 'fee')), videoFeeList: site.words.list(feeItems(site, 'videoFee')) };
}

/**
 * The fee line on Visit us and Home's visit section (`fees` × `booking`, and `payment`):
 *   both on      "₹1,000 with either doctor. Pay at the clinic, by UPI or in cash."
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
  return `${list}${site.lang === 'hi' ? '।' : '.'} ${pay}`;
}

/** A doctor card's fee line ("₹1,000 a visit"), or null when `fees` is off. */
export function doctorFeeLine(site: SiteState, role: Role): string | null {
  if (!site.switches.fees) return null;
  return site.t('fees.perVisit', { fee: formatRupees(doctorOf(site, role).fee) });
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

/** The clinic's stars on Google, with the link to them; null while they are not known, or while the reviews are off. */
export function googleRating(site: SiteState): { rating: string; url: string } | null {
  const g = site.practice.clinic.google;
  return site.switches.reviews && hasRating(site.practice) ? { rating: g.rating!.toFixed(1), url: g.url } : null;
}

/** Reviews: 'off' (`reviews` off), 'rating' (`reviews.quotes` off: the rating and the Google link only), 'full'. */
export function reviewsMode(site: SiteState): 'off' | 'rating' | 'full' {
  if (!site.switches.reviews) return 'off';
  return site.switches['reviews.quotes'] ? 'full' : 'rating';
}

/* ---------- Home's switch-dependent keys ---------- */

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

/* ---------- the hosted build ----------
   The lead adds here the hosted build's rules (no indexing, contact links that do not dial or open WhatsApp), so
   every part asks one place. The phone action bar (parts/ActionBar.astro) and the footer (parts/SiteFooter.astro)
   take every link from callHref / whatsappHref / actionBar above, so a rule set here reaches them with no change. */
