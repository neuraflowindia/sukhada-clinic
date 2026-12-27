/* flow.ts — one booking, from the first tap to the stamped slip, without a word of HTML: which screen, what is chosen, what
   is typed, what the booking system said (plan §4 and §13). The panel (island.tsx) and /book (book-page.tsx) both draw it.
   Screens: doctor → time → details (→ code, only while the booking system asks for one) → booked; closed, checking and
   unknown stand in their place when they must.
   Rules kept here:
     - "nothing was booked" is never said before it is certain: a try whose answer was lost is looked up first (`settle`);
     - what was typed survives everything except leaving, and lives in memory only;
     - the browser's own back button goes one step back: each step forward is one entry in the history;
     - after the booking, Back never returns to the filled form. */
import { codeLookup, createEngine, phoneCode, visit, wasClosed, type BookingError, type CheckoutForm, type Credential, type Day, type Engine, type PhoneCode, type Policy, type Proof, type Provider, type Receipt, type Service, type Slot, type Times } from '../../../lib/booking/engine.ts';
import { codeOf, meets, statusOf } from '../../../lib/booking/errors.ts';
import { nearest } from '../../../lib/booking/day-grid.ts';
import { dayOf, fill, international, isMobile, rupees } from '../../../lib/booking/format.ts';
import { createCheck, type Check } from '../../../lib/booking/turnstile.ts';
import type { BookingData, BookingDoctor, Role } from './types.ts';

export { codeLookup };
export type Step = 'doctor' | 'time' | 'details' | 'code' | 'checking' | 'unknown' | 'booked' | 'closed';
export type Kind = 'clinic' | 'video';
/** What the pressed link asks for besides the doctor: a video visit, and the day whose bar was pressed in the week's calendar. */
export interface Wish { video: boolean; day: string | null }
const NO_WISH: Wish = { video: false, day: null };
export interface Form {
  who: 'me' | 'other';
  /** the patient */
  name: string;
  age: string;
  /** the person booking for someone else */
  you: string;
  mobile: string;
  agree: boolean;
  email: string;
  note: string;
}
export type FieldName = Exclude<keyof Form, 'who' | 'note'>;
const BLANK: Form = { who: 'me', name: '', age: '', you: '', mobile: '', agree: false, email: '', note: '' };
/** as they stand on the screen, from top to bottom */
const FIELD_ORDER: FieldName[] = ['name', 'age', 'you', 'mobile', 'email', 'agree'];

export interface CodeState { sentTo: string; resendAt: number; sendsLeft: number; error: string | null; busy: boolean; ready: boolean }

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const still = (): boolean => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Flow {
  /* ---------- what the screens read ---------- */
  step: Step = 'time';
  /** fixed when the booking opens; never grows */
  total: 2 | 3 = 2;
  direction: 'forward' | 'back' | 'none' = 'none';
  /** the content is fading before the next step */
  leaving = false;
  role: Role | null = null;
  kind: Kind = 'clinic';
  chip: string | null = null;
  policy: Policy | null = null;
  /** /book on a laptop: the slip stands beside the steps, in its own place, instead of on top of them (book-page.tsx) */
  aside = false;
  /** the free times take longer than a glance: a place that waits for them says something else meanwhile */
  late = false;
  /** the first answer took long; it failed */
  slow = false;
  failed = false;
  day: string | null = null;
  /** a tapped day that has no times: said in one line, the chosen day stays */
  empty: string | null = null;
  slot: Slot | null = null;
  /** the time just tapped, while its key fills */
  tapped: string | null = null;
  near: string[] = [];
  /** one line above the times or the details */
  notice: string | null = null;
  form: Form = { ...BLANK };
  errors: Partial<Record<FieldName, string>> = {};
  busy = false;
  code: CodeState | null = null;
  receipt: Receipt | null = null;
  /** booked in this very moment (the stamp lands), not opened again later */
  fresh = false;
  sentTo: string | null = null;
  /** what was typed is still here, so it is known whether an email was given (not after the page was opened again) */
  told = false;
  /** a visit booked in this tab in the last half hour */
  have = false;
  /** the "leave without booking?" question */
  asking = false;

  readonly engine: Engine;
  private times = new Map<string, Times | 'failed'>();
  private stack: Step[] = [];
  private check: Check | null = null;
  private codes: PhoneCode | null = null;
  private listeners = new Set<() => void>();
  private startedAt = 0;
  /** set while the booking itself goes back (a taken time, a refusal after the code): the next history move is its own */
  private returning: (() => void) | null = null;
  /** the check-up the visitor came for, and what stands in the note because of it: a note nobody touched was not typed */
  private checkup: BookingData['checkups'][string] | null = null;
  /** the link's wish; it ends with the first kind or day the visitor chooses themselves */
  private wish: Wish = NO_WISH;
  private given = '';

  constructor(readonly data: BookingData, private readonly host: { close(): void; page: boolean }) {
    this.engine = createEngine(data.installation);
  }

  subscribe(f: () => void): () => void { this.listeners.add(f); return () => this.listeners.delete(f); }
  /** The window grew or shrank past the width that has room for the slip beside the steps. */
  beside(on: boolean): void { if (on === this.aside) return; this.aside = on; this.draw(); }
  private draw(): void { for (const f of this.listeners) f(); }
  w(key: string, vars: Record<string, string | number> = {}): string { return fill(this.data.w[key] ?? '', vars); }

  /* ---------- facts ---------- */
  get now(): number { return Date.now(); }
  get today(): string { return dayOf(this.now); }
  get doctor(): BookingDoctor | undefined { return this.data.doctors.find((d) => d.role === this.role); }
  provider(role: Role | null = this.role): Provider | undefined { return this.policy?.providers.find((p) => p.id === role); }
  private service(kind: Kind, role: Role | null = this.role): Service | undefined { return this.provider(role)?.services.find((s) => s.id === `${role}-${kind}`); }
  /** online booking is open for this doctor (null: not known yet) */
  open(role: Role): boolean | null {
    if (!this.data.doctors.find((d) => d.role === role)?.bookable) return false;
    if (!this.policy) return null;
    return this.policy.open && !!this.provider(role)?.booking && (['clinic', 'video'] as const).some((k) => this.can(k, role));
  }
  /** A video visit needs the clinic's email too: it carries the link. */
  can(kind: Kind, role: Role | null = this.role): boolean {
    if (kind === 'video' && !this.emails) return false;
    const s = this.service(kind, role);
    return !!s && (s.meetings ? s.meetings.some((m) => m.bookable) : true);
  }
  get kinds(): Kind[] { return (['clinic', 'video'] as const).filter((k) => this.can(k)); }
  fee(kind: Kind = this.kind, role: Role | null = this.role): string | null {
    const t = this.times.get(`${role}-${kind}`);
    const paise = t && t !== 'failed' ? t.service.amount_paise : this.service(kind, role)?.pricing.amount_paise;
    return paise === undefined ? null : rupees(paise);
  }
  timesOf(role: Role | null = this.role, kind: Kind = this.kind): Times | 'failed' | undefined { return this.times.get(`${role}-${kind}`); }
  get dayAnswer(): Day | undefined {
    const t = this.timesOf();
    return t && t !== 'failed' ? t.days.find((d) => d.date === this.day) : undefined;
  }
  /** what a doctor's visit is before anything is chosen: at the clinic, or by video when the link asked for it or only that can be booked */
  usual(role: Role): Kind { return (this.wish.video || !this.can('clinic', role)) && this.can('video', role) ? 'video' : 'clinic'; }
  /** the first free time of a doctor: undefined while not known, null when there is none, 'failed' when it could not be loaded */
  firstFree(role: Role): Slot | null | undefined | 'failed' {
    const t = this.timesOf(role, this.usual(role));
    return t && t !== 'failed' ? t.days.find((d) => d.slots.length)?.slots[0] ?? null : t;
  }
  get adultFrom(): number { return this.policy?.site.ages.adult_from ?? 18; }
  get forOther(): boolean { return this.data.forOther && (this.policy?.site.booking_for_someone_else ?? true); }
  /** a confirmation can reach the phone as an SMS */
  get texts(): boolean { return !!this.policy?.site.channels.booking_confirmation.includes('sms'); }
  /** a confirmation is really emailed today */
  get emails(): boolean { return !!this.policy?.site.channels.booking_confirmation.includes('email'); }
  get age(): number | null { return /^\d{1,3}$/.test(this.form.age) ? Number(this.form.age) : null; }
  get minor(): boolean { return this.age !== null && this.age < this.adultFrom; }
  /** this doctor does not see patients this young: the line that says so */
  get tooYoung(): string | null {
    if (this.role !== 'physician' || this.age === null || !this.doctor) return null;
    const from = this.data.physicianFrom;
    if (from === null) return this.minor ? this.w('details.adultsOnly', { doctor: this.doctor.short }) : null;
    return this.age < from ? this.w('details.younger', { doctor: this.doctor.short }) : null;
  }
  get dirty(): boolean {
    if (this.step === 'booked' || this.step === 'closed') return false;
    const f = this.form;
    return !!this.slot || !!(f.name || f.age || f.mobile || f.you || f.email || (f.note && f.note !== this.given));
  }
  get number(): number { return this.total - (this.step === 'doctor' ? this.total - 1 : this.step === 'time' ? 1 : 0); }

  /* ---------- opening ---------- */
  /** The first touch of a Book button: ask before the panel is even open. */
  warm(role: Role | null): void {
    this.engine.policy().then(() => {
      for (const d of this.data.doctors) if (d.bookable && (!role || d.role === role)) void this.engine.times(`${d.role}-clinic`).catch(() => {});
    }, () => {});
  }

  start(role: Role | null, other: boolean, checkup: string | null, wish: Wish = NO_WISH): void {
    const only = this.data.doctors.filter((d) => d.bookable);
    const chosen = this.data.doctors.find((d) => d.role === role && d.bookable)?.role ?? (only.length === 1 && this.data.doctors.length === 1 ? only[0]!.role : null);
    const same = chosen !== null && chosen === this.role && this.dirty;
    this.asking = false;
    this.notice = null;
    this.near = [];
    this.have = visit.read() !== null;
    if (this.receipt) this.clear();
    /* a booking half filled in keeps its own kind and day */
    this.wish = same ? NO_WISH : wish;
    if (!same) { this.role = chosen; this.kind = chosen ? this.usual(chosen) : 'clinic'; this.slot = null; this.day = null; this.empty = null; this.chip = null; }
    const f = this.form;
    if (other && this.forOther) this.setWho('other');
    else if (!(f.name || f.age || f.you || f.agree)) this.setWho('me');
    this.checkup = checkup && Object.hasOwn(this.data.checkups, checkup) ? this.data.checkups[checkup]! : null;
    if (!this.form.note.trim()) this.form.note = this.given = '';
    this.writeNote();
    this.total = chosen ? 2 : 3;
    this.stack = [chosen ? 'time' : 'doctor'];
    this.step = this.stack[0]!;
    this.direction = 'none';
    if (wasClosed()) { this.step = 'closed'; this.policy = null; }
    const unfinished = this.engine.inFlight();
    if (unfinished) { this.step = 'checking'; void this.settle(unfinished); }
    void this.load();
    this.draw();
  }

  /** The check-up's name and price stand ready in the note of its own doctor's visit; what the visitor wrote there stays. */
  private writeNote(): void {
    if (this.form.note !== this.given) return;
    this.given = this.checkup && this.checkup.doctor === this.role ? this.checkup.note : '';
    this.form = { ...this.form, note: this.given };
  }

  /** Is booking open, and which times are free. */
  async load(fresh = false): Promise<void> {
    const started = (this.startedAt = Date.now());
    this.failed = false;
    this.slow = false;
    this.late = false;
    setTimeout(() => { if (this.startedAt === started) { this.late = true; this.draw(); } }, 1500);
    setTimeout(() => { if (this.startedAt === started && !this.policy && !this.failed) { this.slow = true; this.draw(); } }, 4000);
    this.draw();
    try {
      const p = await this.engine.policy(fresh);
      this.policy = p;
      this.slow = false;
      if (!p.open) { if (['doctor', 'time', 'details'].includes(this.step)) this.show('closed'); return; }
      if (this.step === 'closed') this.show(this.stack.at(-1) ?? 'time');
      if (this.role && (this.wish.video || !this.can(this.kind))) this.kind = this.usual(this.role);
      this.draw();
      await this.loadTimes(fresh);
    } catch {
      this.failed = true;
      if (this.step === 'closed') this.step = this.stack.at(-1) ?? 'time';
      this.draw();
    }
  }

  async loadTimes(fresh = false): Promise<void> {
    if (!this.policy?.open) return;
    const wanted = this.role && this.step !== 'doctor' ? [[this.role, this.kind] as const] : this.data.doctors.filter((d) => this.open(d.role)).map((d) => [d.role, this.usual(d.role)] as const);
    await Promise.all(wanted.map(async ([role, kind]) => {
      if (!this.can(kind, role)) return;
      const id = `${role}-${kind}`;
      if (this.times.get(id) === 'failed') this.times.delete(id);
      try { this.times.set(id, await this.engine.times(id, fresh)); }
      catch (e) {
        if (meets(e).to === 'closed') { this.show('closed'); return; }
        if (!this.times.has(id)) this.times.set(id, 'failed');
      }
      if (role === this.role && kind === this.kind) this.settleDay();
      this.draw();
    }));
    this.draw();
  }

  /** The day the link asked for, or else the first with a free time, is open from the start; a chosen day stays while it is shown.
      A wished day without a free time is said in the same line as a tapped one. */
  private settleDay(): void {
    const t = this.timesOf();
    if (!t || t === 'failed') return;
    if (this.day && t.days.some((d) => d.date === this.day)) return;
    const wished = t.days.find((d) => d.date === this.wish.day);
    if (wished && !wished.slots.length) this.empty = wished.date;
    this.day = (wished?.slots.length ? wished : t.days.find((d) => d.slots.length))?.date ?? null;
  }

  /* ---------- moving ---------- */
  private show(step: Step): void { this.step = step; this.draw(); }

  private async forward(step: Step): Promise<void> {
    if (!still()) { this.leaving = true; this.draw(); await wait(100); }
    this.leaving = false;
    this.direction = 'forward';
    this.stack.push(step);
    history.pushState({ ...(history.state as object | null), bk: this.stack.length - 1 }, '');
    this.show(step);
  }
  /** The panel's own Back: the browser's, so both always agree. */
  back(): void { if (this.stack.length > 1) history.back(); }
  /** The browser went back (or forward) to the entry `depth` of this booking. */
  popped(depth: number): void {
    if (this.returning) { this.returning(); return; }
    if (this.step === 'booked' || this.step === 'unknown') { this.restart(); return; }
    if (this.busy) { history.pushState({ ...(history.state as object | null), bk: this.stack.length - 1 }, ''); return; }
    if (depth >= this.stack.length - 1) return;
    this.stack.length = Math.max(1, depth + 1);
    this.direction = 'back';
    this.asking = false;
    this.notice = null;
    if (this.stack.at(-1) === 'time' || this.stack.at(-1) === 'doctor') { this.slot = null; void this.loadTimes(); }
    this.show(this.stack.at(-1)!);
  }
  /** a page of its own (/book), not the panel over another page */
  get page(): boolean { return this.host.page; }
  get depth(): number { return this.stack.length - 1; }

  private take(role: Role): void {
    if (role !== this.role) { this.day = null; this.slot = null; this.kind = this.usual(role); this.empty = null; }
    this.role = role;
    this.writeNote();
    this.notice = null;
    if (this.policy && !this.can(this.kind)) this.kind = this.usual(role);
    this.settleDay();
  }
  /** The doctor's next free time, taken on their own card: straight to the details, the page of times is never opened. */
  async chooseFirst(role: Role): Promise<void> {
    const slot = this.firstFree(role);
    if (this.leaving) return;
    if (!slot || slot === 'failed') { this.chooseDoctor(role); return; }
    this.kind = this.usual(role);
    this.take(role);
    this.day = dayOf(slot.starts_at);
    this.slot = slot;
    void this.engine.context().catch(() => {});
    await this.forward('details');
  }
  /** "Other times", or a doctor chosen for other reasons: their days and times. */
  chooseDoctor(role: Role): void {
    this.take(role);
    /* "Change" came here from the times: back to them, not a step further */
    if (this.stack.at(-2) === 'time') { this.back(); return; }
    void this.forward('time');
    void this.loadTimes();
  }
  /** "Change" at the chosen time: back to the times; who came straight from the doctor's card meets them here, in the details' own place. */
  changeTime(): void {
    if (this.stack.at(-2) === 'time') { this.back(); return; }
    this.stack[this.stack.length - 1] = 'time';
    this.direction = 'back';
    this.notice = null;
    this.slot = null;
    this.show('time');
    void this.loadTimes();
  }
  changeDoctor(): void { void this.forward('doctor'); void this.loadAll(); }
  private async loadAll(): Promise<void> {
    await Promise.all(this.data.doctors.filter((d) => this.open(d.role)).map(async (d) => {
      const id = `${d.role}-${this.usual(d.role)}`;
      try { this.times.set(id, await this.engine.times(id)); } catch { if (!this.times.has(id)) this.times.set(id, 'failed'); }
      this.draw();
    }));
  }
  chooseChip(id: string): void { this.chip = this.chip === id ? null : id; this.draw(); }
  chooseKind(kind: Kind): void {
    if (kind === this.kind) return;
    this.wish = NO_WISH;
    this.kind = kind;
    delete this.errors.email;
    this.day = null; this.empty = null; this.near = []; this.notice = null;
    this.settleDay();
    this.draw();
    void this.loadTimes();
  }
  chooseDay(date: string): void {
    const t = this.timesOf();
    const d = t && t !== 'failed' ? t.days.find((x) => x.date === date) : undefined;
    if (!d) return;
    this.wish = NO_WISH;
    if (d.slots.length) { this.day = date; this.empty = null; this.near = []; this.notice = null; }
    else this.empty = date;
    this.draw();
  }
  async chooseTime(slot: Slot): Promise<void> {
    if (this.tapped) return;
    this.tapped = slot.starts_at;
    this.near = [];
    this.notice = null;
    this.empty = null;
    this.draw();
    void this.engine.context().catch(() => {});
    if (!still()) await wait(120);
    this.slot = slot;
    await this.forward('details');
    this.tapped = null;
    this.draw();
  }

  /* ---------- typing ---------- */
  set(patch: Partial<Form>): void {
    this.form = { ...this.form, ...patch };
    for (const k of Object.keys(patch)) if (this.errors[k as FieldName] && !this.wrong(k as FieldName)) delete this.errors[k as FieldName];
    if ('age' in patch) delete this.errors.agree;
    this.draw();
  }
  setWho(who: Form['who']): void {
    if (who === this.form.who) return;
    const f = this.form;
    /* the name typed so far belongs to the person holding the phone */
    this.form = who === 'other' ? { ...f, who, you: f.name, name: '', age: '' } : { ...f, who, name: f.you || f.name, you: '', age: '', agree: false };
    this.errors = {};
    this.notice = null;
    this.draw();
  }
  /** Under 18 for "Me": the same details, booked by a parent or guardian. */
  asGuardian(): void {
    const f = this.form;
    this.form = { ...f, who: 'other' };
    this.errors = {};
    this.draw();
  }
  /** The word for what is wrong with a field, or null. */
  private wrong(field: FieldName): string | null {
    const f = this.form;
    const other = f.who === 'other';
    const nameOk = (s: string): boolean => [...s.trim()].length >= 2 && [...s.trim()].length <= 100;
    switch (field) {
      case 'name': return nameOk(f.name) ? null : other ? 'errors.patientName' : 'errors.name';
      case 'age': return this.age !== null && this.age <= 120 ? null : other ? 'errors.patientAge' : 'errors.age';
      case 'you': return !other || nameOk(f.you) ? null : 'errors.name';
      case 'mobile': return isMobile(f.mobile) ? null : 'errors.mobile';
      case 'agree': return !other || f.agree ? null : 'errors.agree';
      case 'email': {
        const typed = f.email.trim();
        if (!typed) return this.kind === 'video' ? 'errors.emailVideo' : null;
        return !this.emails || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(typed) ? null : 'errors.email';
      }
    }
  }
  /** A field was left: say what is wrong only if something was typed into it. */
  left(field: FieldName): void {
    const typed = this.form[field];
    const word = this.wrong(field);
    if (word && typeof typed === 'string' && typed.trim()) this.errors = { ...this.errors, [field]: this.w(word) };
    this.draw();
  }

  /* ---------- the check that a person is booking ---------- */
  mountCheck(place: HTMLElement): () => void {
    this.check = createCheck({ place, siteKey: this.data.turnstileKey, action: this.policy?.site.phone_code ? 'phone_code' : 'direct_booking', language: this.data.lang === 'hi' ? 'hi' : 'en' });
    return () => { this.check?.remove(); this.check = null; };
  }

  /* ---------- confirming ---------- */
  /** The first field that needs attention gets the focus. */
  private complete(): boolean {
    this.errors = {};
    let first: FieldName | null = null;
    for (const field of FIELD_ORDER) {
      const word = this.wrong(field);
      if (!word) continue;
      this.errors[field] = this.w(word);
      first ??= field;
    }
    if (!first && this.tooYoung) first = 'age';
    if (!first && this.form.who === 'me' && this.minor) first = 'age';
    this.draw();
    if (first) document.querySelector<HTMLElement>(`[data-bk-field="${first}"]`)?.focus();
    return !first;
  }

  private body(): CheckoutForm {
    const f = this.form;
    const t = this.timesOf() as Times;
    const other = f.who === 'other';
    const note = f.note.trim();
    return {
      full_name: f.name.trim(),
      phone: international(f.mobile),
      email: this.emails && f.email.trim() ? f.email.trim() : null,
      service_id: `${this.role}-${this.kind}`,
      starts_at: this.slot!.starts_at,
      questions: 1,
      promise: t.promise,
      booking_for: f.who === 'other' ? 'other' : 'self',
      language: this.data.language,
      age_years: this.age!,
      ...(other ? { declaration: true as const, booker_name: f.you.trim(), ...(this.minor ? { guardian: true as const } : {}) } : {}),
      ...(note ? { notes: note } : {}),
    };
  }

  async confirm(): Promise<void> {
    if (this.busy || !this.slot || !this.complete()) return;
    this.notice = null;
    if (this.policy?.site.phone_code) { await this.askCode(); return; }
    await this.book(async () => ({ turnstile_token: await this.check!.token() }));
  }

  private async book(proof: () => Promise<Proof>, again = false): Promise<void> {
    this.busy = true;
    this.draw();
    let sent = false;
    try {
      if (!navigator.onLine) throw Object.assign(new Error(), { code: 'offline' });
      await this.engine.context();
      let pass: Proof;
      try { pass = await proof(); } catch { throw Object.assign(new Error(), { code: 'turnstile_unavailable' }); }
      sent = true;
      const { credential, receipt } = await this.engine.checkout(this.body(), pass);
      this.finish(credential, receipt, true);
    } catch (e) {
      this.check?.spent();
      const open = sent ? this.engine.inFlight() : null;
      if (open) {
        this.show('checking');
        await this.settle(open);
      } else if (meets(e).to === 'again' && !again) {
        this.busy = false;
        await this.engine.policy(true).catch(() => {});
        await this.book(proof, true);
        return;
      } else this.refused(e, sent);
    }
    this.busy = false;
    this.draw();
  }

  /** A refusal that is certain: nothing was booked. */
  private refused(e: unknown, sent: boolean): void {
    const m = meets(e);
    if (m.to === 'closed') { void this.engine.policy(true).catch(() => {}); this.show('closed'); return; }
    if (m.to === 'times') { void this.returnToTimes(m.why); return; }
    if (m.to === 'changed') { void this.changed(e as BookingError); return; }
    const word = !navigator.onLine ? 'errors.offline' : !sent && statusOf(e) === 0 ? 'errors.ours' : m.to === 'details' ? m.word : 'errors.other';
    this.notice = this.w(word);
    if (this.step !== 'details') void this.toDetails();
    this.draw();
  }

  private async toDetails(): Promise<void> {
    const deep = this.stack.length;
    while (this.stack.length > 1 && this.stack.at(-1) !== 'details') this.stack.pop();
    if (this.stack.at(-1) !== 'details') this.stack = [...this.stack.slice(0, 1), 'details'];
    this.show('details');
    await this.unwind(deep - this.stack.length);
  }
  /** Steps left behind leave the browser's history too, so its next Back goes where the visitor expects. */
  private async unwind(steps: number): Promise<void> {
    if (steps < 1) return;
    await new Promise<void>((done) => { this.returning = done; history.go(-steps); setTimeout(done, 500); });
    this.returning = null;
  }

  /** The time went: the same day again, everything typed kept, the nearest free times pointed out. */
  private async returnToTimes(why: 'taken' | 'gone' | 'option'): Promise<void> {
    const lost = this.slot?.starts_at ?? null;
    if (why === 'option') { await this.engine.policy(true).then((p) => { this.policy = p; }, () => {}); if (this.role && !this.can(this.kind)) this.kind = this.usual(this.role); }
    await this.loadTimes(true);
    /* no times behind the details (the doctor's next free time was taken): they take the details' own place */
    const at = Math.max(0, this.stack.includes('time') ? this.stack.lastIndexOf('time') : this.stack.indexOf('details'));
    await this.unwind(this.stack.length - 1 - at);
    this.stack = [...this.stack.slice(0, at), 'time'];
    this.direction = 'back';
    this.step = 'time';
    this.slot = null;
    this.notice = this.w(why === 'taken' ? 'time.taken' : why === 'gone' ? 'time.gone' : 'errors.option');
    const day = this.dayAnswer;
    this.near = lost && day ? nearest(day, lost) : [];
    if (!day?.slots.length) this.settleFrom(lost);
    this.draw();
  }
  private settleFrom(lost: string | null): void {
    const t = this.timesOf();
    if (!t || t === 'failed') return;
    const from = lost ? dayOf(lost) : this.today;
    this.day = (t.days.find((d) => d.date >= from && d.slots.length) ?? t.days.find((d) => d.slots.length))?.date ?? null;
  }

  private async changed(e: BookingError): Promise<void> {
    const before = this.fee();
    await this.engine.policy(true).then((p) => { this.policy = p; }, () => {});
    if (this.policy?.open && !this.can(this.kind)) { await this.returnToTimes('option'); return; }
    await this.loadTimes(true);
    const after = this.fee();
    this.notice = after && after !== before ? this.w('errors.fee', { fee: after }) : this.w('errors.changed');
    if (codeOf(e) === 'phone_code_required' && this.policy?.site.phone_code) this.notice = this.w('errors.notBooked');
    await this.toDetails();
  }

  /** The answer to a try was lost: ask the booking system what became of it, and say only what it says. */
  async settle(credential: Credential): Promise<void> {
    this.busy = true;
    for (let round = 0; round < 3; round += 1) {
      try {
        const r = await this.engine.status(credential);
        if (r.appointment_state === 'confirmed') { this.finish(credential, r, true); return; }
        if (r.appointment_state === 'cancelled' || r.appointment_state === 'expired') { this.engine.settle(credential); this.notBooked(); return; }
        break;
      } catch (e) {
        /* "not known here": nothing was booked under it. Asked twice, in case the first try is still arriving. */
        if (codeOf(e) === 'access_unavailable' && round > 0) { this.engine.settle(credential); this.notBooked(); return; }
        await wait(1200 * (round + 1));
      }
    }
    this.busy = false;
    this.show('unknown');
  }
  checkAgain(): void {
    const open = this.engine.inFlight();
    this.show('checking');
    if (open) void this.settle(open); else this.notBooked();
  }
  private notBooked(): void {
    this.busy = false;
    if (this.slot && this.form.name) { this.notice = this.w('errors.notBooked'); void this.toDetails(); }
    else this.show(this.policy && !this.policy.open ? 'closed' : this.stack[0]!);
  }

  private finish(credential: Credential, receipt: Receipt, fresh: boolean): void {
    visit.keep(credential);
    try { this.engine.settle(credential); } catch { /* another try's key: left for its own look-up */ }
    this.receipt = receipt;
    this.sentTo = this.emails && this.form.email.trim() ? this.form.email.trim() : null;
    this.told = !!this.form.name.trim();
    this.fresh = fresh && !still();
    this.role = (this.data.doctors.find((d) => d.role === receipt.resource_id)?.role ?? this.role);
    this.busy = false;
    this.have = false;
    this.direction = 'forward';
    this.step = 'booked';
    history.replaceState({ ...(history.state as object | null), bk: this.stack.length - 1 }, '', this.host.page ? this.data.paths.confirmed : undefined);
    this.draw();
  }
  /** "See it": the visit booked in this tab, drawn from the booking system. The name is not on it: it was never kept. */
  async seeBooked(): Promise<void> {
    const kept = visit.read();
    if (!kept) { this.have = false; this.draw(); return; }
    this.show('checking');
    try {
      this.form = { ...BLANK };
      this.finish(kept, await this.engine.status(kept), false);
    } catch (e) {
      if (codeOf(e) === 'access_unavailable') { visit.forget(); this.have = false; }
      else this.notice = this.w(navigator.onLine ? 'errors.ours' : 'errors.offline');
      this.show(this.stack[0]!);
    }
  }
  /** The visit's facts leave the screen; the form is empty again. */
  private clear(): void {
    this.receipt = null; this.sentTo = null; this.fresh = false; this.code = null;
    this.form = { ...BLANK }; this.checkup = null; this.wish = NO_WISH; this.given = ''; this.errors = {}; this.slot = null; this.day = null; this.notice = null; this.near = [];
  }
  /** Back from the slip: a new booking may start; the slip stays one tap away. */
  private restart(): void {
    this.clear();
    if (!this.host.page) { this.host.close(); return; }
    this.have = visit.read() !== null;
    this.stack = [this.role ? 'time' : 'doctor'];
    this.settleDay();
    this.direction = 'back';
    void this.loadTimes(true);
    this.show(this.stack[0]!);
  }

  /* ---------- the code, while the booking system asks for one ---------- */
  private async askCode(): Promise<void> {
    this.busy = true;
    this.draw();
    try {
      await this.engine.context();
      this.codes ??= phoneCode();
      const token = await this.check!.token();
      const sent = await this.codes.start({ phone: international(this.form.mobile), language: this.data.language, turnstile_token: token });
      this.code = { sentTo: this.form.mobile, resendAt: Date.parse(sent.resend_at), sendsLeft: sent.sends_left, error: null, busy: false, ready: true };
      this.busy = false;
      await this.forward('code');
    } catch (e) {
      this.busy = false;
      this.check?.spent();
      if (codeOf(e) === 'code_unavailable' || codeOf(e) === 'code_limit_reached') this.notice = this.w('code.unavailable');
      else this.refused(e, false);
      this.draw();
    }
  }
  async resendCode(): Promise<void> {
    if (!this.code || !this.codes) return;
    this.code = { ...this.code, busy: true, error: null };
    this.draw();
    try {
      const sent = await this.codes.resend();
      this.code = { ...this.code, resendAt: Date.parse(sent.resend_at), sendsLeft: sent.sends_left, busy: false };
    } catch (e) { this.code = { ...this.code, busy: false, error: codeWords(this, e) }; }
    this.draw();
  }
  async enterCode(digits: string): Promise<void> {
    if (!this.code || !this.codes || this.code.busy) return;
    this.code = { ...this.code, busy: true, error: null };
    this.draw();
    try {
      const { grant } = await this.codes.check(digits);
      this.code = { ...this.code, busy: false };
      await this.book(() => Promise.resolve({ phone_grant: grant }));
    } catch (e) {
      this.code = { ...this.code, busy: false, error: codeWords(this, e) };
      this.draw();
    }
  }

  /* ---------- leaving ---------- */
  /** Close, Escape, a press outside: asks once when something would be lost. True: it may close now. */
  leave(): boolean {
    if (this.busy) return false;
    if (this.asking || !this.dirty) { this.asking = false; return true; }
    this.asking = true;
    this.draw();
    return false;
  }
  stay(): void { this.asking = false; this.draw(); }
  /** "Leave": what was typed goes too. */
  drop(): void { this.asking = false; this.clear(); this.host.close(); }
}

/** What a refused code says; the same words serve "My booking". */
export function codeWords(f: { w(key: string, vars?: Record<string, string | number>): string }, e: unknown): string {
  const left = (e as BookingError).triesLeft;
  switch (codeOf(e)) {
    case 'code_wrong': return left === 1 ? f.w('code.wrongLast') : f.w('code.wrong', { n: left ?? 0 });
    case 'code_expired': return f.w('code.expired');
    case 'code_tries_used': return f.w('code.used');
    case 'code_sends_used': return f.w('code.limit');
    case 'code_limit_reached': case 'code_unavailable': return f.w('code.unavailable');
    case 'please_wait': case 'code_wait': return f.w('errors.many');
    default: return f.w('errors.ours');
  }
}
