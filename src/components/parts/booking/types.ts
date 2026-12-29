/* types.ts — what the server hands the booking screens (data.ts builds it; the panel fetches it as
   /booking-data/<language>.json, /book and /my-booking carry it in the page). Every word is in the page's language; the
   screens themselves hold none. The free times, what can be booked and what it costs come from the booking system
   (lib/booking/engine.ts); the fee here stands only where that system says nothing. */

import type { Lang, Role } from '../../../lib/types.ts';
export type { Lang, Role };

/** one picture of a doctor's desk: `at` is its place, in em of the scene (desk-scene.ts) */
export interface ScenePicture { avif: string; src: string; w: number; h: number; sizes: string; at: string; cast?: true }
export interface Scene {
  /** the wall's own colours, until its picture is in */
  wall: string;
  room: ScenePicture;
  light: ScenePicture;
  things: ScenePicture[];
}
export interface BookingDoctor {
  role: Role;
  /** the whole name, as it stands on the nameplate */
  full: string;
  /** "Dr." and the first name */
  short: string;
  specialty: string;
  icon: 'stethoscope' | 'uterus';
  /** "34 years in practice" */
  years: string;
  /** the photograph on the desk, over the nameplate; null while there is none */
  face: { avif: string; webp: string; src: string; w: number; h: number } | null;
  /** the fee as the site says it, where the booking system has not sent its own (booking closed, or not answering) */
  fee: string | null;
  /** the doctor's own desk, in which the nameplate stands (as on "Our doctors") */
  scene: Scene;
  /** the practice offers video visits with this doctor */
  video: boolean;
  /** the website's own switch: online booking on for this doctor; `call` says how to book when it is off (or closed) */
  bookable: boolean;
  call: { label: string; href: string; kind: 'call' | 'whatsapp' } | null;
  /** the doctor's own number: `label` once this doctor is chosen ("Call 94150 …"), `named` beside the other one's */
  phone: { href: string; label: string; named: string } | null;
  /** the same number on WhatsApp */
  whatsapp: { href: string; label: string } | null;
}

export interface BookingChip {
  id: string;
  label: string;
  /** the leading doctor */
  role: Role;
  note: string | null;
  danger: 'none' | 'line' | 'first';
  dangerLine: string | null;
}

export interface BookingData {
  lang: Lang;
  /** the booking system's name for the page's language */
  language: 'en' | 'hi' | 'hi-Latn';
  paths: { home: string; book: string; confirmed: string; myBooking: string; privacy: string };
  installation: { id: string; environment: string };
  /** Cloudflare's public key for this website */
  turnstileKey: string;
  forOther: boolean;
  note: boolean;
  doctors: BookingDoctor[];
  chips: BookingChip[];
  /** the check-ups, by the name a Book link's address gives (?checkup=): what stands ready in the visit's note, and its doctor */
  checkups: Record<string, { doctor: Role; note: string }>;
  clinic: { name: string; city: string; address: string; directions: string };
  /** the engraved porcelain nameplate on which each doctor's name stands */
  nameplate: { avif: string; src: string; w: number; h: number };
  /** WhatsApp while no doctor is chosen: with two doctors it leads to where the visitor picks one. Every number is a doctor's own
      (`doctors`): the clinic has none besides */
  whatsapp: { href: string; label: string } | null;
  /** `ask`: "Emergency? Call 112", as in the page's own header */
  emergency: { number: string; href: string; label: string; ask: string };
  w: Record<string, string>;
}
