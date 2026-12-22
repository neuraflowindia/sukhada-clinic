/* Slip.tsx — the visit slip: the one object of a booking (plan §4, §13). A porcelain slip with a torn-off top and stub; the
   notches stand where it tears. Its top part (doctor, place, fee) is there from the first step and never moves; the day
   and time stand in the part that opens; booked, the stub carries the booking number and the slip is stamped.
   The same slip prints and opens "My booking". */
import type { ComponentChildren } from 'preact';
import { bookingNumber, clock, dayOf, dayTitle } from '../../../lib/booking/format.ts';
import type { Receipt } from '../../../lib/booking/engine.ts';
import { Ico } from './pieces.tsx';
import type { BookingData, BookingDoctor } from './types.ts';

interface Props {
  data: BookingData;
  doctor: BookingDoctor;
  today: string;
  /** "At the clinic · ₹700", or the choice between clinic and video */
  place: ComponentChildren;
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
  /** the heading level of the day and time in "My booking" */
  id?: string;
}

export function Slip({ data, doctor, today, place, action, at, timeAction, patient, receipt, fresh, still, id }: Props) {
  const w = data.w;
  const when = receipt?.starts_at ?? at ?? null;
  const cancelled = receipt?.appointment_state === 'cancelled';
  return (
    <section class={`sl${when ? ' is-open' : ''}${receipt ? ' is-booked' : ''}${cancelled ? ' is-cancelled' : ''}${fresh ? ' is-fresh' : ''}${still ? ' is-still' : ''}`} id={id} data-video={receipt && receipt.meeting_mode !== 'in_person' ? '1' : undefined} aria-label={w['booked.receipt']}>
      <div class="sl-top">
        <span class="sl-disc" aria-hidden="true"><Ico name={doctor.icon} /></span>
        <div class="sl-who">
          <p class="sl-name">{doctor.full}</p>
          <div class="sl-place">{place}</div>
        </div>
        {action}
      </div>
      {when && (
        <div class="sl-mid" key="mid">
          <div class="sl-when">
            <p class="sl-day">{receipt ? dayTitle(dayOf(when), '', data.lang, w) : dayTitle(dayOf(when), today, data.lang, w)}</p>
            <p class="sl-time t-num">{clock(when, data.lang)}</p>
            {timeAction}
          </div>
          {receipt?.location && <p class="sl-row"><Ico name="map-pin" /><span><b>{data.clinic.name}</b>{data.clinic.address}</span></p>}
          {patient && <p class="sl-row"><Ico name="user" /><span><span class="va-sr">{w['slip.patient']}: </span>{patient}</span></p>}
          {receipt && !cancelled && <p class="sl-row"><Ico name="rupee" /><span>{w[receipt.meeting_mode === 'in_person' ? 'slip.pay' : 'slip.payVideo']}</span></p>}
        </div>
      )}
      {receipt && (
        <div class="sl-stub" key="stub">
          <p class="sl-stub-l">{w['slip.number']}</p>
          <p class="sl-stub-n t-num">{bookingNumber(receipt.booking_number)}</p>
        </div>
      )}
      {receipt && <Stamp word={w[cancelled ? 'slip.cancelled' : 'slip.booked'] ?? ''} flat={cancelled} />}
    </section>
  );
}

/** The clinic's rubber stamp: a double ring, the word, a small tick above it. */
function Stamp({ word, flat }: { word: string; flat: boolean }) {
  const long = [...word].length > 6;
  return (
    <svg class={`sl-stamp${flat ? ' is-flat' : ''}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="46.5" class="sl-ring" />
      {!flat && <circle cx="50" cy="50" r="40.5" class="sl-ring sl-ring--in" />}
      {!flat && <path d="M40 27.5l7 7 13.5-14" class="sl-tick" pathLength={1} />}
      <text x="50" y={flat ? 56 : 60} class={`sl-word${long ? ' is-long' : ''}`} text-anchor="middle">{word}</text>
      {!flat && <path d="M34 71h32" class="sl-line" />}
    </svg>
  );
}
