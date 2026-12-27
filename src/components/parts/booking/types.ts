/* types.ts — what the server hands the booking screens (data.ts builds it; the panel fetches it as
   /booking-data/<language>.json, /book and /my-booking carry it in the page). Every word is in the page's language; the
   screens themselves hold none. The fee, the hours, the free times and what can be booked come from the booking system
   (lib/booking/engine.ts), never from here. */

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
  /** "Dr. Arjun Mehta" */
  full: string;
  /** "Dr. Arjun" */
  short: string;
  specialty: string;
  icon: 'stethoscope' | 'uterus';
  /** "17 years in practice" */
  years: string;
  /** the doctor's own desk, in which the nameplate stands (as on "Our doctors") */
  scene: Scene;
  /** the practice offers video visits with this doctor */
  video: boolean;
  /** the website's own switch: online booking on for this doctor; `call` says how to book when it is off (or closed) */
  bookable: boolean;
  call: { label: string; href: string; kind: 'call' | 'whatsapp' } | null;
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
  /** the youngest patient the physician sees, in years; null: adults only */
  physicianFrom: number | null;
  doctors: BookingDoctor[];
  chips: BookingChip[];
  /** the check-ups, by the name a Book link's address gives (?checkup=): what stands ready in the visit's note, and its doctor */
  checkups: Record<string, { doctor: Role; note: string }>;
  clinic: { name: string; city: string; address: string; directions: string };
  /** the engraved porcelain nameplate on which each doctor's name stands */
  nameplate: { avif: string; src: string; w: number; h: number };
  phone: { href: string; label: string } | null;
  whatsapp: { href: string; label: string } | null;
  /** `ask`: "Emergency? Call 112", as in the page's own header */
  emergency: { number: string; href: string; label: string; ask: string };
  w: Record<string, string>;
}
