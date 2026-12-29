/* pieces.tsx — the small parts the booking screens share, in the site's own markup (finish.css, fields.css, chips.css). */
import type { ComponentChildren } from 'preact';
import spriteUrl from '../../../assets/icons/sprite.svg?url';
import { phonesOpen } from './phones.ts';
import type { BookingData, Role } from './types.ts';

/** A new step starts at its own top: brought back when its start has left the screen, or stands behind the page's header. */
export function toTop(card: HTMLElement): void {
  const px = (v: string): number => parseFloat(v) || 0;
  const place = px(getComputedStyle(card).scrollMarginTop) + px(getComputedStyle(document.documentElement).scrollPaddingTop);
  if (card.getBoundingClientRect().top < place - 1) card.scrollIntoView({ block: 'start', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' });
}

export function Ico({ name, cls }: { name: string; cls?: string }) {
  return <svg class={`ico${cls ? ` ${cls}` : ''}`} aria-hidden="true" focusable="false"><use href={`${spriteUrl}#i-${name}`} /></svg>;
}

export function Btn(props: {
  kind?: 'primary' | 'quiet'; label: string; icon?: string; type?: 'button' | 'submit'; form?: string; class?: string; href?: string;
  newTab?: boolean; busy?: boolean; onClick?: (e: MouseEvent) => void;
  /** for who hears the page: the label with what stands around the button */
  say?: string;
}) {
  const { kind = 'primary', label, icon, type = 'button', form, href, newTab, busy, onClick, say } = props;
  const quiet = kind === 'quiet';
  const cls = `va-btn${quiet ? ' va-btn--quiet' : ''}${props.class ? ` ${props.class}` : ''}`;
  const inner = (
    <>
      {quiet && <span class="vb-halo" aria-hidden="true"><i /></span>}
      <span class="vb-sh" aria-hidden="true"><i /><i /><i /></span>
      <span class="vb-fx" aria-hidden="true"><i class="vb-press" />{!quiet && <i class="vb-streak" />}</span>
      {quiet && <span class="vb-ring" aria-hidden="true"><i /></span>}
      {icon && <Ico name={icon} />}
      <span class="vb-label" data-text={label}>{label}</span>
      {busy && <span class="vb-busy" aria-hidden="true"><i /><i /><i /></span>}
    </>
  );
  return href
    ? <a class={cls} href={href} aria-label={say} onClick={onClick} {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>{inner}</a>
    : <button class={cls} type={type} form={form} aria-label={say} aria-busy={busy ? 'true' : undefined} onClick={onClick}>{inner}</button>;
}

/** One field: its label, its box, and its message only once there is one. */
export function Field(props: { id: string; label: string; required?: boolean; error?: string; hint?: string; class?: string; prefix?: string; suffix?: string; children: ComponentChildren }) {
  return (
    <div class={`va-f bk-f${props.error ? ' is-error' : ''}${props.class ? ` ${props.class}` : ''}`}>
      <label for={props.id}>{props.label}{props.required && <span class="bk-star" aria-hidden="true">*</span>}</label>
      <div class="va-f-box">
        {props.prefix && <span class="va-f-prefix" aria-hidden="true">{props.prefix}</span>}
        {props.children}
        {props.suffix && <span class="bk-suffix" aria-hidden="true">{props.suffix}</span>}
      </div>
      {props.hint && !props.error && <p class="va-f-hint" id={`${props.id}-hint`}>{props.hint}</p>}
      <Msg id={`${props.id}-msg`} text={props.error} />
    </div>
  );
}
export function Msg({ id, text }: { id: string; text?: string | null }) {
  return <p class={`va-f-msg bk-msg${text ? ' is-on' : ''}`} id={id} aria-live="polite">{text && <><Ico name="alert" /><span>{text}</span></>}</p>;
}
/** The attributes every field's control carries. */
export const wired = (id: string, field: string, error?: string, hint?: boolean) => ({
  id, 'data-bk-field': field, 'aria-invalid': error ? ('true' as const) : undefined,
  'aria-describedby': `${id}-msg${hint && !error ? ` ${id}-hint` : ''}`, 'aria-errormessage': error ? `${id}-msg` : undefined,
});

/** A line the visitor must read before going on; one that says "call us" carries the number to press. */
export function Notice({ f, text }: { f: Speaker; text: string | null }) {
  return <div class="bk-live" role="status">{text && <p class="bk-notice"><Ico name="alert" /><span>{text} <CallUs f={f} text={text} /></span></p>}</div>;
}
/** `role`: the doctor chosen so far */
export type Speaker = { data: BookingData; role?: Role | null; w(key: string): string };

export interface Ways { calls: Array<{ href: string; label: string }>; whatsapp: { href: string; label: string } | null }
/** How to reach the clinic. Each doctor has a number of their own: the chosen doctor's (or the only one's), else both, each under its name. */
export function waysTo(data: BookingData, role?: Role | null): Ways {
  const d = data.doctors.find((x) => x.role === role) ?? (data.doctors.length === 1 ? data.doctors[0] : undefined);
  if (d) return { calls: d.phone ? [{ href: d.phone.href, label: d.phone.label }] : [], whatsapp: d.whatsapp };
  return { calls: data.doctors.flatMap(({ phone }) => (phone ? [{ href: phone.href, label: phone.named }] : [])), whatsapp: data.whatsapp };
}
/** these words tell the visitor to call: the number stands right behind them */
export const saysCall = (f: Speaker, text?: string | null): boolean => waysTo(f.data, f.role).calls.length > 0 && ['errors.many', 'errors.ours', 'errors.other', 'code.unavailable', 'code.limit'].some((key) => f.w(key) === text);
export function CallUs({ f, text }: { f: Speaker; text?: string | null }) {
  if (!saysCall(f, text)) return null;
  return <>{waysTo(f.data, f.role).calls.map((c, i) => <>{i > 0 && ' '}<a class="bk-link" href={c.href}>{c.label}</a></>)}</>;
}

/** Call and WhatsApp: the way on whenever the booking itself cannot. The one that is answered now leads: the telephone in clinic
    hours, WhatsApp while the clinic is closed; the telephone then says when it is answered again. */
export function Reach({ data, role, first = true, whose }: { data: BookingData; role?: Role | null; first?: boolean; /** whose number this is, for who hears the page, where two stand side by side */ whose?: string }) {
  const { calls, whatsapp } = waysTo(data, role);
  const later = calls.length ? phonesOpen(data, role) : null;
  const chat = whatsapp && <Btn kind={first && (!calls.length || later) ? 'primary' : 'quiet'} icon="whatsapp" label={whatsapp.label} say={whose && `${whose}. ${whatsapp.label}`} href={whatsapp.href} newTab />;
  const call = calls.length > 0 && (
    <div class="bk-call">
      {calls.map((c) => <Btn kind={first && !(later && whatsapp) ? 'primary' : 'quiet'} icon="phone" label={c.label} say={whose && `${whose}. ${c.label}`} href={c.href} />)}
      {later && <p class="bk-later">{later}</p>}
    </div>
  );
  return <div class="bk-reach">{later ? <>{chat}{call}</> : <>{call}{chat}</>}</div>;
}
/** The same in one line, after the words that say what for; the one that is answered now first. */
export function ReachLine({ data, role, text }: { data: BookingData; role?: Role | null; text: string }) {
  const { calls, whatsapp } = waysTo(data, role);
  const call = calls.map((c) => <a class="bk-link" href={c.href}><Ico name="phone" />{c.label}</a>);
  const chat = whatsapp && <a class="bk-link" href={whatsapp.href} target="_blank" rel="noopener"><Ico name="whatsapp" />{whatsapp.label}</a>;
  return <p class="bk-line"><span>{text}</span>{phonesOpen(data, role) ? <>{chat}{call}</> : <>{call}{chat}</>}</p>;
}
