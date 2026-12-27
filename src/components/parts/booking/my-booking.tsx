/* my-booking.tsx — "My booking" (/my-booking; plan §4.8 and §13): the number, the code, the visits. The private link in a
   confirmation (#k=…) opens its visit at once.
   A code can be sent only where the practice's email or SMS is connected; until then the page says to call or WhatsApp.
   The page says first what it needs: a code goes to the email given while booking; who gave none calls or writes on WhatsApp.
   The booking system never says whether a number has visits, and never sends a name back: the slip here carries none.
   A visit is changed and cancelled by the clinic itself (D-098): both buttons open its WhatsApp with the booking number written out.
   A found visit takes the place of the picture at the left on a laptop, as large as the slip on /book, with what can be done beside
   it; a phone shows the slim slip, so that the buttons are in reach. Nothing typed is stored. */
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDate } from '../../../lib/clock.ts';
import { codeLookup, createEngine, linkLookup, takeLinkToken, type Receipt, type VisitRow } from '../../../lib/booking/engine.ts';
import { codeOf } from '../../../lib/booking/errors.ts';
import { clock, dayOf, fill, international, isMobile, rupees, showMobile } from '../../../lib/booking/format.ts';
import { createCheck, type Check } from '../../../lib/booking/turnstile.ts';
import { codeWords } from './flow.ts';
import { askLink, bringKey, calendarLink, printSlip } from './keep.ts';
import { DeskScene } from './DoctorFrame.tsx';
import { Btn, Field, Ico, Notice, Reach, ReachLine, saysCall, toTop, wired } from './pieces.tsx';
import { CodeForm } from './screens.tsx';
import { PaperSlip, Slip } from './Slip.tsx';
import type { BookingData } from './types.ts';

/* the link's key leaves the address before any other script is asked for */
const token = takeLinkToken();

const card = document.querySelector<HTMLElement>('[data-my-booking]');
/* the page's own title, and the place at the left where a found visit lies on a laptop */
const title = document.querySelector<HTMLElement>('[data-my-title]');
const beside = document.querySelector<HTMLElement>('[data-my-slip]');
const room = matchMedia('(min-width: 961px)');

type View = 'loading' | 'cannot' | 'failed' | 'number' | 'code' | 'visits';
interface Code { channel: string; resendAt: number; sendsLeft: number; error: string | null; busy: boolean }
/** `byLink`: opened by the private link, so there is no number to change */
interface Found { rows: VisitRow[]; next: VisitRow | null; now: string; byLink?: boolean }
interface Ctx { data: BookingData; w(key: string, vars?: Record<string, string | number>): string }

const isLive = (r: Receipt): boolean => r.appointment_state === 'confirmed' && Date.parse(r.ends_at) > Date.now();

/** The slip of a found visit. The booking system sends the fee with it, never a name. */
function VisitSlip({ c, receipt, fresh, large }: { c: Ctx; receipt: Receipt; fresh?: boolean; large?: boolean }) {
  const doctor = c.data.doctors.find((d) => d.role === receipt.resource_id);
  if (!doctor) return null;
  const place = <p>{c.w(receipt.meeting_mode === 'in_person' ? 'time.atClinic' : 'time.video')}{receipt.amount_paise > 0 && <> · <span class="t-num">{rupees(receipt.amount_paise)}</span></>}</p>;
  const slip = { data: c.data, doctor, today: '', place, receipt, still: !fresh, fresh };
  return large ? <div class="bp-desk"><DeskScene d={doctor} /><PaperSlip {...slip} /></div> : <Slip {...slip} />;
}

/** A visit and what can be done with it; `aside`: its slip already lies large at the left. */
function Visit({ c, receipt, fresh, aside }: { c: Ctx; receipt: Receipt; fresh?: boolean; aside?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = root.current; if (!el) return; const p = (): void => { if (!document.querySelector('.bk-paper')) printSlip(el, c.data); }; addEventListener('beforeprint', p); return () => removeEventListener('beforeprint', p); }, []);
  const live = isLive(receipt);
  useEffect(() => { if (live) void import('./slip-picture.ts').then((m) => m.lettersReady({ data: c.data, receipt }), () => {}); }, []);
  const video = receipt.meeting_mode !== 'in_person';
  const cal = calendarLink(receipt, c.data);
  const change = askLink(receipt, c.data, 'my.askChange'), cancel = askLink(receipt, c.data, 'my.askCancel');
  /* the clinic itself changes and cancels a visit: the button shows where it leads */
  const where = c.data.whatsapp ? 'whatsapp' : 'phone';
  return (
    <div class="my-visit" ref={root}>
      {!aside && <VisitSlip c={c} receipt={receipt} fresh={fresh} />}
      {live && (
        <>
          <div class="my-do">
            {video && receipt.meet_url && <Btn icon="video" class="bk-main" label={c.w('booked.videoOpen')} href={receipt.meet_url} newTab />}
            {change && <Btn kind={video && receipt.meet_url ? 'quiet' : 'primary'} class={video && receipt.meet_url ? '' : 'bk-main'} icon={where} label={c.w('time.changeTime')} {...change} />}
            {receipt.location && <Btn kind="quiet" icon="directions" label={c.w('booked.directions')} href={c.data.clinic.directions} newTab />}
            {cancel && <Btn kind="quiet" icon={where} label={c.w('my.cancel')} {...cancel} />}
            <Btn kind="quiet" icon="calendar" label={c.w('booked.calendar')} href={cal.href} newTab={cal.newTab} onClick={cal.onClick} />
            <Btn kind="quiet" icon="report" label={c.w('booked.save')} onClick={() => void import('./slip-picture.ts').then((m) => m.saveSlip({ data: c.data, receipt }))} />
          </div>
          <p class="my-bring">{video ? c.w('booked.videoReady') : <>{!aside && `${c.w(bringKey(receipt.resource_id))} `}{c.w('booked.early')}</>}</p>
          {!video && <p class="my-bring">{c.w('booked.eat')}</p>}
        </>
      )}
    </div>
  );
}

function Row({ c, row, open, failed }: { c: Ctx; row: VisitRow; open: (() => Promise<Receipt | null>) | null; failed?: (e: unknown) => void }) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);
  const doctor = c.data.doctors.find((d) => d.role === row.resource_id);
  if (receipt) return <li><Visit c={c} receipt={receipt} /></li>;
  const text = (
    <span class="my-row-t">
      <b>{formatDate(dayOf(row.starts_at), c.data.lang)}, {clock(row.starts_at, c.data.lang)}</b>
      <span>{doctor?.full}{row.appointment_state === 'cancelled' && <> · {c.w('slip.cancelled')}</>}</span>
    </span>
  );
  if (!open) return <li class="my-row">{text}</li>;
  return <li><button class="my-row" type="button" aria-busy={busy ? 'true' : undefined} onClick={() => { if (busy) return; setBusy(true); open().then(setReceipt, failed).finally(() => setBusy(false)); }}>{text}<Ico name="chevron-down" /></button></li>;
}

function My({ data }: { data: BookingData }) {
  const c: Ctx = { data, w: (key, vars = {}) => fill(data.w[key] ?? '', vars) };
  const [view, setView] = useState<View>('loading');
  const [notice, setNotice] = useState<string | null>(null);
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<Code | null>(null);
  const [byEmail, setByEmail] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [first, setFirst] = useState<Receipt | null>(null);
  const [wide, setWide] = useState(!!beside && room.matches);
  const place = useRef<HTMLDivElement>(null);
  const check = useRef<Check | null>(null);
  const engine = useRef(createEngine(data.installation)).current;
  const lookup = useRef(codeLookup()).current;

  const open = async (): Promise<void> => {
    setView('loading');
    if (token) {
      try {
        const { booking } = await linkLookup().open(token);
        if (booking) { setFirst(booking); setFound({ rows: [], next: null, now: new Date().toISOString(), byLink: true }); setView('visits'); return; }
        setNotice(c.w('my.linkGone'));
      } catch (e) {
        if (codeOf(e) !== 'link_unavailable') { setView('failed'); return; }
        setNotice(c.w('my.linkGone'));
      }
    }
    try {
      const p = await engine.policy(true);
      setByEmail(!p.site.channels.booking_confirmation.includes('sms'));
      setView(p.site.lookup === 'code' && p.site.channels.booking_confirmation.length ? 'number' : 'cannot');
    } catch { setView('failed'); }
  };
  useEffect(() => { const fit = (): void => setWide(!!beside && room.matches); room.addEventListener('change', fit); return () => room.removeEventListener('change', fit); }, []);
  /** what "Try again" does */
  const retry = useRef(open);
  useEffect(() => { void open(); }, []);
  /* a new view starts at its top */
  useEffect(() => { const top = view === 'visits' ? title : card; if (top) toTop(top); }, [view]);
  /* `first` may also be a visit that is over or cancelled, opened by its private link */
  const coming = !!first && isLive(first);
  /* found, the page's own title says what lies below it */
  const shown = view === 'visits' ? first : null;
  useEffect(() => {
    if (!title || view !== 'visits') return undefined;
    const own = [...title.childNodes];
    title.textContent = c.w(!first ? 'my.none' : coming ? 'my.next' : 'booked.receipt');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    return () => { title.replaceChildren(...own); };
  }, [view]);
  useEffect(() => { if (beside) render(shown && wide ? <VisitSlip c={c} receipt={shown} fresh large /> : null, beside); }, [shown, wide]);
  useEffect(() => {
    if (view === 'number' && place.current) {
      check.current = createCheck({ place: place.current, siteKey: data.turnstileKey, action: 'booking_lookup', language: data.lang === 'hi' ? 'hi' : 'en' });
      return () => { check.current?.remove(); check.current = null; };
    }
    return undefined;
  }, [view]);

  const refuse = (e: unknown): void => {
    const what = codeOf(e);
    if (what === 'lookup_unavailable') { setView('cannot'); return; }
    if (what === 'lookup_expired') { lookup.reset(); setCode(null); setNotice(c.w('my.expired')); setView('number'); return; }
    if (['please_wait', 'code_wait', 'code_sends_used', 'code_limit_reached'].includes(what)) setNotice(c.w('errors.many'));
    else setNotice(c.w(navigator.onLine ? 'errors.ours' : 'errors.offline'));
  };
  const send = async (): Promise<void> => {
    if (busy) return;
    if (!isMobile(mobile)) { setError(c.w('errors.mobile')); document.getElementById('my-mobile')?.focus(); return; }
    setBusy(true);
    setNotice(null);
    try {
      await engine.context();
      const sent = await lookup.start({ phone: international(mobile), language: data.language, turnstile_token: await check.current!.token() });
      setCode({ channel: sent.channel ?? 'email', resendAt: Date.parse(sent.resend_at), sendsLeft: sent.sends_left, error: null, busy: false });
      setView('code');
    } catch (e) { check.current?.spent(); refuse(e); }
    setBusy(false);
  };
  /** The visits of a number whose code was right. That stays proven for a while: a failed answer is asked for again, not the code. */
  const list = async (): Promise<void> => {
    try {
      const all = await lookup.list();
      const rows = all.items.filter((r) => r.appointment_state === 'confirmed' || r.appointment_state === 'cancelled');
      const next = rows.find((r) => r.appointment_state === 'confirmed' && Date.parse(r.ends_at) > Date.parse(all.server_now)) ?? null;
      setFirst(next ? (await lookup.detail(next.request_id)).booking : null);
      setFound({ rows, next, now: all.server_now });
      setView('visits');
    } catch (e) {
      if (codeOf(e) === 'lookup_expired') { refuse(e); return; }
      retry.current = list;
      setView('failed');
    }
  };
  const enter = async (digits: string): Promise<void> => {
    if (!code || code.busy) return;
    setCode({ ...code, busy: true, error: null });
    try { await lookup.check(digits); } catch (e) { setCode({ ...code, busy: false, error: codeWords(c, e) }); return; }
    await list();
  };
  const again = (): void => { setView('loading'); void retry.current(); };
  const resend = async (): Promise<void> => {
    if (!code || code.busy) return;
    setCode({ ...code, busy: true, error: null });
    try { const s = await lookup.resend(); setCode({ ...code, resendAt: Date.parse(s.resend_at), sendsLeft: s.sends_left, busy: false, error: null }); }
    catch (e) { setCode({ ...code, busy: false, error: codeWords(c, e) }); }
  };
  /** Back to the number: as it was typed, to put one digit right; or an empty field for another visit. */
  const change = (): void => { lookup.reset(); setCode(null); setNotice(null); setView('number'); };
  const another = (): void => { setFound(null); setFirst(null); setMobile(''); change(); };

  if (view === 'loading') return <div class="bk-state" aria-busy="true"><i class="bk-bar bk-bar--h" /><i class="bk-bar bk-bar--t" /></div>;
  if (view === 'failed') return <div class="bk-state"><p class="bk-state-t">{c.w('errors.ours')}</p><Btn label={c.w('frame.retry')} onClick={again} /><Reach data={data} first={false} /></div>;
  if (view === 'cannot') return <div class="bk-state"><Notice f={c} text={notice} /><p class="bk-state-t">{c.w('my.cannot')}</p><Reach data={data} /></div>;
  if (view === 'number') {
    return (
      <form class="bk-form" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Notice f={c} text={notice} />
        <p class="my-need">{c.w(byEmail ? 'my.need' : 'my.needSms')}</p>
        <Field id="my-mobile" label={c.w('my.mobile')} required error={error} prefix="+91">
          <input class="va-f-input va-f-input--tel" type="tel" inputMode="tel" autocomplete="tel-national" enterkeyhint="send" maxLength={20} required value={mobile}
            onInput={(e) => { const v = (e.target as HTMLInputElement).value; setMobile(v); if (error && isMobile(v)) setError(undefined); }}
            onBlur={() => { if (mobile.trim()) { setMobile(showMobile(mobile)); setError(isMobile(mobile) ? undefined : c.w('errors.mobile')); } }} {...wired('my-mobile', 'mobile', error)} />
        </Field>
        <div class="bk-check" ref={place} />
        <Btn type="submit" class="bk-main" busy={busy} label={c.w(byEmail ? 'my.sendEmail' : 'my.send')} />
        {byEmail && !saysCall(c, notice) && <ReachLine data={data} text={c.w('my.noEmail')} />}
      </form>
    );
  }
  if (view === 'code' && code) {
    return (
      <div class="bk-form">
        <CodeForm f={c} sentTo={c.w(code.channel === 'sms' ? 'my.texted' : 'my.emailed', { toPhone: `+91\u00A0${showMobile(mobile).replace(' ', '\u00A0')}` })} code={code} onCode={(d) => void enter(d)} onResend={() => void resend()} onChange={change} changeLabel={c.w('code.changeNumber')} call={code.channel !== 'email'} />
        <Notice f={c} text={notice} />
        {code.channel === 'email' && <ReachLine data={data} text={c.w('my.noCode')} />}
      </div>
    );
  }
  const rest = (found?.rows ?? []).filter((r) => r !== found?.next);
  const ahead = (r: VisitRow): boolean => r.appointment_state === 'confirmed' && Date.parse(r.ends_at) > Date.parse(found!.now);
  const others = rest.filter(ahead);
  const earlier = rest.filter((r) => !ahead(r));
  return (
    <div class="bk-form">
      {first && <Visit c={c} receipt={first} fresh aside={wide} />}
      {!coming && <Btn class="bk-main" label={c.w('frame.title')} href={data.paths.book} />}
      {!first && <Reach data={data} first={false} />}
      {others.length > 0 && <><h2 class="bk-group">{c.w('my.others')}</h2><ul class="my-rows">{others.map((r) => <Row key={r.request_id} c={c} row={r} open={() => { setNotice(null); return lookup.detail(r.request_id).then((d) => d.booking); }} failed={refuse} />)}</ul></>}
      <Notice f={c} text={notice} />
      {earlier.length > 0 && <><h2 class="bk-group">{c.w('my.earlier')}</h2><ul class="my-rows">{earlier.map((r) => <Row key={r.request_id} c={c} row={r} open={null} />)}</ul></>}
      {!found?.byLink && <button class="bk-text my-another" type="button" onClick={another}>{c.w('my.another')}</button>}
    </div>
  );
}

const source = document.getElementById('booking-data');
if (card && source) {
  const data = JSON.parse(source.textContent ?? '') as BookingData;
  card.textContent = '';
  render(<My data={data} />, card);
}
