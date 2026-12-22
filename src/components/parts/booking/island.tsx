/* island.tsx — the booking panel, step 1 "Who and which doctor" (site map §8; chunk 03 §4 last row; D-033: Preact).
   Imported by loader.ts on the visitor's first sign of intent, never at page load. Laptops: a 480 px side panel at the
   right, 16 px from the window's edges (the page stays in view behind a flat 42% dim: no blur, weight rule 4).
   Phones: a full-height sheet from the bottom (the action bar slides away while it is open).
   Step 1:
     - "Who is the visit for?" Me / Someone else (only while `booking.forOther` is on); for someone else: their name, age
       (in years) and how they are related; under 18, the parent's or guardian's consent tick;
     - "Which doctor?" Dr. Arjun / Dr. Meera as large rows (fee while `fees` is on); a doctor whose online booking is off
       shows "Call to book with …" instead; "Not sure? Help me choose" lists the finder's everyday words: choosing one
       chooses the leading doctor (and shows the danger line first where the finder has one);
     - a Book control that already chose the doctor ("Book with Dr. Meera") skips the doctor list (shown, with Change);
       one that is for someone else ("Book for your parent", data-book-for="other") opens with "Someone else" chosen.
   "Continue" checks the step and says plainly what is missing; the next steps arrive with chunk 04. The choices are
   kept for the visit (sessionStorage). Esc, the close button or a press on the dim area closes it; focus returns to
   the Book control that opened it. Every word comes from the page (BookingMount.astro); none is written here. */
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import spriteUrl from '../../../assets/icons/sprite.svg?url';
import type { BookingChip, BookingData, Role } from './types';

const data = JSON.parse(document.getElementById('bk-data')?.textContent ?? '{}') as BookingData;
const w = data.w;
const STORE = 'site.booking.step1';

interface State {
  who: 'me' | 'other' | null;
  name: string;
  age: string;
  relation: string;
  guardian: boolean;
  doctor: Role | null;
  chip: string | null;
}
const EMPTY: State = { who: data.forOther ? null : 'me', name: '', age: '', relation: '', guardian: false, doctor: null, chip: null };
function restore(): State {
  try {
    const raw = sessionStorage.getItem(STORE);
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<State>) };
  } catch { /* storage blocked: a fresh start */ }
  return { ...EMPTY };
}

/* ---------- small pieces in the site's own markup (finish.css, fields.css, chips.css) ---------- */
function Ico({ name, cls }: { name: string; cls?: string }) {
  return <svg class={`ico${cls ? ` ${cls}` : ''}`} aria-hidden="true" focusable="false"><use href={`${spriteUrl}#i-${name}`} /></svg>;
}
function Btn(props: { kind?: 'primary' | 'quiet'; label: string; icon?: string; iconEnd?: string; type?: 'button' | 'submit'; form?: string; class?: string; href?: string; onClick?: () => void }) {
  const { kind = 'primary', label, icon, iconEnd, type = 'button', form, href, onClick } = props;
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
      {iconEnd && <Ico name={iconEnd} cls="vb-end" />}
    </>
  );
  return href ? <a class={cls} href={href}>{inner}</a> : <button class={cls} type={type} form={form} onClick={onClick}>{inner}</button>;
}
function Msg({ id, text }: { id: string; text?: string }) {
  return <p class="va-f-msg" id={id} aria-live="polite">{text && <Ico name="alert" />}{text}</p>;
}
function Field(props: { id: string; label: string; error?: string; children: ComponentChildren; tail?: string }) {
  return (
    <div class={`va-f${props.error ? ' is-error' : ''}`}>
      <label for={props.id}>{props.label}</label>
      <div class="va-f-box">
        {props.children}
        {props.tail && <Ico name={props.tail} cls="va-f-tail" />}
        <Ico name="alert" cls="va-f-state va-f-state--err" />
      </div>
      <Msg id={`${props.id}-msg`} text={props.error} />
    </div>
  );
}

/* ---------- the panel ---------- */
type Errors = Partial<Record<'who' | 'name' | 'age' | 'relation' | 'guardian' | 'doctor', string>>;

function Panel({ api }: { api: { open?: (doctor: string | null, opener: HTMLElement | null, forOther?: boolean) => void } }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const [s, setS] = useState<State>(restore);
  const [errors, setErrors] = useState<Errors>({});
  const [locked, setLocked] = useState(false);
  const [help, setHelp] = useState(false);

  const set = (patch: Partial<State>): void => {
    setS((prev) => {
      const next = { ...prev, ...patch };
      try { sessionStorage.setItem(STORE, JSON.stringify(next)); } catch { /* the choice lasts while the panel is open */ }
      return next;
    });
    setErrors((e) => {
      const out = { ...e };
      for (const k of Object.keys(patch)) delete out[(k === 'chip' ? 'doctor' : k) as keyof Errors];
      return out;
    });
  };

  api.open = (doctor, _opener, forOther) => {
    const d = data.doctors.find((x) => x.role === doctor && x.bookable);
    if (d) { set({ doctor: d.role, chip: null }); setLocked(true); setHelp(false); }
    else { setLocked(false); }
    if (forOther && data.forOther) set({ who: 'other' });
    setErrors({});
    /* one panel at a time: the menu sheet or an open menu gives way to booking */
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((x) => { if (x !== dialog.current) x.close(); });
    const dlg = dialog.current;
    if (dlg && !dlg.open) {
      dlg.showModal();
      requestAnimationFrame(() => head.current?.focus());
    }
  };

  useEffect(() => {
    const dlg = dialog.current;
    if (!dlg || 'closedBy' in HTMLDialogElement.prototype) return;
    const onClick = (e: MouseEvent): void => { if (e.target === dlg) dlg.close(); };
    dlg.addEventListener('click', onClick);
    return () => dlg.removeEventListener('click', onClick);
  }, []);

  const age = s.age.trim() === '' ? null : Number(s.age);
  const minor = s.who === 'other' && age !== null && Number.isFinite(age) && age < 18;
  const chip: BookingChip | undefined = data.chips.find((c) => c.id === s.chip);
  const chosen = data.doctors.find((d) => d.role === s.doctor);

  const check = (e: Event): void => {
    e.preventDefault();
    const err: Errors = {};
    if (data.forOther && !s.who) err.who = w['errors.who'];
    if (s.who === 'other') {
      if (!s.name.trim()) err.name = w['errors.name'];
      if (age === null || !Number.isInteger(age) || age < 0 || age > 120) err.age = w['errors.age'];
      if (!s.relation) err.relation = w['errors.relation'];
      if (minor && !s.guardian) err.guardian = w['errors.guardian'];
    }
    if (!s.doctor) err.doctor = w['errors.doctor'];
    setErrors(err);
    const first = (['who', 'name', 'age', 'relation', 'guardian', 'doctor'] as const).find((k) => err[k]);
    if (first) {
      const target = dialog.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
      target?.focus();
    }
  };

  /* a chip chooses its leading doctor; if that doctor's online booking is off, nobody is chosen and the card says how to book */
  const pickChip = (c: BookingChip): void => {
    const d = data.doctors.find((x) => x.role === c.role);
    set({ chip: c.id, doctor: d?.bookable ? c.role : null });
  };
  const chipDoctor = chip ? data.doctors.find((x) => x.role === chip.role) : undefined;

  return (
    <dialog class="bk-dialog" ref={dialog} aria-labelledby="bk-h" {...({ closedby: 'any' } as Record<string, string>)}>
      <div class="bk-panel">
        <span class="bk-grab" aria-hidden="true" />
        <header class="bk-head">
          <div class="bk-titles">
            <h2 class="bk-title" id="bk-h" tabIndex={-1} ref={head}>{w.title}</h2>
            <p class="bk-step">{w.stepWho}</p>
          </div>
          <button class="bk-x" type="button" aria-label={w.close} onClick={() => dialog.current?.close()}><Ico name="close" /></button>
        </header>

        <form class="bk-body" id="bk-form" noValidate onSubmit={check}>
          {data.forOther && (
            <fieldset class={`va-f${errors.who ? ' is-error' : ''}`} aria-describedby="bk-who-msg">
              <legend>{w.whoFor}</legend>
              <div class="va-radios">
                <label class="va-radio">
                  <input type="radio" name="bk-who" value="me" checked={s.who === 'me'} onChange={() => set({ who: 'me' })} data-field="who" />
                  <Ico name="user" /><span>{w.me}</span>
                </label>
                <label class="va-radio">
                  <input type="radio" name="bk-who" value="other" checked={s.who === 'other'} onChange={() => set({ who: 'other' })} />
                  <Ico name="users" /><span>{w.someoneElse}</span>
                </label>
              </div>
              <Msg id="bk-who-msg" text={errors.who} />
            </fieldset>
          )}

          {s.who === 'other' && (
            <div class="bk-other">
              <Field id="bk-name" label={w.theirName} error={errors.name}>
                <input class="va-f-input" id="bk-name" type="text" autocomplete="off" value={s.name} onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} aria-describedby="bk-name-msg" aria-invalid={errors.name ? 'true' : undefined} data-field="name" />
              </Field>
              <Field id="bk-age" label={w.theirAge} error={errors.age}>
                <input class="va-f-input bk-age" id="bk-age" type="text" inputMode="numeric" maxLength={3} autocomplete="off" value={s.age} onInput={(e) => set({ age: (e.target as HTMLInputElement).value.replace(/\D/g, '') })} aria-describedby="bk-age-msg" aria-invalid={errors.age ? 'true' : undefined} data-field="age" />
              </Field>
              <Field id="bk-rel" label={w.relation} error={errors.relation} tail="chevron-down">
                <select class="va-f-input" id="bk-rel" value={s.relation} onChange={(e) => set({ relation: (e.target as HTMLSelectElement).value })} aria-describedby="bk-rel-msg" aria-invalid={errors.relation ? 'true' : undefined} data-field="relation">
                  <option value="" disabled>{w.relationChoose}</option>
                  {data.relations.map((r) => <option value={r.value}>{r.label}</option>)}
                </select>
              </Field>
              {minor && (
                <div class={`va-f bk-guardian${errors.guardian ? ' is-error' : ''}`}>
                  <p class="va-f-hint" id="bk-g-hint">{w.guardianHint}</p>
                  <label class="va-check">
                    <input type="checkbox" checked={s.guardian} onChange={(e) => set({ guardian: (e.target as HTMLInputElement).checked })} aria-describedby="bk-g-hint bk-g-msg" data-field="guardian" />
                    <span>{w.guardian}</span>
                  </label>
                  <Msg id="bk-g-msg" text={errors.guardian} />
                </div>
              )}
            </div>
          )}

          <fieldset class={`va-f bk-docs${errors.doctor ? ' is-error' : ''}`} aria-describedby="bk-doc-msg">
            <legend>{w.whichDoctor}</legend>
            {locked && chosen ? (
              <div class="bk-doc is-chosen">
                <span class="bk-doc-ico"><Ico name={chosen.icon} /></span>
                <span class="bk-doc-name">{chosen.full}</span>
                <span class="bk-doc-role">{chosen.specialty}{chosen.fee && <> · <span class="t-num">{chosen.fee}</span></>}</span>
                <button class="bk-change" type="button" onClick={() => setLocked(false)} data-field="doctor">{w.change}</button>
              </div>
            ) : (
              <div class="bk-doclist">
                {data.doctors.map((d, i) => d.bookable ? (
                  <label class={`bk-doc${s.doctor === d.role ? ' is-chosen' : ''}`}>
                    <input type="radio" name="bk-doctor" value={d.role} checked={s.doctor === d.role} onChange={() => set({ doctor: d.role, chip: null })} data-field={i === 0 ? 'doctor' : undefined} />
                    <span class="bk-doc-ico"><Ico name={d.icon} /></span>
                    <span class="bk-doc-name">{d.full}</span>
                    <span class="bk-doc-role">{d.specialty}</span>
                    {d.fee && <span class="bk-doc-fee t-num">{d.fee}</span>}
                  </label>
                ) : (
                  <div class="bk-doc is-off">
                    <span class="bk-doc-ico"><Ico name={d.icon} /></span>
                    <span class="bk-doc-name">{d.full}</span>
                    <span class="bk-doc-role">{d.specialty}</span>
                    {d.call && <a class="va-link bk-doc-call" href={d.call.href}>{d.call.label}</a>}
                  </div>
                ))}
                {data.chips.length > 0 && (
                  <button class={`bk-doc bk-help${help ? ' is-open' : ''}`} type="button" aria-expanded={help ? 'true' : 'false'} aria-controls="bk-helplist" onClick={() => setHelp(!help)}>
                    <span class="bk-doc-ico"><Ico name="search" /></span>
                    <span class="bk-doc-name">{w.notSure}</span>
                    <Ico name="chevron-down" cls="bk-help-chev" />
                  </button>
                )}
                {help && (
                  <div class="bk-helplist" id="bk-helplist">
                    <p class="bk-help-lead">{w.helpLead}</p>
                    <div class="bk-chips" role="group" aria-label={w.notSure}>
                      {data.chips.map((c) => (
                        <button class="va-chip--press" type="button" aria-pressed={s.chip === c.id ? 'true' : 'false'} onClick={() => pickChip(c)}>
                          <span class="va-chip-fx" aria-hidden="true" /><span class="va-chip-t">{c.label}</span>
                        </button>
                      ))}
                    </div>
                    <div class="bk-picked" aria-live="polite">
                      {chip && chip.danger === 'first' && chip.dangerLine && (
                        <div class="bk-danger">
                          <p class="bk-danger-h"><Ico name="alert" />{w.dangerHead}</p>
                          <p>{chip.dangerLine}</p>
                          <Btn kind="primary" class="va-btn--urgent bk-danger-call" icon="phone" label={data.emergency.label} href={data.emergency.href} />
                        </div>
                      )}
                      {chip && <p class="bk-picked-t"><Ico name="check" />{chip.picked}{chip.note && <> {chip.note}</>}</p>}
                      {chip && chipDoctor && !chipDoctor.bookable && chipDoctor.call && <a class="va-link bk-doc-call" href={chipDoctor.call.href}>{chipDoctor.call.label}</a>}
                      {chip && chip.danger === 'line' && chip.dangerLine && <p class="bk-dangerline"><Ico name="alert" />{chip.dangerLine}</p>}
                    </div>
                  </div>
                )}
              </div>
            )}
            <Msg id="bk-doc-msg" text={errors.doctor} />
          </fieldset>

          <p class="bk-small">
            {data.whatsapp && <><a class="va-link" href={data.whatsapp.href} target="_blank" rel="noopener">{data.whatsapp.label}</a><span aria-hidden="true"> · </span></>}
            <a class="bk-sos" href={data.emergency.href}>{w.notEmergency}</a>
          </p>
        </form>

        <footer class="bk-foot">
          {data.phone && <p class="bk-talk">{w.talk} <a class="va-link t-num" href={data.phone.href}>{data.phone.label}</a></p>}
          <Btn type="submit" form="bk-form" label={w.continue} iconEnd="arrow-right" class="bk-next" />
        </footer>
      </div>
    </dialog>
  );
}

const api: { open?: (doctor: string | null, opener: HTMLElement | null, forOther?: boolean) => void } = {};
const host = document.createElement('div');
host.className = 'bk-host';
document.body.appendChild(host);
render(<Panel api={api} />, host);

/** Opens the panel; `doctor` is the role a Book control already chose (or null), `forOther` chooses "Someone else". */
export function openBooking(doctor: string | null, opener: HTMLElement | null, forOther = false): void {
  api.open?.(doctor, opener, forOther);
}
