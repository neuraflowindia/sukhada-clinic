/* The booking system as the browser meets it: every answer in the exact shape of the real one (settings format 3), which the
   installed browser modules check key by key. It keeps bookings the way the real one does: a repeated request id gives the
   first booking again and never makes a second. A test can put another answer in front (`next`), or lose one on its way. */

export interface Call { path: string; query: URLSearchParams; body: Record<string, unknown>; key: string | null }
type Reply = (made: () => Response) => Response | Promise<Response>;
interface Booking { secret: string; receipt: Record<string, unknown>; phone: string; email: string | null }

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
/** A refusal, with the number the real system gives it. */
export const refuse = (code: string, status = 409, more: Record<string, unknown> = {}): Reply => () => json({ code, message: 'The website never shows this line.', ...more }, status);
/** The request never reaches the clinic, or its answer never comes back though the clinic did its part. */
export const lostBefore: Reply = () => { throw new TypeError('Failed to fetch'); };
export const lostAfter: Reply = (made) => { made(); throw new TypeError('Failed to fetch'); };
/** No booking system at this address: the site's own "not found" page. */
export const notThere: Reply = () => new Response('<!doctype html><title>404</title>', { status: 404, headers: { 'Content-Type': 'text/html' } });
/** An answer that waits until the test lets it go. */
export function held(): { reply: Reply; go: () => void } {
  let go = (): void => {};
  const gate = new Promise<void>((done) => { go = done; });
  return { reply: async (made) => { await gate; return made(); }, go };
}

const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', '+00:00');
/** An India date and time as the system writes it. */
export const at = (date: string, hhmm: string): string => iso(Date.parse(`${date}T${hhmm}:00+05:30`));
const dateOf = (ms: number): string => iso(ms + 330 * 60_000).slice(0, 10);
const hours = (days: number[], start: string, end: string): Array<{ weekday: number; start: string; end: string }> => days.map((weekday) => ({ weekday, start, end }));

type Role = 'physician' | 'gynaecologist';
/* the test clinic's own hours, the same for both (0 = Monday), so that these tests do not move with the doctors' real ones;
   the real ones (appointment-settings/provider-profiles.json) are booked in tests/journeys. `end` is when the last visit is over, not when it starts */
const WEEK = [...hours([0, 1, 2, 3, 4, 5, 6], '10:00', '13:50'), ...hours([0, 1, 2, 3, 4, 5], '18:00', '20:50')];
/** each sitting's last start lies between the steps of twenty minutes (the settings' `extra_starts`) */
const LAST_STARTS = ['13:30', '20:30'];
const PEOPLE: Record<Role, { name: string; phone: string; email: string }> = {
  physician: { name: 'Dr. Sanjay Gupta', phone: '+919415049410', email: 'drsanjayguptamd@gmail.com' },
  gynaecologist: { name: 'Dr. Parul Gupta', phone: '+919838655095', email: 'dr.parulgupta23@gmail.com' },
};
const PLACE = { name: 'R. K. Medical Centre', address: '18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow, Uttar Pradesh 226016', maps_url: 'https://maps.app.goo.gl/dcU6nhMtEiZTQdBo9' };
const HEX = (seed: string): string => [...seed].reduce((s, c) => s + c.charCodeAt(0).toString(16), '').padEnd(64, '0').slice(0, 64);

export class Clinic {
  /* ---------- what the control room has set ---------- */
  browsing = true;
  booking = true;
  offered: Record<Role, boolean> = { physician: true, gynaecologist: true };
  /** the practice has no video visits: the two fees for one are this test clinic's own, for the tests that switch them on */
  fees: Record<string, number> = { 'physician-clinic': 100_000, 'physician-video': 50_000, 'gynaecologist-clinic': 100_000, 'gynaecologist-video': 60_000 };
  video = false;
  /** visits at the clinic cannot be booked just now */
  clinicOff = false;
  channels: string[] = [];
  phoneCode = false;
  forOther = true;
  lookup: string | undefined = 'code';
  notice = 60;
  horizon = 14;
  away: Partial<Record<Role, Array<{ starts_at: string; ends_at: string }>>> = {};
  /** times booked by others, and whole days without any */
  taken = new Set<string>();
  off = new Set<string>();
  full = new Set<string>();
  /** times beyond the usual hours */
  extra: string[] = [];
  code = '482913';
  /* ---------- what happened ---------- */
  calls: Call[] = [];
  bookings = new Map<string, Booking>();
  private queue = new Map<string, Reply[]>();
  private codes = new Map<string, { phone: string; tries: number; sends: number }>();
  private grants = new Map<string, string>();

  /** The next answers at an address, in order; then the clinic answers by itself again. */
  next(path: string, ...replies: Reply[]): void { this.queue.set(path, [...(this.queue.get(path) ?? []), ...replies]); }
  /** Every answer at an address, until `clear`. */
  always(path: string, reply: Reply): void { this.next(path, ...Array<Reply>(50).fill(reply)); }
  clear(path: string): void { this.queue.delete(path); }
  sent(path: string): Call[] { return this.calls.filter((c) => c.path === path); }

  async answer(url: URL, init: RequestInit = {}): Promise<Response> {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
    const call: Call = { path: url.pathname, query: url.searchParams, body, key: new Headers(init.headers).get('X-Booking-Receipt') };
    this.calls.push(call);
    const reply = this.queue.get(url.pathname)?.shift();
    return reply ? reply(() => this.made(call)) : this.made(call);
  }

  private made(c: Call): Response {
    switch (c.path) {
      case '/api/booking-policy': return this.policy();
      case '/api/availability': return this.times(c.query);
      case '/api/checkout-context': return json({ ready: true });
      case '/api/checkout': return this.checkout(c);
      case '/api/checkout/status': return this.status(c);
      case '/api/phone-code/start': case '/api/booking/lookup/start': return this.sendCode(c, String(c.body.phone));
      case '/api/phone-code/resend': case '/api/booking/lookup/resend': return this.sendCode(c, this.codes.get(String(c.body.challenge))!.phone);
      case '/api/phone-code/check': case '/api/booking/lookup/check': return this.checkCode(c);
      case '/api/booking/lookup/list': return this.list(c);
      case '/api/booking/link': return this.link(c);
      default: return json({ code: 'page_unavailable' }, 404);
    }
  }

  private policy(): Response {
    const provider = (id: Role): unknown => ({
      id, hours: WEEK, names: { en: PEOPLE[id].name }, offers: [], timing: { horizon_days: this.horizon, notice_minutes: this.notice }, booking: this.offered[id],
      contact: { map: null, email: null, phone: PEOPLE[id].phone, phone_2: null, whatsapp: null }, payment: this.offered[id] ? 'direct' : null, away: this.away[id] ?? [],
      services: ['clinic', 'video'].map((kind) => ({
        id: `${id}-${kind}`, names: { en: 'Visit' }, pricing: { kind: 'fixed', amount_paise: this.fees[`${id}-${kind}`], maximum_questions: 1 }, promise: this.promise(`${id}-${kind}`),
        meetings: [kind === 'clinic' ? { kind: 'in_person', bookable: !this.clinicOff } : { kind: 'google_meet', bookable: this.video }], preparation: [], duration_minutes: 20,
      })),
      direct_note: { en: 'At the clinic, by UPI or in cash' }, cancellation: { rule: 'talk', hours: null }, contact_hours: [], answering_phone: true,
    });
    return json({
      settings_version: 3, server_now: iso(Date.now()), schedule_browsing_open: this.browsing, booking_verification_policy_hash: HEX('policy'), required_contacts: ['phone'],
      booking_verification: { sms: this.phoneCode, email: false }, receipt_access: { version: 1, key_id: 'current' },
      read: {
        contract: 1, revision: HEX('revision'), offers: [], providers: [provider('physician'), provider('gynaecologist')],
        site: {
          ages: { asked: true, adult_from: 18 }, ...(this.lookup ? { lookup: this.lookup } : {}), offers: false, booking: this.booking, enquiry: false, meeting: 'in_person',
          channels: { booking_changed: [], enquiry_received: [], booking_confirmation: this.channels }, location: PLACE, timezone: 'Asia/Kolkata', languages: ['en', 'hi', 'hi-Latn'],
          phone_code: this.phoneCode, horizon_days: this.horizon, notice_minutes: this.notice, birth_details: false, online_payment: false, display_duration: true, booking_for_someone_else: this.forOther,
        },
      },
    });
  }
  /** The terms a visitor saw: they change with the fee. */
  private promise(service: string): string { return HEX(`${this.fees[service]}${service}`); }

  private free(service: string, date: string): { slots: Array<{ starts_at: string; ends_at: string }>; taken: string[]; day: string } {
    const role = service.split('-')[0] as Role;
    const soonest = Date.now() + this.notice * 60_000;
    const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const mine = WEEK.filter((h) => h.weekday === weekday);
    if (this.off.has(date) || (!mine.length && !this.extra.some((e) => dateOf(Date.parse(e)) === date))) return { slots: [], taken: [], day: 'off' };
    const all: number[] = [];
    for (const h of mine) for (let t = Date.parse(at(date, h.start)); t + 1_200_000 <= Date.parse(at(date, h.end)); t += 1_200_000) all.push(t);
    for (const last of LAST_STARTS) if (mine.some((h) => last > h.start && last < h.end)) all.push(Date.parse(at(date, last)));
    for (const e of this.extra) if (dateOf(Date.parse(e)) === date) all.push(Date.parse(e));
    const away = this.away[role] ?? [];
    const ahead = all.sort((a, b) => a - b).filter((t) => t >= soonest && !away.some((a) => t >= Date.parse(a.starts_at) && t < Date.parse(a.ends_at)));
    /* a booked visit also takes the starts its twenty minutes run into */
    const busy = new Set(ahead.filter((t) => this.full.has(date) || [...this.taken].some((x) => Math.abs(Date.parse(x) - t) < 1_200_000)));
    const slots = ahead.filter((t) => !busy.has(t)).map((t) => ({ starts_at: iso(t), ends_at: iso(t + 1_200_000) }));
    return { slots, taken: ahead.filter((t) => busy.has(t)).map(iso), day: slots.length ? 'open' : ahead.length ? 'full' : 'passed' };
  }
  private times(q: URLSearchParams): Response {
    const id = q.get('service_id')!;
    const from = q.get('from')!;
    const days = Array.from({ length: Number(q.get('days')) }, (_x, i) => {
      const date = new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
      return { date, ...this.free(id, date) };
    });
    return json({ settings_version: 3, service: { id, provider_id: id.split('-')[0], duration_minutes: 20, questions: 1, amount_paise: this.fees[id], timezone: 'Asia/Kolkata' }, promise: this.promise(id), server_now: iso(Date.now()), from, days });
  }

  /** A visit already in the clinic's book. */
  book(o: { service?: string; starts: string; phone?: string; email?: string | null; state?: 'confirmed' | 'cancelled'; meet?: string | null; id?: string; secret?: string }): Record<string, unknown> {
    const service = o.service ?? 'physician-clinic';
    const [role, kind] = service.split('-') as [Role, string];
    const id = o.id ?? crypto.randomUUID();
    const state = o.state ?? 'confirmed';
    const receipt = {
      request_id: id, appointment_state: state, order_state: 'not_required', payment_state: 'due_to_provider', service_name: 'Visit at the clinic', amount_paise: this.fees[service], currency: 'INR',
      starts_at: o.starts, ends_at: iso(Date.parse(o.starts) + 1_200_000), timezone: 'Asia/Kolkata', server_now: iso(Date.now()), hold_expires_at: null, captured_paise: 0, refunded_paise: 0,
      payment_checked_at: null, payment_evidence_source: 'unobserved', meeting_state: kind === 'video' ? (o.meet ? 'ready' : 'preparing') : 'not_created', meet_url: o.meet ?? null,
      acknowledgement_state: 'not_queued', meeting_email_state: 'not_queued', booking_revision: 1, meeting_mode: kind === 'video' ? 'google_meet' : 'in_person', facts_version: 2,
      resource_id: role, resource_name: PEOPLE[role].name, payment_method: 'direct', amount_due_paise: state === 'cancelled' ? 0 : this.fees[service], location: kind === 'video' ? null : PLACE,
      display_duration: true, booking_number: String(48_210_573 + this.bookings.size), receipt_number: null,
      seller: { legal_name: { en: PLACE.name }, address: null, phone: PEOPLE.physician.phone, email: PEOPLE.physician.email, gstin: null, receipt_prefix: 'RK' },
      service_id: service, paid_at: null, payment_reference: null, cancelled_at: state === 'cancelled' ? iso(Date.now()) : null, direct_note: { en: 'At the clinic, by UPI or in cash' },
    };
    this.bookings.set(id, { secret: o.secret ?? '', receipt, phone: o.phone ?? '', email: o.email ?? null });
    this.taken.add(o.starts);
    return receipt;
  }
  private checkout(c: Call): Response {
    const id = String(c.body.request_id);
    const known = this.bookings.get(id);
    if (!known && this.taken.has(String(c.body.starts_at))) return json({ code: 'time_unavailable', message: '' }, 409);
    if (!known && c.body.promise !== this.promise(String(c.body.service_id))) return json({ code: 'promise_changed', message: '' }, 409);
    const receipt = known?.receipt ?? this.book({ service: String(c.body.service_id), starts: String(c.body.starts_at), phone: String(c.body.phone), email: c.body.email as string | null, id, secret: c.key ?? '' });
    return json({ receipt: { ...receipt, customer_message_code: 'confirmed', next_actions: ['contact_support'] }, checkout: null });
  }
  private status(c: Call): Response {
    const b = this.bookings.get(String(c.body.request_id));
    if (!b || b.secret !== c.key) return json({ code: 'access_unavailable', message: '' }, 403);
    return json({ ...b.receipt, server_now: iso(Date.now()), customer_message_code: 'confirmed', next_actions: ['contact_support'] });
  }

  private sendCode(c: Call, phone: string): Response {
    const old = this.codes.get(String(c.body.challenge));
    const challenge = crypto.randomUUID();
    const sends = (old?.sends ?? 0) + 1;
    this.codes.set(challenge, { phone, tries: 5, sends });
    const lookup = c.path.includes('lookup');
    return json({ code: 'code_sent', challenge, ...(lookup ? { channel: this.channels.includes('sms') ? 'sms' : 'email' } : {}), expires_at: iso(Date.now() + 600_000), resend_at: iso(Date.now() + 30_000), sends_left: 3 - sends, tries_left: 5 });
  }
  private checkCode(c: Call): Response {
    const known = this.codes.get(String(c.body.challenge));
    if (!known) return json({ code: 'code_expired', message: '' }, 410);
    if (c.body.code !== this.code) {
      known.tries -= 1;
      return known.tries ? json({ code: 'code_wrong', message: '', tries_left: known.tries }, 422) : json({ code: 'code_tries_used', message: '' }, 429);
    }
    const grant = HEX(String(c.body.challenge));
    this.grants.set(grant, known.phone);
    return json({ code: 'verified', grant, expires_at: iso(Date.now() + 1_800_000) });
  }
  private list(c: Call): Response {
    const phone = this.grants.get(String(c.body.grant));
    if (!phone) return json({ code: 'lookup_expired', message: '' }, 410);
    const mine = [...this.bookings.values()].filter((b) => b.phone === phone).map((b) => b.receipt);
    if (c.body.request_id) {
      const one = mine.find((r) => r.request_id === c.body.request_id);
      return one ? this.detail(one) : json({ code: 'booking_not_found', message: '' }, 404);
    }
    const ahead = (r: Record<string, unknown>): boolean => r.appointment_state === 'confirmed' && Date.parse(String(r.ends_at)) > Date.now();
    const when = (r: Record<string, unknown>): number => Date.parse(String(r.starts_at));
    const items = [...mine.filter(ahead).sort((a, b) => when(a) - when(b)), ...mine.filter((r) => !ahead(r)).sort((a, b) => when(b) - when(a))].map((r) => Object.fromEntries(
      ['request_id', 'booking_revision', 'service_name', 'starts_at', 'ends_at', 'timezone', 'appointment_state', 'facts_version', 'resource_id', 'resource_name', 'display_duration', 'booking_number', 'service_id'].map((k) => [k, r[k]])));
    return json({ version: 1, kind: 'list', server_now: iso(Date.now()), items, next_cursor: null });
  }
  private link(c: Call): Response {
    const b = [...this.bookings.values()].find((x) => x.secret === c.body.token);
    return b ? this.detail(b.receipt) : json({ code: 'link_unavailable', message: '' }, 404);
  }
  private detail(receipt: Record<string, unknown>): Response { return json({ version: 1, kind: 'detail', receipt, capabilities: { refresh: true, download_pdf: false } }); }
}
