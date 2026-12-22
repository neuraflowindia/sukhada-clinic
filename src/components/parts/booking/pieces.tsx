/* pieces.tsx — the small parts the booking screens share, in the site's own markup (finish.css, fields.css, chips.css). */
import type { ComponentChildren } from 'preact';
import spriteUrl from '../../../assets/icons/sprite.svg?url';
import type { BookingData } from './types.ts';

export function Ico({ name, cls }: { name: string; cls?: string }) {
  return <svg class={`ico${cls ? ` ${cls}` : ''}`} aria-hidden="true" focusable="false"><use href={`${spriteUrl}#i-${name}`} /></svg>;
}

export function Btn(props: {
  kind?: 'primary' | 'quiet'; label: string; icon?: string; type?: 'button' | 'submit'; form?: string; class?: string; href?: string;
  newTab?: boolean; busy?: boolean; onClick?: (e: MouseEvent) => void;
}) {
  const { kind = 'primary', label, icon, type = 'button', form, href, newTab, busy, onClick } = props;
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
    ? <a class={cls} href={href} onClick={onClick} {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}>{inner}</a>
    : <button class={cls} type={type} form={form} aria-busy={busy ? 'true' : undefined} onClick={onClick}>{inner}</button>;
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
type Speaker = { data: BookingData; w(key: string): string };
export function CallUs({ f, text }: { f: Speaker; text?: string | null }) {
  const { phone } = f.data;
  if (!phone || !['errors.many', 'errors.ours', 'errors.other', 'code.unavailable', 'code.limit'].some((key) => f.w(key) === text)) return null;
  return <a class="bk-link" href={phone.href}>{phone.label}</a>;
}

/** Call and WhatsApp: the way on whenever the booking itself cannot. */
export function Reach({ data, first = true }: { data: BookingData; first?: boolean }) {
  return (
    <div class="bk-reach">
      {data.phone && <Btn kind={first ? 'primary' : 'quiet'} icon="phone" label={data.phone.label} href={data.phone.href} />}
      {data.whatsapp && <Btn kind={first && !data.phone ? 'primary' : 'quiet'} icon="whatsapp" label={data.whatsapp.label} href={data.whatsapp.href} newTab />}
    </div>
  );
}
/** The same two in one line, after the words that say what for. */
export function ReachLine({ data, text }: { data: BookingData; text: string }) {
  return (
    <p class="bk-line">
      <span>{text}</span>
      {data.phone && <a class="bk-link" href={data.phone.href}><Ico name="phone" />{data.phone.label}</a>}
      {data.whatsapp && <a class="bk-link" href={data.whatsapp.href} target="_blank" rel="noopener"><Ico name="whatsapp" />{data.whatsapp.label}</a>}
    </p>
  );
}
