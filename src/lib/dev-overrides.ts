/* dev-overrides.ts — the review panel's cookie. Under `astro dev` only, getSiteState merges it over the data files:
   switches, the clock (an India date-time the page then holds), holiday notices, doctors' leave and the youngest age
   the physician sees. In any other build the cookie is ignored entirely. */

import type { Holiday, LeaveEntry, Role } from './types.ts';

export const DEV_COOKIE = 'dev-overrides';

export interface DevOverrides {
  switches?: Record<string, boolean>;
  /** "YYYY-MM-DDTHH:MM", India time */
  now?: string;
  holidays?: Holiday[];
  leave?: LeaveEntry[];
  minChildAge?: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const isRole = (r: unknown): r is Role => r === 'physician' || r === 'gynaecologist';

/** Reads the cookie; anything malformed is dropped rather than trusted. */
export function parseOverrides(value: string | undefined): DevOverrides | null {
  if (!value) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(decodeURIComponent(value));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: DevOverrides = {};
  if (r.switches && typeof r.switches === 'object') {
    out.switches = Object.fromEntries(Object.entries(r.switches as Record<string, unknown>).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean>;
  }
  if (typeof r.now === 'string' && DATETIME.test(r.now)) out.now = r.now;
  if (Array.isArray(r.holidays)) {
    out.holidays = r.holidays.filter(
      (h): h is Holiday => !!h && typeof h === 'object' && DATE.test((h as Holiday).date) && ['closed', 'morningOnly'].includes((h as Holiday).kind),
    );
  }
  if (Array.isArray(r.leave)) {
    out.leave = r.leave.filter(
      (l): l is LeaveEntry => !!l && typeof l === 'object' && isRole((l as LeaveEntry).doctor) && DATE.test((l as LeaveEntry).from) && DATE.test((l as LeaveEntry).to),
    );
  }
  if (typeof r.minChildAge === 'number' && r.minChildAge >= 0 && r.minChildAge < 19) out.minChildAge = r.minChildAge;
  return out;
}

export function serializeOverrides(o: DevOverrides): string {
  return encodeURIComponent(JSON.stringify(o));
}

/**
 * The review panel's form → overrides. Only switches that differ from their defaults are kept, so the cookie stays small.
 * Fields: `sw:<key>` checkboxes (present = on), `now` (or a `nowPreset` button), `holidayDate` + `holidayKind`, `leaveDoctor` + `leaveFrom` + `leaveTo`, `minChildAge`.
 */
export function overridesFromForm(form: FormData, defaults: Record<string, boolean>): DevOverrides {
  const out: DevOverrides = {};
  const switches: Record<string, boolean> = {};
  for (const [key, def] of Object.entries(defaults)) {
    const on = form.has(`sw:${key}`);
    if (on !== def) switches[key] = on;
  }
  if (Object.keys(switches).length) out.switches = switches;
  /* a clock preset button wins over the typed date-time */
  const now = String(form.get('nowPreset') || form.get('now') || '').trim();
  if (DATETIME.test(now)) out.now = now;
  const holidays: Holiday[] = [];
  const hDates = form.getAll('holidayDate').map(String);
  const hKinds = form.getAll('holidayKind').map(String);
  hDates.forEach((date, i) => {
    const kind = hKinds[i] === 'morningOnly' ? 'morningOnly' : 'closed';
    if (DATE.test(date)) holidays.push({ date, kind });
  });
  /* the panel always shows the current holidays and leave, so what it sends replaces them (an empty list clears them) */
  if (form.has('holidayDate')) out.holidays = holidays;
  const leave: LeaveEntry[] = [];
  const lDoctors = form.getAll('leaveDoctor').map(String);
  const lFrom = form.getAll('leaveFrom').map(String);
  const lTo = form.getAll('leaveTo').map(String);
  lDoctors.forEach((doctor, i) => {
    const from = lFrom[i] ?? '';
    const to = lTo[i] || from;
    if (isRole(doctor) && DATE.test(from) && DATE.test(to)) leave.push({ doctor, from, to: to < from ? from : to });
  });
  if (form.has('leaveDoctor')) out.leave = leave;
  const age = Number(form.get('minChildAge'));
  if (form.get('minChildAge') !== null && String(form.get('minChildAge')).trim() !== '' && Number.isInteger(age) && age >= 0 && age < 19) out.minChildAge = age;
  return out;
}
