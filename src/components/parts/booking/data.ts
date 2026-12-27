/* data.ts — builds what the booking screens need from the site's own words, names and switches (server only). */
import { bookControl, directionsHref, doctorName, shownRoles, telHref, whatsappHref } from '../../../lib/switches.ts';
import { finderDoors } from '../../../lib/content.ts';
import { keepHyphens, stripKey } from '../../../lib/i18n.ts';
import { flatten } from '../../../lib/words-check.ts';
import { india } from '../../../lib/clock.ts';
import { bookingNotes } from '../../../lib/checkups.ts';
import { fallbackSrc, pictureSet, srcset } from '../../art/plates.ts';
import { sceneOf } from './desk-scene.ts';
import type { SiteState } from '../../../lib/site-state.ts';
import type { BookingData } from './types.ts';

/** This website's place in the booking system (appointment-system/): both are public, as is Cloudflare's site key. */
const INSTALLATION = { id: '0b46a9e8-1d03-4644-b0a4-ae24b28ff5bc', environment: 'production' };
const TURNSTILE_KEY = '0x4AAAAAAG0vpiD9zyaeDBky';

/** Words only the pages draw, on the server. */
const PAGE_ONLY = /^(page\.|my\.meta|my\.title$|doctor\.years$)/;

/** Every booking word with the page-wide values in ({contactUs}, {area} …); what changes while booking ({date} …) stays open. */
function words(site: SiteState): Record<string, string> {
  const values = site.words.values;
  const fill = (text: string): string =>
    keepHyphens(stripKey(text)).replace(/\{([\w.-]+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
  const out: Record<string, string> = {};
  for (const key of Object.keys(flatten(site.bundles.booking?.en ?? {}))) if (!PAGE_ONLY.test(key)) out[key] = fill(site.words.raw(`booking:${key}`));
  out.close = site.t('actions.close');
  out.back = site.t('actions.back');
  out.bookWith = fill(site.words.raw('actions.bookWith'));
  out.myBooking = site.t('footer.myBooking');
  out.privacy = site.t('footer.privacy');
  out.dangerHead = site.t('emergency.dangerHead');
  out.followUp = site.switches.fees ? site.t('fees.followUpSentence') : '';
  return out;
}

export function bookingData(site: SiteState): BookingData {
  const s = site.switches;
  const c = site.practice.clinic;
  const path = (key: string): string => site.routes.path(key, site.lang);
  const seen = new Set<string>();
  const nameplate = pictureSet('clinic', 'nameplate');
  return {
    lang: site.lang,
    language: site.lang === 'hinglish' ? 'hi-Latn' : site.lang,
    paths: { home: path('home'), book: path('book'), confirmed: path('bookConfirmed'), myBooking: path('myBooking'), privacy: path('privacy') },
    installation: INSTALLATION,
    turnstileKey: TURNSTILE_KEY,
    forOther: !!s['booking.forOther'],
    note: !!s['booking.note'],
    physicianFrom: s.children ? site.settings.minChildAge : null,
    doctors: shownRoles(site).map((role) => {
      const alt = s.call
        ? { kind: 'call' as const, label: site.t('actions.callToBookWith', { doctor: doctorName(site, role) }), href: telHref(site) }
        : s.whatsapp
          ? { kind: 'whatsapp' as const, label: site.t('actions.whatsappToBookWith', { doctor: doctorName(site, role) }), href: whatsappHref(site, role) }
          : null;
      return {
        role,
        full: doctorName(site, role, 'full'),
        short: doctorName(site, role),
        specialty: site.t(`doctor.specialty.${role}`),
        icon: role === 'physician' ? ('stethoscope' as const) : ('uterus' as const),
        years: site.t('booking:doctor.years', { years: String(india(site.now).wall.getUTCFullYear() - site.practice.doctors.find((d) => d.role === role)!.inPracticeSince) }),
        scene: sceneOf(role),
        video: !!s[`videoFor.${role}`],
        bookable: bookControl(site, role)?.kind === 'book',
        call: alt,
      };
    }),
    chips: finderDoors(site)
      .flatMap((door) => door.chips)
      .filter((chip) => (seen.has(chip.id) ? false : (seen.add(chip.id), true)))
      .map((chip) => ({
        id: chip.id,
        label: chip.label,
        role: chip.doctors[0]!,
        note: chip.doctorNote,
        danger: chip.danger,
        dangerLine: chip.dangerLine,
      })),
    checkups: bookingNotes(site),
    clinic: {
      name: c.name[site.lang],
      city: c.address.city[site.lang],
      address: `${c.address.line1[site.lang]}, ${c.address.city[site.lang]}\u00A0${c.address.postcode}`,
      directions: directionsHref(site),
    },
    nameplate: { avif: srcset(nameplate, 'avif'), src: fallbackSrc(nameplate), w: nameplate.w, h: nameplate.h },
    phone: s.call ? { href: telHref(site), label: site.t('actions.callNumber', { phone: c.phone.display }) } : null,
    whatsapp: s.whatsapp ? { href: whatsappHref(site), label: site.t('actions.whatsapp') } : null,
    emergency: { number: site.practice.emergency.general, href: `tel:${site.practice.emergency.general}`, label: site.t('actions.callEmergency'), ask: site.t('emergency.short') },
    w: words(site),
  };
}

/** The JSON as it stands inside a <script type="application/json">. */
export const inlineJson = (data: BookingData): string => JSON.stringify(data).replace(/</g, '\\u003c');
