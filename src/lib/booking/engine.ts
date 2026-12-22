/* engine.ts — the website's one link to the installed booking system (appointment-system/browser/booking: plain
   modules that check every answer). Bundled into the booking panel and into "My booking", never loaded by a page
   before a visitor asks to book.
   Names here once, with their types, what the screens rely on (contracts: appointment-system/docs/format-3-browser.md,
   format-3-phone-code.md, format-3-lookup.md):
     policy()        is booking open, and the facts: fees, hours, services, away days, what can be asked and sent
     times()         a service's whole window of free and taken times, in one answer (kept for a minute)
     context()       the booking session's cookie, before the first checkout
     checkout()      one try; status() the truth about a try or a booking; settle() once its outcome is known
     phoneCode()     the six-digit code before a booking, only while the booking system asks for one
     codeLookup(), linkLookup(), takeLinkToken()   "My booking"
   Privacy: phones are shared in families, so nothing outlives this tab. The key of a try whose outcome is not known yet
   and the key of the visit just booked stay in sessionStorage; the second is forgotten after 30 minutes or with "Done".
   Nothing the visitor typed is ever stored. */
import * as core from '../../../appointment-system/browser/booking/format-3.mjs';
import * as phone from '../../../appointment-system/browser/booking/format-3-phone-code.mjs';
import * as lookup from '../../../appointment-system/browser/booking/format-3-lookup.mjs';

export type Language = 'en' | 'hi' | 'hi-Latn';
export interface BookingError extends Error {
  code: string;
  /** 0: no answer arrived */
  status: number;
  retryAfter: number;
  fields: string[];
  triesLeft: number | null;
  promise: { amount_paise: number; phone_code?: boolean } | null;
}
export interface Slot { starts_at: string; ends_at: string }
export interface Day { date: string; day: 'open' | 'off' | 'passed' | 'full'; slots: Slot[]; taken: string[] }
export interface Times {
  promise: string;
  server_now: string;
  service: { id: string; amount_paise: number; duration_minutes: number };
  days: Day[];
}
export interface Service {
  id: string;
  pricing: { amount_paise: number };
  duration_minutes: number;
  meetings?: Array<{ kind: 'in_person' | 'google_meet' | 'phone'; bookable: boolean }>;
}
export interface Provider {
  id: string;
  booking: boolean;
  payment: 'direct' | 'online' | null;
  timing?: { notice_minutes: number };
  /** weekday 0 = Monday, "HH:MM", India time */
  hours: Array<{ weekday: number; start: string; end: string }>;
  services: Service[];
  away?: Array<{ starts_at: string; ends_at: string }>;
}
export interface Policy {
  open: boolean;
  server_now: string;
  site: {
    booking: boolean;
    ages: { asked: boolean; adult_from: number };
    booking_for_someone_else: boolean;
    phone_code: boolean;
    horizon_days: number;
    /** the shortest time between booking and the visit */
    notice_minutes: number;
    lookup?: string;
    /** what can really be sent today */
    channels: { booking_confirmation: string[] };
    location: { name: string; address: string; maps_url: string } | null;
  };
  providers: Provider[];
}
export interface Receipt {
  request_id: string;
  appointment_state: 'held' | 'expired' | 'confirmed' | 'cancelled' | 'payment_review';
  amount_paise: number;
  starts_at: string;
  ends_at: string;
  meeting_mode: string;
  meet_url: string | null;
  resource_id: string;
  booking_number: string;
  service_id: string;
  location: { name: string; address: string; maps_url: string } | null;
}
/** One row of "My booking"'s list. */
export interface VisitRow {
  request_id: string;
  starts_at: string;
  ends_at: string;
  appointment_state: Receipt['appointment_state'];
  resource_id: string;
  booking_number: string;
  service_id: string;
}
export interface Credential { request_id: string; secret: string }
export interface CheckoutForm {
  full_name: string;
  phone: string;
  email: string | null;
  service_id: string;
  starts_at: string;
  questions: 1;
  promise: string;
  booking_for: 'self' | 'other';
  declaration?: true;
  language: Language;
  notes?: string;
  booker_name?: string;
  relation?: string;
  age_years?: number;
  guardian?: true;
}
export type Proof = { turnstile_token: string } | { phone_grant: string };
export interface CodeSent { channel?: 'sms' | 'email'; expires_at: string; resend_at: string; sends_left: number; tries_left: number }
export interface PhoneCode {
  start(o: { phone: string; language: Language; turnstile_token: string | null }): Promise<CodeSent>;
  resend(): Promise<CodeSent>;
  check(code: string): Promise<{ grant: string }>;
  reset(): void;
}
export interface CodeLookup {
  start(o: { phone: string; language: Language; turnstile_token: string | null }): Promise<CodeSent>;
  resend(): Promise<CodeSent>;
  check(code: string): Promise<unknown>;
  list(cursor?: string | null): Promise<{ server_now: string; items: VisitRow[]; cursor: string | null }>;
  detail(id: string): Promise<{ server_now: string | null; booking: Receipt | null }>;
  reset(): void;
}

interface Core {
  times(o: { service_id: string; from: string; days: number }): Promise<Times>;
  context(): Promise<void>;
  checkout(form: CheckoutForm, proof: Proof): Promise<{ kind: string; credential: Credential; receipt: Receipt }>;
  status(c: Credential): Promise<Receipt>;
  inFlight(): Credential | null;
  settle(c: Credential): void;
}
type Fetcher = typeof fetch;
const format3Caller = core.format3Caller as unknown as (o: { fetcher: Fetcher; allowed: (p: string) => boolean; timeout: number; maximum: number }) => (path: string) => Promise<unknown>;
const createCore = core.createFormat3Booking as unknown as (o: { installation_id: string; environment: string; storage: Store; fetcher: Fetcher }) => Core;
export const phoneCode = phone.createPhoneCode as unknown as () => PhoneCode;
export const codeLookup = lookup.createCodeLookup as unknown as () => CodeLookup;
export const linkLookup = lookup.createLinkLookup as unknown as () => { open(token: string): Promise<{ booking: Receipt | null }> };
export const takeLinkToken = lookup.takeLinkToken as unknown as () => string | null;

/* ---------- this tab's storage; a browser that blocks it still books, from memory ---------- */
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
function tabStore(): Store {
  try {
    const s = window.sessionStorage;
    s.setItem('site.booking.try', '1');
    s.removeItem('site.booking.try');
    return s;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
  }
}
export const store = tabStore();

const VISIT = 'site.booking.visit';
const VISIT_MS = 30 * 60_000;
/** The visit just booked: its key, for this tab and 30 minutes. */
export const visit = {
  keep(c: Credential, now = Date.now()): void { store.setItem(VISIT, JSON.stringify({ request_id: c.request_id, secret: c.secret, at: now })); },
  read(now = Date.now()): Credential | null {
    try {
      const v = JSON.parse(store.getItem(VISIT) ?? 'null') as (Credential & { at: number }) | null;
      if (v && typeof v.at === 'number' && now - v.at < VISIT_MS && now >= v.at) return { request_id: v.request_id, secret: v.secret };
    } catch { /* not ours: forgotten below */ }
    store.removeItem(VISIT);
    return null;
  },
  forget(): void { store.removeItem(VISIT); },
};

const CLOSED = 'site.booking.closed';
/** "Online booking is closed" as last heard in this tab, so a second press shows it at once (it is asked again anyway). */
export const wasClosed = (): boolean => store.getItem(CLOSED) === '1';

/** Refusals that say the page's booking is not open, as against a connection that failed. */
const SHUT = new Set(['page_unavailable', 'booking_disabled', 'booking_unavailable', 'intake_closed']);

export interface Engine {
  policy(fresh?: boolean): Promise<Policy>;
  times(service_id: string, fresh?: boolean): Promise<Times>;
  context(): Promise<void>;
  checkout: Core['checkout'];
  status: Core['status'];
  inFlight: Core['inFlight'];
  settle: Core['settle'];
}

const POLICY_MS = 5 * 60_000;
const TIMES_MS = 60_000;
/** The longest window the day keys show (five weeks); the practice's own window is shorter today (14 days). */
const MOST_DAYS = 35;

export function createEngine(installation: { id: string; environment: string }): Engine {
  /* the booking system reads the same policy answer at checkout: one copy serves both */
  let raw: { at: number; answer: Promise<Response> } | null = null;
  const fetchPolicy = (init?: RequestInit): Promise<Response> => {
    if (!raw || Date.now() - raw.at > POLICY_MS) {
      const entry = { at: Date.now(), answer: fetch('/api/booking-policy', { ...init, signal: undefined }) };
      entry.answer.then((r) => { if (!r.ok && raw === entry) raw = null; }, () => { if (raw === entry) raw = null; });
      raw = entry;
    }
    return raw.answer.then((r) => r.clone());
  };
  const fetcher: Fetcher = (input, init) => (input === '/api/booking-policy' ? fetchPolicy(init) : fetch(input, init));
  const booking = createCore({ installation_id: installation.id, environment: installation.environment, storage: store, fetcher });
  const readPolicy = format3Caller({ fetcher, allowed: (p) => p === '/api/booking-policy', timeout: 20_000, maximum: 131_072 });

  let context: Promise<void> | null = null;
  const kept = new Map<string, { at: number; answer: Promise<Times> }>();

  const engine: Engine = {
    async policy(fresh = false) {
      if (fresh) raw = null;
      const shut: Policy = { open: false, server_now: new Date().toISOString(), site: { booking: false, ages: { asked: true, adult_from: 18 }, booking_for_someone_else: false, phone_code: false, horizon_days: 14, notice_minutes: 60, channels: { booking_confirmation: [] }, location: null }, providers: [] };
      try {
        const a = (await readPolicy('/api/booking-policy')) as { server_now: string; schedule_browsing_open: boolean; read: Omit<Policy, 'open' | 'server_now'> };
        const open = a.schedule_browsing_open && a.read.site.booking;
        if (open) store.removeItem(CLOSED); else store.setItem(CLOSED, '1');
        return { open, server_now: a.server_now, site: a.read.site, providers: a.read.providers };
      } catch (e) {
        if (!SHUT.has((e as BookingError).code)) throw e;
        store.setItem(CLOSED, '1');
        return shut;
      }
    },
    async times(service_id, fresh = false) {
      const have = kept.get(service_id);
      if (!fresh && have && Date.now() - have.at < TIMES_MS) return have.answer;
      /* kept before anything is awaited: the first touch and the opening panel share one request */
      const answer = engine.policy().then((p) => {
        const from = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(p.server_now));
        return booking.times({ service_id, from, days: Math.min(MOST_DAYS, Math.max(7, p.site.horizon_days)) });
      });
      const entry = { at: Date.now(), answer };
      kept.set(service_id, entry);
      answer.catch(() => { if (kept.get(service_id) === entry) kept.delete(service_id); });
      return answer;
    },
    context() {
      context ??= booking.context().catch((e) => { context = null; throw e; });
      return context;
    },
    async checkout(form, proof) {
      try {
        return await booking.checkout(form, proof);
      } catch (e) {
        if ((e as BookingError).code === 'context_expired') context = null;
        throw e;
      }
    },
    status: (c) => booking.status(c),
    inFlight: () => booking.inFlight(),
    settle: (c) => booking.settle(c),
  };
  return engine;
}
