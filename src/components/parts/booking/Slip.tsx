/* Slip.tsx — the visit slip: the one object of a booking (plan §4, §13). It fills itself in as the visitor chooses, carries the
   booking number once booked, and is stamped. Two sizes of the same paper:
     Slip       the slim one on top of the steps (the panel, phones): its top part is there from the first step and never moves,
                the day and time stand in the part that opens
     PaperSlip  the clinic's own form, large, beside the steps on a laptop (/book, "My booking"): it comes in with the doctor
                already written on it, and its ruled lines wait for the time and the name
   Both print, and both are what "Save slip" draws as a picture (slip-picture.ts); the picture and the paper also say what to bring. */
import type { ComponentChildren } from 'preact';
import { useEffect, useId, useState } from 'preact/hooks';
import { bookingNumber, clock, dayOf, dayTitle } from '../../../lib/booking/format.ts';
import type { Receipt } from '../../../lib/booking/engine.ts';
import { Ico } from './pieces.tsx';
import type { BookingData, BookingDoctor } from './types.ts';

const isVideo = (r: Receipt | null | undefined): boolean => !!r && r.meeting_mode !== 'in_person';

interface Common {
  data: BookingData;
  today: string;
  /** "At the clinic · ₹700" */
  place?: ComponentChildren;
  /** at the end of the doctor's line: "Change" */
  action?: ComponentChildren;
  /** the chosen time (a filling slip) */
  at?: string | null;
  /** at the end of the time's line: "Change" */
  timeAction?: ComponentChildren;
  patient?: string;
  receipt?: Receipt | null;
  /** the stamp lands now */
  fresh?: boolean;
  /** no movement: opened complete */
  still?: boolean;
}
const state = (p: Common, when: string | null): string => {
  const cancelled = p.receipt?.appointment_state === 'cancelled';
  return `${when ? ' is-open' : ''}${p.receipt ? ' is-booked' : ''}${cancelled ? ' is-cancelled' : ''}${p.fresh ? ' is-fresh' : ''}${p.still ? ' is-still' : ''}`;
};

export function Slip(p: Common & { doctor: BookingDoctor; /** the choice between clinic and video, in place of the line that says where */ kinds?: ComponentChildren }) {
  const { data, doctor, today, place, kinds, action, at, timeAction, patient, receipt } = p;
  const w = data.w;
  const when = receipt?.starts_at ?? at ?? null;
  const cancelled = receipt?.appointment_state === 'cancelled';
  return (
    <section class={`sl${state(p, when)}`} data-role={doctor.role} data-video={isVideo(receipt) ? '1' : undefined} aria-label={w['booked.receipt']}>
      <div class="sl-top">
        <span class="sl-disc" aria-hidden="true"><Ico name={doctor.icon} /></span>
        <div class="sl-who">
          <p class="sl-name">{doctor.full}</p>
          {!kinds && <div class="sl-place">{place}</div>}
        </div>
        {action}
        {kinds && <div class="sl-kinds">{kinds}</div>}
      </div>
      {when && (
        <div class="sl-mid" key="mid">
          <div class="sl-when">
            <p class="sl-day">{dayTitle(dayOf(when), receipt ? '' : today, data.lang, w)}</p>
            <p class="sl-time t-num">{clock(when, data.lang)}</p>
            {timeAction}
          </div>
          {receipt?.location && <p class="sl-row"><Ico name="map-pin" /><span><b>{data.clinic.name}</b>{data.clinic.address}</span></p>}
          {patient && <p class="sl-row"><Ico name="user" /><span><span class="va-sr">{w['slip.patient']}: </span>{patient}</span></p>}
          {receipt && !cancelled && <Pay data={data} receipt={receipt} />}
        </div>
      )}
      {receipt && (
        <div class="sl-stub" key="stub">
          <p class="sl-stub-l">{w['slip.number']}</p>
          <p class="sl-stub-n t-num">{bookingNumber(receipt.booking_number)}</p>
          <Copy data={data} number={receipt.booking_number} />
        </div>
      )}
      {receipt && <Stamp data={data} flat={cancelled} />}
    </section>
  );
}

const Pay = ({ data, receipt }: { data: BookingData; receipt: Receipt }) =>
  <p class="sl-row sl-pay"><Ico name="rupee" /><span>{data.w[isVideo(receipt) ? 'slip.payVideo' : 'slip.pay']}</span></p>;

/** The booking number, ready to paste into a message. */
function Copy({ data, number }: { data: BookingData; number: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 2500); return () => clearTimeout(t); }, [done]);
  if (typeof navigator === 'undefined' || !navigator.clipboard) return null;
  return (
    <>
      <button class={`bk-text sl-copy${done ? ' is-done' : ''}`} type="button" aria-label={`${data.w['slip.copy']}: ${data.w['slip.number']}`} onClick={() => { navigator.clipboard.writeText(number).then(() => setDone(true), () => {}); }}>
        {done && <Ico name="check" />}{data.w[done ? 'slip.copied' : 'slip.copy']}
      </button>
      <span class="va-sr" role="status">{done && data.w['slip.copied']}</span>
    </>
  );
}

/** What to bring, as the saved picture says it: the gynaecologist asks for the scans, the physician for the readings. */
export function bringList(data: BookingData, role: BookingDoctor['role'] | undefined): string[] {
  return ['bring.reports', 'bring.medicines', role === 'gynaecologist' ? 'bring.scans' : 'bring.diary'].map((key) => data.w[key] ?? '');
}

export function PaperSlip(p: Common & { doctor?: BookingDoctor; /** a video visit is being filled in: nothing is brought anywhere */ video?: boolean }) {
  const { data, doctor, today, place, action, at, timeAction, patient, receipt } = p;
  const w = data.w;
  const when = receipt?.starts_at ?? at ?? null;
  const cancelled = receipt?.appointment_state === 'cancelled';
  const video = receipt ? isVideo(receipt) : !!p.video;
  return (
    <section class={`sl sl--paper${state(p, when)}`} data-role={doctor?.role} data-video={video ? '1' : undefined} aria-label={w['booked.receipt']}>
      <div class="sp">
        <header class="sp-head">
          <svg class="sp-mark" viewBox="0.2 5 20 20" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M10.2 22.8C5 19.6 2 16.1 2 12.1 2 9.3 4 7.2 6.6 7.2c1.6 0 2.9.8 3.6 2.1.7-1.3 2-2.1 3.6-2.1 2.6 0 4.6 2.1 4.6 4.9 0 4-3 7.5-8.2 10.7z" /><path d="M10.2 11.9v6.2M7.1 15h6.2" />
          </svg>
          <div><p class="sp-clinic">{data.clinic.name}</p><p class="sp-address">{video ? w['slip.byVideo'] : data.clinic.address}</p></div>
        </header>
        <div class="sp-lines">
          <div class="sp-line sp-line--doctor">
            <p class="sp-l">{w['slip.doctor']}</p>
            {doctor && <div class="sp-v" key={doctor.role}><p class="sl-name">{doctor.full}</p><div class="sl-place">{place}</div></div>}
            {action}
          </div>
          <div class="sp-line sp-line--when">
            <p class="sp-l">{w['slip.when']}</p>
            {when && (
              <div class="sp-v sl-when" key={when}>
                <p class="sl-day">{dayTitle(dayOf(when), receipt ? '' : today, data.lang, w)}</p>
                <p class="sl-time t-num">{clock(when, data.lang)}</p>
              </div>
            )}
            {timeAction}
          </div>
          {!(receipt && !patient) && (
            <div class="sp-line sp-line--patient">
              <p class="sp-l">{w['slip.patient']}</p>
              {patient && <p class="sp-v sp-name">{patient}</p>}
            </div>
          )}
          {receipt && (
            <div class="sp-line sp-line--number">
              <p class="sp-l sl-stub-l">{w['slip.number']}</p>
              <p class="sp-v sl-stub-n t-num">{bookingNumber(receipt.booking_number)}</p>
              <Copy data={data} number={receipt.booking_number} />
            </div>
          )}
          {receipt && !cancelled && <Pay data={data} receipt={receipt} />}
        </div>
      </div>
      {receipt && <Stamp data={data} flat={cancelled} />}
    </section>
  );
}

/** What stands round the stamp: the clinic and its town, once in Latin letters, twice in the shorter Devanagari; turned (in degrees)
    until the clinic's name stands over the top. */
export function ringText(clinic: { name: string; city: string }, lang: BookingData['lang']): { text: string; turn: number } {
  const letters = (s: string): number => [...s].filter((c) => !/\p{M}/u.test(c)).length;
  const once = `${clinic.name} · ${clinic.city} · `;
  const text = lang === 'hi' ? once.repeat(2) : once;
  return { text, turn: Math.round(180 - (180 * letters(clinic.name)) / letters(text)) };
}

/** The clinic's rubber stamp: its name round the ring; a tick and the word in the middle. */
export function Stamp({ data, flat }: { data: BookingData; /** a cancelled visit's: no tick */ flat?: boolean }) {
  const ring = useId();
  const around = ringText(data.clinic, data.lang);
  const word = data.w[flat ? 'slip.cancelled' : 'slip.booked'] ?? '';
  return (
    <svg class={`sl-stamp${flat ? ' is-flat' : ''}`} viewBox="0 0 140 140" aria-hidden="true" focusable="false">
      <circle cx="70" cy="70" r="67" class="sl-ring" />
      <circle cx="70" cy="70" r="46" class="sl-ring sl-ring--in" />
      <path id={ring} d="M70 121.5a51.5 51.5 0 1 1 .1 0" fill="none" />
      {/* the length is said twice: Firefox reads it from the text only, Safari from the path only */}
      <text class="sl-ringtext" transform={`rotate(${around.turn} 70 70)`} textLength="318" lengthAdjust="spacing"><textPath href={`#${ring}`} textLength="318" lengthAdjust="spacing">{around.text}</textPath></text>
      {!flat && <path d="M58 50l9.5 9.5 18-18.5" class="sl-tick" pathLength={1} />}
      <text x="70" y={flat ? 76 : 88} class={`sl-word${[...word].length > 6 ? ' is-long' : ''}`} text-anchor="middle">{word}</text>
    </svg>
  );
}
