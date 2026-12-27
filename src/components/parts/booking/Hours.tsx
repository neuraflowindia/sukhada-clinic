/* Hours.tsx — a doctor's next seven days as a small calendar, for the moments when nothing can be booked online: a column for each
   day, a row for each sitting, a lid where the doctor is there. Drawn from the same model as the strip on "Our doctors"
   (practice/week-strip.ts); a press leads nowhere, so nothing here looks like a button. People who listen hear the week in one line. */
import { weeklyTimings } from '../../../lib/clock.ts';
import { bareDay } from '../../../lib/booking/format.ts';
import { buildStrip } from '../../practice/week-strip.ts';
import { clinicHours } from './phones.ts';
import type { BookingData, Role } from './types.ts';

export function Hours({ data, role }: { data: BookingData; role: Role }) {
  const site = clinicHours();
  const doctor = site?.input.doctors.find((d) => d.role === role);
  if (!site || !doctor) return null;
  const { days, rows } = buildStrip({ lang: data.lang, doctor, holidays: site.input.holidays, live: site.input.live, today: bareDay('time.today', data.w) }, site.now);
  return (
    <>
      <p class="va-sr">{weeklyTimings(doctor.sessions, data.lang)}</p>
      <div class={`bk-week bk-week--${role}`} aria-hidden="true">
        <i />{days.map((d) => <span class={d.today ? 'is-today' : undefined}><b>{d.name}</b><b>{d.letter}</b></span>)}
        {rows.map((r) => <><b class="bk-week-h t-num">{r.hours}</b>{r.lids.map((lid) => <i class={`is-${lid}`} />)}</>)}
      </div>
    </>
  );
}
