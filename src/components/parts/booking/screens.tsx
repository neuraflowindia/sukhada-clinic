/* screens.tsx — what each step of a booking shows (plan §4 and §13); what it does is in flow.ts. */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { formatDate, formatTime, india, monthShort, weekdayShort } from '../../../lib/clock.ts';
import { dayGrid, type SessionGrid } from '../../../lib/booking/day-grid.ts';
import { addDays, clockAlone, dayOf, dayTitle, nextFree, showMobile, tenDigits, weekday } from '../../../lib/booking/format.ts';
import type { Flow, Form } from './flow.ts';
import { Btn, CallUs, Field, Ico, Msg, Notice, Reach, ReachLine, wired } from './pieces.tsx';
import { Slip } from './Slip.tsx';
import { calendarLink, printSlip, shareLink } from './keep.ts';
import type { BookingChip, BookingDoctor } from './types.ts';

type P = { f: Flow };

/* ================================================================ which doctor */
export function DoctorStep({ f }: P) {
  const { data } = f;
  const [help, setHelp] = useState(f.chip !== null);
  const chip = data.chips.find((c) => c.id === f.chip);
  const groups = data.doctors.map(({ role }) => ({ role, chips: data.chips.filter((c) => c.role === role) })).filter((g) => g.chips.length);
  return (
    <>
      <Notice f={f} text={f.notice} />
      <div class="bk-docs">
        {data.doctors.map((d) => <DoctorCard f={f} d={d} />)}
      </div>
      {data.chips.length > 0 && (
        <div class={`bk-help${help ? ' is-open' : ''}`}>
          <button class="bk-help-b" type="button" aria-expanded={help ? 'true' : 'false'} aria-controls="bk-help" onClick={() => setHelp(!help)}>
            <span>{f.w('doctor.notSure')}</span><Ico name="chevron-down" />
          </button>
          {help && (
            <div class="bk-help-in" id="bk-help">
              <p class="bk-label" id="bk-help-t">{f.w('doctor.helpTitle')}</p>
              {groups.map(({ role, chips }) => (
                <div class="bk-helps" role="group" aria-labelledby={groups.length > 1 ? `bk-help-${role}` : 'bk-help-t'}>
                  {groups.length > 1 && <p class="bk-helps-t" id={`bk-help-${role}`}>{f.w(role === 'physician' ? 'doctor.forAnyone' : 'doctor.forWomen')}</p>}
                  <div class="bk-chips">
                    {chips.map((c) => (
                      <button class="va-chip--press" type="button" aria-pressed={f.chip === c.id ? 'true' : 'false'} onClick={() => f.chooseChip(c.id)}>
                        <span class="va-chip-fx" aria-hidden="true" /><span class="va-chip-t">{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div class="bk-live" aria-live="polite">{chip && <Picked f={f} chip={chip} />}</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function DoctorCard({ f, d }: P & { d: BookingDoctor }) {
  const open = f.open(d.role);
  const free = f.firstFree(d.role);
  const fee = f.fee(f.usual(d.role), d.role);
  const inner = (
    <>
      <span class={`bk-art bk-art--${d.role}`} aria-hidden="true">
        <picture>
          <source type="image/avif" srcset={d.art.avif} sizes="150px" />
          <source type="image/webp" srcset={d.art.webp} sizes="150px" />
          <img src={d.art.src} width={d.art.w} height={d.art.h} alt="" decoding="async" />
        </picture>
      </span>
      <span class="bk-doc-t">
        <span class="bk-doc-h">
          <span class="sl-name">{d.full}</span>
          {open !== false && <span class="bk-doc-f t-num">{fee ?? <i class="bk-bar" aria-hidden="true" />}</span>}
        </span>
        <span class="bk-doc-r">{d.specialty}</span>
        <span class="bk-doc-r">{d.years}</span>
        {open !== false && (
          <span class="bk-doc-n">
            {free === undefined ? <i class="bk-bar" aria-hidden="true" /> : free === null ? f.w('doctor.none') : free === 'failed' ? f.w('time.failed') : f.w('doctor.next', { when: nextFree(free, f.today, f.data.lang, f.data.w) })}
          </span>
        )}
      </span>
    </>
  );
  if (open === false) {
    return (
      <div class="bk-doc is-off">
        {inner}
        {d.call && <Btn kind="quiet" icon={d.call.kind === 'call' ? 'phone' : 'whatsapp'} label={d.call.label} href={d.call.href} class="bk-doc-call" />}
      </div>
    );
  }
  return <button class="bk-doc" type="button" onClick={() => f.chooseDoctor(d.role)}>{inner}</button>;
}

function Picked({ f, chip }: P & { chip: BookingChip }) {
  const d = f.data.doctors.find((x) => x.role === chip.role);
  const call = f.data.emergency;
  /* the answer to a tapped word comes into view under the words */
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' }); }, [chip.id]);
  return (
    <div class="bk-picked" ref={box}>
      {chip.danger === 'first' && chip.dangerLine && (
        <div class="bk-danger">
          <p class="bk-danger-h"><Ico name="alert" />{f.data.w.dangerHead}</p>
          <p>{chip.dangerLine}</p>
          <Btn class="va-btn--urgent" icon="phone" label={call.label} href={call.href} />
        </div>
      )}
      {chip.danger === 'line' && chip.dangerLine && <p class="bk-dangerline"><Ico name="alert" /><span>{chip.dangerLine}</span></p>}
      {chip.note && <p class="bk-picked-t">{chip.note}</p>}
      {d && (f.open(d.role) !== false
        ? <Btn label={f.w('bookWith', { doctor: d.short })} onClick={() => f.chooseDoctor(d.role)} />
        : d.call && <Btn kind="quiet" icon={d.call.kind === 'call' ? 'phone' : 'whatsapp'} label={d.call.label} href={d.call.href} />)}
    </div>
  );
}

/* ================================================================ day and time */
export function TimeStep({ f }: P) {
  const { data } = f;
  const t = f.timesOf();
  const doctor = f.doctor;
  const shut = f.role && f.open(f.role) === false;
  if (shut && doctor) return <ClosedStep f={f} text={f.w('state.closedDoctor', { doctor: doctor.short })} />;
  if (f.failed || t === 'failed') {
    return (
      <div class="bk-state">
        <p class="bk-state-t">{f.w('time.failed')}</p>
        <Btn label={f.w('frame.retry')} onClick={() => void f.load(true)} />
        <Reach data={data} first={false} />
      </div>
    );
  }
  const days = t?.days ?? null;
  const none = days !== null && !days.some((d) => d.slots.length);
  if (none && doctor) {
    return (
      <div class="bk-state">
        <p class="bk-state-t">{f.w('time.noneTitle', { doctor: doctor.short })}</p>
        <p>{f.w('state.findTime')}</p>
        <Reach data={data} />
      </div>
    );
  }
  return (
    <>
      <Notice f={f} text={f.notice} />
      <Kinds f={f} />
      <Days f={f} />
      <Times f={f} />
      {f.slow && !f.policy && <div class="bk-slow"><p>{f.w('frame.still')}</p><Reach data={data} first={false} /></div>}
    </>
  );
}

function Days({ f }: P) {
  const { data } = f;
  const t = f.timesOf();
  const answer = t && t !== 'failed' ? t.days : null;
  const count = answer?.length ?? Math.max(7, f.policy?.site.horizon_days ?? 14);
  const dates = answer ? answer.map((d) => d.date) : Array.from({ length: count }, (_x, i) => addDays(f.today, i));
  const awayLines = away(f, dates);
  const emptyDay = f.empty && answer?.find((d) => d.date === f.empty);
  const line = emptyDay && f.doctor
    ? emptyDay.day === 'off' ? f.w('time.offOn', { doctor: f.doctor.short, date: formatDate(emptyDay.date, data.lang) }) : f.w('time.fullOn', { date: formatDate(emptyDay.date, data.lang) })
    : null;
  return (
    <div class="bk-days">
      <div class="bk-dow" aria-hidden="true">{dates.slice(0, 7).map((d) => <span>{weekdayShort(weekday(d), data.lang)}</span>)}</div>
      <div class="bk-dates" role="group" aria-label={f.w('time.days')}>
        {dates.map((date) => {
          const d = answer?.find((x) => x.date === date);
          const free = !!d?.slots.length;
          const num = Number(date.slice(8));
          const cls = `bk-day${!answer ? ' is-waiting' : free ? ' is-free' : ' is-none'}${date === f.today ? ' is-today' : ''}`;
          return (
            <button class={cls} type="button" disabled={!answer} aria-pressed={date === f.day ? 'true' : 'false'}
              aria-label={f.w(free || !answer ? 'time.freeDay' : 'time.noDay', { date: formatDate(date, data.lang) })} onClick={() => f.chooseDay(date)}>
              {num === 1 && <small>{monthShort(date, data.lang)}</small>}
              <span class="t-num">{num}</span>
            </button>
          );
        })}
      </div>
      <div class="bk-dayline" aria-live="polite">{line && <p>{line}</p>}</div>
      {awayLines.map((text) => <p class="bk-away">{text}</p>)}
    </div>
  );
}

/** "Dr. Meera is away from Monday 4 to Saturday 9 January." for what falls inside the days shown. */
function away(f: Flow, dates: string[]): string[] {
  const d = f.doctor;
  if (!d) return [];
  return (f.provider()?.away ?? []).flatMap((a) => {
    const from = dayOf(a.starts_at);
    const to = dayOf(Date.parse(a.ends_at) - 1);
    if (to < dates[0]! || from > dates.at(-1)!) return [];
    return [from === to
      ? f.w('time.awayDay', { doctor: d.short, date: formatDate(from, f.data.lang) })
      : f.w('time.away', { doctor: d.short, from: formatDate(from, f.data.lang, from.slice(0, 7) !== to.slice(0, 7)), to: formatDate(to, f.data.lang) })];
  });
}

function Times({ f }: P) {
  const { data } = f;
  const t = f.timesOf();
  const day = f.dayAnswer;
  if (!t || t === 'failed' || !day) {
    return (
      <div class="bk-times is-waiting" aria-hidden="true">
        <i class="bk-bar bk-bar--h" />
        <div class="bk-grid" style="--cols:3">{Array.from({ length: 12 }, () => <i class="bk-bar bk-bar--t" />)}</div>
      </div>
    );
  }
  const soonest = india(new Date(Date.now() + (f.provider()?.timing?.notice_minutes ?? f.policy?.site.notice_minutes ?? 0) * 60_000));
  const sessions = dayGrid(day, f.provider(), t.service.duration_minutes, { date: soonest.dateKey, minutes: soonest.minutes });
  return (
    <div class="bk-times" key={day.date}>
      <h3 class="bk-daytitle" id="bk-daytitle">{dayTitle(day.date, f.today, data.lang, data.w)}</h3>
      {sessions.map((s, i) => <Session f={f} s={s} day={day.date} id={`bk-s${i}`} />)}
    </div>
  );
}

function Session({ f, s, day, id }: P & { s: SessionGrid; day: string; id: string }) {
  return (
    <div class="bk-session" role="group" aria-labelledby={`bk-daytitle ${id}`}>
      <p class="bk-session-h" id={id}><Ico name={s.part === 'evening' ? 'moon' : 'sun'} />{f.w(`time.${s.part}`)}</p>
      {s.free ? (
        <div class="bk-grid" style={`--cols:${s.columns}`}>
          {s.cells.map((c) => c.slot ? (
            <button class={`bk-time${f.tapped === c.slot.starts_at ? ' is-tapped' : ''}${f.near.includes(c.slot.starts_at) ? ' is-near' : ''}`} type="button"
              aria-label={formatTime(c.minutes, f.data.lang)} data-at={c.slot.starts_at} onClick={() => void f.chooseTime(c.slot!)}>
              <span class="t-num">{clockAlone(c.minutes)}</span>
            </button>
          ) : (
            <span class="bk-time is-gone t-num" aria-hidden="true" key={`${day}-${c.minutes}`}>{clockAlone(c.minutes)}</span>
          ))}
        </div>
      ) : <p class="bk-session-n">{f.w('time.sessionNone')}</p>}
    </div>
  );
}

/** The slip's second line while a booking is made: where, and what it costs. */
export function Place({ f }: P) {
  const fee = f.fee();
  return <p>{f.w(f.kind === 'clinic' ? 'time.atClinic' : 'time.video')}{fee ? <> · <span class="t-num">{fee}</span></> : <i class="bk-bar bk-bar--fee" aria-hidden="true" />}</p>;
}
/** At the clinic or by video: asked only when a video visit can really be booked. */
function Kinds({ f }: P) {
  if (f.kinds.length < 2) return null;
  return (
    <div class="bk-kinds">
      <div class="va-seg bk-kind" role="group" aria-label={f.w('time.how')}>
        {f.kinds.map((k) => (
          <button class="va-seg-i" type="button" aria-pressed={f.kind === k ? 'true' : 'false'} onClick={() => f.chooseKind(k)}>
            <span class="va-seg-face" aria-hidden="true" /><span>{f.w(k === 'clinic' ? 'time.atClinic' : 'time.video')}</span><b class="t-num">{f.fee(k)}</b>
          </button>
        ))}
      </div>
      {f.kind === 'video' && <p class="bk-quiet">{f.w('time.videoNote')}</p>}
    </div>
  );
}

/* ================================================================ details */
export function DetailsStep({ f }: P) {
  const { data, form, errors } = f;
  const place = useRef<HTMLDivElement>(null);
  const other = form.who === 'other';
  const me = !other;
  useEffect(() => (place.current ? f.mountCheck(place.current) : undefined), []);
  const text = (field: 'name' | 'you' | 'email' | 'note' | 'mobile' | 'age') => ({
    value: form[field],
    onInput: (e: Event) => f.set({ [field]: (e.target as HTMLInputElement).value } as Partial<Form>),
    ...(field === 'note' ? {} : { onBlur: () => f.left(field) }),
  });
  const minorMe = me && f.minor && !f.tooYoung;
  const nameAge = (
    <div class="bk-pair">
      <Field id="bk-name" label={f.w('details.name')} required error={errors.name}>
        <input class="va-f-input" type="text" maxLength={100} autocapitalize="words" autocomplete={me ? 'name' : 'off'} enterkeyhint="next" required {...text('name')} {...wired('bk-name', 'name', errors.name)} />
      </Field>
      <Field id="bk-age" label={f.w('details.age')} required error={errors.age} suffix={f.w('details.years')} class="bk-f--age">
        <input class="va-f-input" type="text" inputMode="numeric" maxLength={3} autocomplete="off" enterkeyhint="next" required {...text('age')}
          onInput={(e) => f.set({ age: (e.target as HTMLInputElement).value.replace(/\D/g, '') })} {...wired('bk-age', 'age', errors.age)} aria-describedby="bk-age-msg bk-age-line" />
      </Field>
      <div class="bk-ageline" id="bk-age-line" aria-live="polite">
        {f.tooYoung && <p><Ico name="info" /><span>{f.tooYoung}</span></p>}
        {minorMe && <><p><Ico name="info" /><span>{f.w('details.minorMe', { adult: f.adultFrom })}</span></p>{f.forOther && <Btn kind="quiet" class="va-btn--sm" label={f.w('details.minorMeButton')} onClick={() => f.asGuardian()} />}</>}
      </div>
    </div>
  );
  const mobile = (
    <Field id="bk-mobile" label={f.w('details.mobile')} required error={errors.mobile} prefix="+91">
      <input class="va-f-input va-f-input--tel" type="tel" inputMode="tel" autocomplete="tel-national" enterkeyhint="next" maxLength={20} required {...text('mobile')}
        onBlur={() => { f.set({ mobile: showMobile(form.mobile) }); f.left('mobile'); }} {...wired('bk-mobile', 'mobile', errors.mobile)} />
    </Field>
  );
  return (
    <form class="bk-form" noValidate onSubmit={(e) => { e.preventDefault(); void f.confirm(); }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'checkbox' && next(e.target)) e.preventDefault(); }}>
      {f.forOther && (
        <fieldset class="bk-who">
          <legend>{f.w('details.who')}</legend>
          <div class="va-seg">
            {(['me', 'other'] as const).map((who) => (
              <button class="va-seg-i" type="button" aria-pressed={form.who === who ? 'true' : 'false'} onClick={() => f.setWho(who)}>
                <span class="va-seg-face" aria-hidden="true" /><span>{f.w(who === 'me' ? 'details.me' : 'details.someoneElse')}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {other && <h3 class="bk-group">{f.w('details.patient')}</h3>}
      {nameAge}
      {other && <h3 class="bk-group">{f.w('details.you')}</h3>}
      {other && (
        <Field id="bk-you" label={f.w('details.name')} required error={errors.you}>
          <input class="va-f-input" type="text" maxLength={100} autocapitalize="words" autocomplete="name" enterkeyhint="next" required {...text('you')} {...wired('bk-you', 'you', errors.you)} />
        </Field>
      )}
      {mobile}
      {f.emails && (
        <Field id="bk-email" label={f.w('details.email')} required={f.kind === 'video'} error={errors.email} hint={f.w(f.kind === 'video' ? 'details.emailVideo' : 'details.emailHint')}>
          <input class="va-f-input" type="email" inputMode="email" maxLength={254} autocomplete="email" enterkeyhint="next" required={f.kind === 'video'} {...text('email')} {...wired('bk-email', 'email', errors.email, true)} />
        </Field>
      )}
      {data.note && f.doctor && (
        <Field id="bk-note" label={f.w('details.note', { doctor: f.doctor.short })} hint={f.w('details.noteHint', { doctor: f.doctor.short })} class="bk-f--note">
          <textarea class="va-f-input" id="bk-note" rows={1} maxLength={1000} autocomplete="off" aria-describedby="bk-note-hint" {...text('note')} />
        </Field>
      )}
      {other && (
        <div class={`va-f bk-f${errors.agree ? ' is-error' : ''}`}>
          <label class="va-check">
            <input type="checkbox" checked={form.agree} onChange={(e) => f.set({ agree: (e.target as HTMLInputElement).checked })} {...wired('bk-agree', 'agree', errors.agree)} />
            <span>{f.w(f.minor ? 'details.guardian' : 'details.agree')}{'\u2060'}<span class="bk-star" aria-hidden="true">*</span></span>
          </label>
          <Msg id="bk-agree-msg" text={errors.agree} />
        </div>
      )}
      <div class="bk-check" ref={place} />
      <p class="bk-quiet">{f.w('details.privacy')} <a class="va-link" href={data.paths.privacy} target="_blank" rel="noopener">{data.w.privacy}</a></p>
      <div class="bk-foot">
        <Notice f={f} text={f.notice} />
        <p class="bk-pay"><Ico name="rupee" /><span>{f.w(f.kind === 'clinic' ? 'slip.pay' : 'details.payVideo')}</span></p>
        <Btn type="submit" class="bk-main" busy={f.busy} label={f.w(f.busy ? 'details.confirming' : 'details.confirm')} />
      </div>
    </form>
  );
}
/** The keyboard's "Next": the following field, or nothing after the last. */
function next(from: HTMLElement): boolean {
  const fields = [...(from.closest('form')?.querySelectorAll<HTMLElement>('.va-f-input') ?? [])];
  const to = fields[fields.indexOf(from) + 1];
  to?.focus();
  return !!to;
}

/* ================================================================ the code */
export function CodeForm(p: { f: { data: Flow['data']; w: Flow['w'] }; sentTo: string | null; code: { resendAt: number; error: string | null; busy: boolean; sendsLeft: number }; onCode(d: string): void; onResend(): void; onChange(): void; changeLabel: string; call?: boolean }) {
  const { f, code } = p;
  const [digits, setDigits] = useState('');
  const [now, setNow] = useState(Date.now());
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (code.error) setDigits(''); }, [code.error]);
  const left = Math.max(0, Math.ceil((code.resendAt - now) / 1000));
  return (
    <div class="bk-code">
      {p.sentTo && <p>{p.sentTo}</p>}
      <Field id="bk-code" label={f.w('code.label')} required error={code.error ?? undefined}>
        <input class="va-f-input t-num" ref={input} type="text" inputMode="numeric" autocomplete="one-time-code" maxLength={12} required value={digits} readOnly={code.busy}
          onInput={(e) => { const d = tenDigits((e.target as HTMLInputElement).value).slice(0, 6); setDigits(d); if (d.length === 6) p.onCode(d); }} {...wired('bk-code', 'code', code.error ?? undefined)} />
      </Field>
      {p.call !== false && <CallUs f={f} text={code.error} />}
      <div class="bk-code-more">
        {code.sendsLeft > 0 && (left > 0
          ? <span class="t-num">{f.w('code.resendIn', { time: `0:${String(left).padStart(2, '0')}` })}</span>
          : <button class="bk-text" type="button" onClick={p.onResend}>{f.w('code.resend')}</button>)}
        <button class="bk-text" type="button" onClick={p.onChange}>{p.changeLabel}</button>
      </div>
    </div>
  );
}
export function CodeStep({ f }: P) {
  const c = f.code;
  if (!c) return null;
  const d = tenDigits(c.sentTo);
  return (
    <>
      <CodeForm f={f} sentTo={f.w('code.sent', { toPhone: `+91 ${d.slice(0, 5)} ${d.slice(5)}` })} code={c} onCode={(x) => void f.enterCode(x)} onResend={() => void f.resendCode()} onChange={() => f.back()} changeLabel={f.w('code.changeNumber')} />
      <Notice f={f} text={f.notice} />
    </>
  );
}

/* ================================================================ booked */
export function BookedStep({ f }: P) {
  const { data } = f;
  const r = f.receipt;
  const doctor = f.doctor;
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = root.current; if (!el) return; const print = (): void => { printSlip(el, data); }; addEventListener('beforeprint', print); return () => removeEventListener('beforeprint', print); }, []);
  if (!r || !doctor) return null;
  const live = r.appointment_state === 'confirmed';
  const video = r.meeting_mode !== 'in_person';
  /* said only when it is certain: no address was given, or the clinic sends no email */
  const silent = f.told || (f.policy !== null && !f.emails);
  return (
    <div class="bk-booked" ref={root}>
      {live && <Keep f={f} receipt={r} />}
      {video && live && r.meet_url && <Btn icon="video" label={f.w('booked.videoOpen')} href={r.meet_url} newTab />}
      <div class="bk-after">
        {live && (video ? <p>{f.w(r.meet_url ? 'booked.videoPay' : 'booked.videoSoon')} {f.w('booked.videoReady')}</p> : <p><span class="bk-bring">{f.w('booked.bring')} </span>{f.w('booked.early')}</p>)}
        {live && (f.sentTo
          ? <p>{f.w('booked.sent', { toEmail: f.sentTo })} {f.w('booked.later')} <a class="va-link" href={data.paths.myBooking}>{data.w.myBooking}</a>{data.lang === 'hi' ? '।' : '.'}</p>
          : <p>{f.w('booked.keep')}{silent && ` ${f.w('booked.noMessage')}`}</p>)}
        <ReachLine data={data} text={f.w('booked.change')} />
      </div>
      <Btn class="bk-main" label={f.w('booked.done')} onClick={() => f.done()} />
    </div>
  );
}

/** What a visitor does with the slip: send it, put it in the calendar, find the way; laptops print it too. */
export function Keep({ f, receipt }: { f: { data: Flow['data']; w: Flow['w'] }; receipt: NonNullable<Flow['receipt']> }) {
  const { data } = f;
  const d = data.doctors.find((x) => x.role === receipt.resource_id);
  const cal = calendarLink(receipt, data);
  return (
    <div class="bk-keep">
      <Btn kind="quiet" icon="whatsapp" label={f.w('booked.share')} href={shareLink(receipt, data, d?.full ?? '')} newTab />
      <Btn kind="quiet" icon="calendar" label={f.w('booked.calendar')} href={cal.href} newTab={cal.newTab} onClick={cal.onClick} />
      {receipt.location && <Btn kind="quiet" icon="directions" label={f.w('booked.directions')} href={data.clinic.directions} newTab />}
      <Btn kind="quiet" class="bk-lap" icon="printer" label={f.w('booked.print')} onClick={(e) => { printSlip(e.currentTarget as HTMLElement, data); window.print(); }} />
    </div>
  );
}

/* ================================================================ closed, checking, unknown */
export function ClosedStep({ f, text }: P & { text?: string }) {
  return (
    <div class="bk-state">
      <p class="bk-state-t">{text ?? f.w('state.closed')}</p>
      <p>{f.w('state.findTime')}</p>
      <Reach data={f.data} />
    </div>
  );
}
export function CheckingStep({ f }: P) {
  return <div class="bk-state" role="status"><p class="bk-state-t">{f.w('state.checking')}</p><span class="vb-busy bk-wait" aria-hidden="true"><i /><i /><i /></span></div>;
}
export function UnknownStep({ f }: P) {
  return (
    <div class="bk-state" role="alert">
      <p class="bk-state-t">{f.w('state.unknown')}</p>
      <p>{f.w('state.unknownText')}</p>
      <Btn label={f.w('state.checkAgain')} onClick={() => f.checkAgain()} />
      <Reach data={f.data} first={false} />
    </div>
  );
}

/* ================================================================ the whole booking, without its frame */
const TITLE: Record<Flow['step'], string> = { doctor: 'doctor.title', time: 'time.title', details: 'details.title', code: 'code.title', booked: 'booked.title', closed: 'frame.title', checking: 'frame.title', unknown: 'frame.title' };
export const titleOf = (f: Flow): string => f.w(f.step === 'booked' && f.receipt?.appointment_state !== 'confirmed' ? 'my.next' : TITLE[f.step]);
export const counted = (f: Flow): boolean => ['doctor', 'time', 'details', 'code'].includes(f.step) && !f.failed;

export function Steps({ f }: P) {
  const d = f.doctor;
  const onSlip = d && ['time', 'details', 'code', 'booked'].includes(f.step) && !(f.step === 'time' && f.open(d.role) === false);
  return (
    <div class={`bk-steps is-${f.step} to-${f.direction}${f.leaving ? ' is-leaving' : ''}`}>
      {f.have && ['doctor', 'time'].includes(f.step) && (
        <p class="bk-have"><Ico name="check" /><span>{f.w('frame.have')}</span> <button class="bk-text" type="button" onClick={() => void f.seeBooked()}>{f.w('frame.see')}</button></p>
      )}
      {onSlip && (
        <Slip data={f.data} doctor={d} today={f.today} place={<Place f={f} />} fresh={f.fresh}
          at={f.step === 'details' || f.step === 'code' ? f.slot?.starts_at : null}
          patient={f.step === 'code' || f.step === 'booked' ? f.form.name.trim() || undefined : undefined}
          receipt={f.step === 'booked' ? f.receipt : null}
          action={f.step === 'time' && f.data.doctors.length > 1 ? <button class="bk-text" type="button" aria-label={f.w('time.changeDoctor')} onClick={() => f.changeDoctor()}>{f.w('time.change')}</button> : undefined}
          timeAction={f.step === 'details' ? <button class="bk-text" type="button" aria-label={f.w('time.changeTime')} onClick={() => f.back()}>{f.w('time.change')}</button> : undefined} />
      )}
      <div class="bk-step" key={f.step}>
        {f.step === 'doctor' && <DoctorStep f={f} />}
        {f.step === 'time' && <TimeStep f={f} />}
        {f.step === 'details' && <DetailsStep f={f} />}
        {f.step === 'code' && <CodeStep f={f} />}
        {f.step === 'booked' && <BookedStep f={f} />}
        {f.step === 'closed' && <ClosedStep f={f} />}
        {f.step === 'checking' && <CheckingStep f={f} />}
        {f.step === 'unknown' && <UnknownStep f={f} />}
      </div>
      {!['booked', 'checking', 'unknown'].includes(f.step) && <Ends f={f} />}
    </div>
  );
}
/** At the foot of every step: a person to ask; where the booking starts (or is closed), the emergency number first. */
function Ends({ f }: P) {
  const { emergency, whatsapp } = f.data;
  const start = f.depth === 0 || f.step === 'closed';
  /* a doctor who also sees patients by video, where the panel itself cannot book it */
  const video = f.step === 'time' && f.doctor?.video && !f.kinds.includes('video');
  const help = whatsapp && f.step !== 'closed';
  if (!start && !help) return null;
  return (
    <p class="bk-ends">
      {start && <a class="bk-sos" href={emergency.href}><Ico name="alert" /><span>{emergency.ask}</span></a>}
      {help && <a class={`va-link${video ? '' : ' bk-ask-us'}`} href={whatsapp.href} target="_blank" rel="noopener">{f.w(video ? 'frame.helpVideo' : 'frame.help')}</a>}
    </p>
  );
}
