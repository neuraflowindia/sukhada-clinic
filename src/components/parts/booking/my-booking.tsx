/* my-booking.tsx — "My booking" (/my-booking; plan §4.8 and §13): the number, the code, the visits. The private link in a
   confirmation (#k=…) opens its visit at once.
   A code can be sent only where the practice's email or SMS is connected; until then the page says to call or WhatsApp.
   The booking system never says whether a number has visits, and never sends a name back: the slip here carries none.
   Nothing typed is stored. */
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDate } from '../../../lib/clock.ts';
import { codeLookup, createEngine, linkLookup, takeLinkToken, type Receipt, type VisitRow } from '../../../lib/booking/engine.ts';
import { codeOf } from '../../../lib/booking/errors.ts';
import { clock, dayOf, fill, international, isMobile, showMobile } from '../../../lib/booking/format.ts';
import { createCheck, type Check } from '../../../lib/booking/turnstile.ts';
import { codeWords } from './flow.ts';
import { printSlip } from './keep.ts';
import { Btn, Field, Ico, Notice, Reach, ReachLine, wired } from './pieces.tsx';
import { CodeForm, Keep } from './screens.tsx';
import { Slip } from './Slip.tsx';
import type { BookingData } from './types.ts';

/* the link's key leaves the address before any other script is asked for */
const token = takeLinkToken();

const card = document.querySelector<HTMLElement>('[data-my-booking]');

type View = 'loading' | 'cannot' | 'failed' | 'number' | 'code' | 'visits';
interface Code { channel: string; resendAt: number; sendsLeft: number; error: string | null; busy: boolean }
/** `byLink`: opened by the private link, so there is no number to change */
interface Found { rows: VisitRow[]; next: VisitRow | null; now: string; byLink?: boolean }
interface Ctx { data: BookingData; w(key: string, vars?: Record<string, string | number>): string }

function Visit({ c, receipt, fresh }: { c: Ctx; receipt: Receipt; fresh?: boolean }) {
  const doctor = c.data.doctors.find((d) => d.role === receipt.resource_id);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = root.current; if (!el) return; const p = (): void => { if (!document.querySelector('.bk-paper')) printSlip(el, c.data); }; addEventListener('beforeprint', p); return () => removeEventListener('beforeprint', p); }, []);
  if (!doctor) return null;
  const live = receipt.appointment_state === 'confirmed';
  const video = receipt.meeting_mode !== 'in_person';
  return (
    <div class="my-visit" ref={root}>
      <Slip data={c.data} doctor={doctor} today="" place={<p>{c.w(video ? 'time.video' : 'time.atClinic')}</p>} receipt={receipt} still={!fresh} />
      {live && Date.parse(receipt.ends_at) > Date.now() && <Keep f={c} receipt={receipt} />}
      {live && video && receipt.meet_url && <Btn icon="video" label={c.w('booked.videoOpen')} href={receipt.meet_url} newTab />}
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
  const place = useRef<HTMLDivElement>(null);
  const check = useRef<Check | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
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
  /** what "Try again" does */
  const retry = useRef(open);
  useEffect(() => { void open(); }, []);
  /* a new view starts at its top */
  useEffect(() => { if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' }); }, [view]);
  useEffect(() => {
    if (view === 'number' && place.current) {
      check.current = createCheck({ place: place.current, siteKey: data.turnstileKey, action: 'booking_lookup', language: data.lang === 'hi' ? 'hi' : 'en' });
      return () => { check.current?.remove(); check.current = null; };
    }
    if (view === 'visits') head.current?.focus({ preventScroll: true });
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
  const another = (): void => { lookup.reset(); setCode(null); setFound(null); setFirst(null); setNotice(null); setMobile(''); setView('number'); };

  if (view === 'loading') return <div class="bk-state" aria-busy="true"><i class="bk-bar bk-bar--h" /><i class="bk-bar bk-bar--t" /></div>;
  if (view === 'failed') return <div class="bk-state"><p class="bk-state-t">{c.w('errors.ours')}</p><Btn label={c.w('frame.retry')} onClick={again} /><Reach data={data} first={false} /></div>;
  if (view === 'cannot') return <div class="bk-state"><Notice f={c} text={notice} /><p class="bk-state-t">{c.w('my.cannot')}</p><Reach data={data} /></div>;
  if (view === 'number') {
    return (
      <form class="bk-form" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Notice f={c} text={notice} />
        <Field id="my-mobile" label={c.w('my.mobile')} required error={error} prefix="+91">
          <input class="va-f-input va-f-input--tel" type="tel" inputMode="tel" autocomplete="tel-national" enterkeyhint="send" maxLength={20} required value={mobile}
            onInput={(e) => { const v = (e.target as HTMLInputElement).value; setMobile(v); if (error && isMobile(v)) setError(undefined); }}
            onBlur={() => { if (mobile.trim()) { setMobile(showMobile(mobile)); setError(isMobile(mobile) ? undefined : c.w('errors.mobile')); } }} {...wired('my-mobile', 'mobile', error)} />
        </Field>
        <div class="bk-check" ref={place} />
        <Btn type="submit" class="bk-main" busy={busy} label={c.w(byEmail ? 'my.sendEmail' : 'my.send')} />
      </form>
    );
  }
  if (view === 'code' && code) {
    return (
      <div class="bk-form">
        <CodeForm f={c} sentTo={c.w(code.channel === 'sms' ? 'my.texted' : 'my.emailed')} code={code} onCode={(d) => void enter(d)} onResend={() => void resend()} onChange={another} changeLabel={c.w('my.another')} call={code.channel !== 'email'} />
        <Notice f={c} text={notice} />
        {code.channel === 'email' && <ReachLine data={data} text={c.w('my.noCode')} />}
      </div>
    );
  }
  const rest = (found?.rows ?? []).filter((r) => r !== found?.next);
  const ahead = (r: VisitRow): boolean => r.appointment_state === 'confirmed' && Date.parse(r.ends_at) > Date.parse(found!.now);
  const others = rest.filter(ahead);
  const earlier = rest.filter((r) => !ahead(r));
  const none = !first && !rest.length;
  return (
    <div class="bk-form">
      <h2 class="bk-title" tabIndex={-1} ref={head}>{c.w(none ? 'my.none' : first ? 'my.next' : 'my.earlier')}</h2>
      {first && <Visit c={c} receipt={first} fresh />}
      {others.length > 0 && <><h3 class="bk-group">{c.w('my.others')}</h3><ul class="my-rows">{others.map((r) => <Row key={r.request_id} c={c} row={r} open={() => { setNotice(null); return lookup.detail(r.request_id).then((d) => d.booking); }} failed={refuse} />)}</ul></>}
      <Notice f={c} text={notice} />
      {earlier.length > 0 && <>{first && <h3 class="bk-group">{c.w('my.earlier')}</h3>}<ul class="my-rows">{earlier.map((r) => <Row key={r.request_id} c={c} row={r} open={null} />)}</ul></>}
      {none ? <Reach data={data} first={false} /> : <ReachLine data={data} text={c.w('booked.change')} />}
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
