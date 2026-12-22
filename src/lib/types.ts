/* Shared types for the site's data, words and state. Pure types: safe to import anywhere (server, browser, scripts). */

export type Lang = 'en' | 'hinglish' | 'hi';
export const LANGS: readonly Lang[] = ['en', 'hinglish', 'hi'];

export type Role = 'physician' | 'gynaecologist';
export const ROLES: readonly Role[] = ['physician', 'gynaecologist'];

/** The two doors (D-043: one clinic, two separate services): Internal medicine (Dr. Arjun) and Women's health (Dr. Meera). */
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
  college: Localized;
  collegeShort: Localized;
  year: number;
}

export interface Training {
  /** as a degree's id */
  id: string;
  title: Localized;
  issuer: Localized;
  /** a short form of the issuer, for the paper on the wall where the full name does not fit */
  issuerShort?: Localized;
  year: number;
}

/** A real photograph of one of the doctor's documents: it fills that document's frame on the doctor's page. */
export interface Certificate {
  /** a degree's or course's id, or `registration` */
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
  degrees: Degree[];
  council: Localized;
  councilFull: Localized;
  registration: string;
  inPracticeSince: number;
  languages: Array<'en' | 'hi'>;
  training: Training[];
  /** where the doctor has worked, newest first; `to` is left out for the present post */
  experience?: Post[];
  memberships: Localized[];
  certificates: Certificate[];
  fee: number;
  videoFee: number;
  sessions: Session[];
  leave: DateRange[];
}

export interface Facility {
  id: string;
  switch?: string;
  text: Localized;
}

export interface Review {
  id: string;
  /** chunk 05: the review, its writer's first name and initial, and their Lucknow area, in each language */
  quote: Localized;
  name: Localized;
  place: Localized;
  /** the language the patient wrote in (the other two are translations) */
  writtenIn: Lang;
  stars: number;
  /** care-page id */
  care: string;
  /** the one doctor the review is about (D-043): the review is hidden when that doctor is switched off */
  mentions: Array<'physician' | 'gynaecologist'>;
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
    phone: { display: string; international: string; tel: string };
    whatsapp: { display: string; international: string; number: string };
    email: string;
    pndtRegistration: string;
    /** the clinic's own registration with the district's Chief Medical Officer */
    clinicRegistration: string;
    google: { rating: number; reviewCount: number; url: string };
    paymentModes: string[];
    receiptsForInsurance: boolean;
    parkingSpaces: number;
    arriveEarlyMinutes: number;
    visitMinutes: string;
    followUpFreeDays: number;
    accreditation: unknown[];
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
  minChildAge: number;
  holidays: Holiday[];
  afterHours: { display: string; tel: string };
  siteUrl: string;
  /** Every doctor's leave, flattened (from practice.yaml, or the dev override). */
  leave: LeaveEntry[];
}

export type Switches = Record<string, boolean>;
