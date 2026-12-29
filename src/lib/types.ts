/* Shared types for the site's data, words and state. Pure types: safe to import anywhere (server, browser, scripts). */

export type Lang = 'en' | 'hinglish' | 'hi';
export const LANGS: readonly Lang[] = ['en', 'hinglish', 'hi'];

export type Role = 'physician' | 'gynaecologist';
export const ROLES: readonly Role[] = ['physician', 'gynaecologist'];

/** The two doors (D-043: one clinic, two separate services): Internal medicine (the physician) and Women's health (the gynaecologist). */
export type DoorId = 'general' | 'women';
export const DOOR_OF_ROLE: Record<Role, DoorId> = { physician: 'general', gynaecologist: 'women' };

/** Text written once per language. */
export type Localized = Record<Lang, string>;

export interface Session {
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  /** "HH:MM", India time */
  from: string;
  to: string;
}

export interface DateRange {
  /** "YYYY-MM-DD", India time, inclusive */
  from: string;
  to: string;
}

export interface Degree {
  /** short and stable: the words `doctor:<role>.record.frames.<id>` name it, `certificates` point to it */
  id: string;
  degree: string;
  /** left out while nobody has given them */
  /** the short name in full, where patients may not know it (DGO) */
  title?: Localized;
  college?: Localized;
  collegeShort?: Localized;
  year?: number;
}

export interface Training {
  /** as a degree's id */
  id: string;
  title: Localized;
  issuer: Localized;
  /** a short form of the issuer, for the paper on the wall where the full name does not fit */
  year: number;
}

/** An honour, with its date and who gave it (the medical council's guidelines of 6 October 2026, 8.1 (ix)). */
export interface Honour {
  id: string;
  title: Localized;
  issuer: Localized;
  year: number;
}

/** A real photograph of one of the doctor's documents: it fills that document's frame on the doctor's page. */
export interface Certificate {
  /** a degree's, course's or honour's id, or `registration` */
  id: string;
  /** the picture's key (src/assets/certificates/<key>.jpg, made by scripts/make-images.mjs) */
  photo: string;
}

/** one post: the years, what the doctor was there, and where */
export interface Post {
  from: number;
  to?: number;
  role: Localized;
  place: Localized;
}

export interface Doctor {
  role: Role;
  order: number;
  gender: 'male' | 'female';
  door: DoorId;
  /** the monogram on discs and medallions: Latin in English and Hinglish; on Hindi pages getSiteState swaps in initialsHi */
  initials: string;
  /** the Hindi pages' monogram in Devanagari (the first name's first letter) */
  initialsHi?: string;
  name: { full: Localized; short: Localized; first: Localized; slug: string };
  /** the doctor's own number, WhatsApp and email: the clinic has no others */
  phone: { display: string; international: string; tel: string };
  whatsapp: { display: string; international: string; number: string };
  email: string;
  degrees: Degree[];
  council: Localized;
  councilFull: Localized;
  registration: string;
  inPracticeSince: number;
  /** empty while nobody has given them */
  languages: Array<'en' | 'hi'>;
  training: Training[];
  /** where the doctor has worked, newest first; `to` is left out for the present post */
  experience?: Post[];
  honours: Honour[];
  memberships: Localized[];
  certificates: Certificate[];
  fee: number;
  /** only while video visits are offered */
  videoFee?: number;
  sessions: Session[];
  leave: DateRange[];
}

/** What the clinic is accredited by; the certificate's number and last day once they are known. */
export interface Accreditation {
  id: string;
  /** the line that says it ("NABH accredited"), the short name on its own, and the body that gives it */
  name: Localized;
  short: Localized;
  body: Localized;
  number?: string;
  until?: string;
}

export interface Facility {
  id: string;
  switch?: string;
  text: Localized;
}

export interface Review {
  id: string;
  /** the language the patient wrote in (the other two are translations) */
  writtenIn: Lang;
  /** the one doctor the review speaks of: it is hidden when that doctor is switched off; without it, it speaks of the clinic */
  about?: Role;
  /** the writer's first name and initial */
  name: Localized;
  quote: Localized;
}

export interface Practice {
  clinic: {
    name: Localized;
    short: Localized;
    since: number;
    address: {
      line1: Localized;
      city: Localized;
      area: Localized;
      postcode: string;
      state: Localized;
      stateCode: string;
      country: string;
    };
    landmark: Localized;
    pin: { lat: number; lng: number };
    /** the scan law's number; only a clinic that scans has one */
    pndtRegistration?: string;
    /** the clinic's own registration; its line is not shown while the number is missing */
    clinicRegistration?: string;
    google: { rating?: number; reviewCount?: number; url: string };
    paymentModes: Array<'upi' | 'cash' | 'card'>;
    arriveEarlyMinutes: number;
    visitMinutes: number;
    accreditation: Accreditation[];
    facilities: Facility[];
  };
  emergency: { general: string; ambulance: string; pregnancyTransport: string; poisonLine: string; talkLine: string };
  /** In `order` (physician first). */
  doctors: Doctor[];
  reviews: Review[];
}

export interface Door {
  id: DoorId;
  path: string;
  lead: Role | null;
  plates: string[];
  /** the full name: page titles, the footer */
  title: Localized;
  /** the short name: menus, the figure's heading rows */
  menu: Localized;
  /** the date on which its doctor approved every line of its page ("2027-01-15") */
  approved?: string;
}

export interface CarePage {
  id: string;
  door: DoorId;
  lead: Role;
  with?: Role;
  plates: string[];
  variant: 'standard' | 'twoDoctor' | 'quiet';
  listed: boolean;
  title: Localized;
  menu: Localized;
  /** `care.<id>` */
  switchKey: string;
  /** the problem's section of its door's page: `/internal-medicine#thyroid` (D-064; routes.ts adds the language prefix) */
  path: string;
}

export interface Care {
  doors: Door[];
  pages: CarePage[];
}

export interface SwitchDef {
  key: string;
  label: string;
  default: boolean;
  off: string;
  group: string;
}

export interface Holiday {
  /** "YYYY-MM-DD", India time */
  date: string;
  kind: 'closed' | 'morningOnly';
}

export interface LeaveEntry extends DateRange {
  doctor: Role;
}

export interface Settings {
  holidays: Holiday[];
  siteUrl: string;
  /** Every doctor's leave, flattened (from practice.yaml, or the dev override). */
  leave: LeaveEntry[];
}

export type Switches = Record<string, boolean>;
