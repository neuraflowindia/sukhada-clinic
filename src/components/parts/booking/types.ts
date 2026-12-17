/* types.ts — what the server hands the booking panel (BookingMount.astro writes it as JSON; island.tsx reads it).
   Every word comes from the word files through `site` (in the page's language); the panel itself holds no words. */

export type Role = 'physician' | 'gynaecologist';

export interface BookingDoctor {
  role: Role;
  /** "Dr. Arjun Mehta" */
  full: string;
  /** "Dr. Arjun" */
  short: string;
  specialty: string;
  /** "₹700 a visit", or null with `fees` off */
  fee: string | null;
  icon: 'stethoscope' | 'uterus';
  /** online booking on for this doctor; when false, `call` says how to book instead */
  bookable: boolean;
  call: { label: string; href: string; kind: 'call' | 'whatsapp' } | null;
}

export interface BookingChip {
  id: string;
  label: string;
  /** the leading doctor */
  role: Role;
  both: boolean;
  /** "{doctor} sees this." (already filled) */
  picked: string;
  note: string | null;
  danger: 'none' | 'line' | 'first';
  dangerLine: string | null;
}

export interface BookingData {
  lang: string;
  /** "/book", "/hinglish/book" or "/hi/book": the Book controls this panel opens from */
  bookPath: string;
  forOther: boolean;
  doctors: BookingDoctor[];
  chips: BookingChip[];
  phone: { display: string; href: string; label: string } | null;
  whatsapp: { href: string; label: string } | null;
  emergency: { href: string; label: string };
  w: Record<string, string>;
  relations: Array<{ value: string; label: string }>;
}
