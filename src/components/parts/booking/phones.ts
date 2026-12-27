/* phones.ts — is anybody at the clinic's telephone now? The site's own clock knows (lib/clock.ts, from the hours every page
   carries for its "Open now" line): while the clinic is closed, WhatsApp leads and the telephone says when it is answered again. */
import { formatDate, fromIndiaLocal, india, sessionsOn, spokenTime, type ClockInput } from '../../../lib/clock.ts';
import { addDays, fill, weekday } from '../../../lib/booking/format.ts';
import type { BookingData } from './types.ts';

interface Payload { input: ClockInput; fixedAt?: string }

/** The clinic's hours as this page carries them, and the moment they are read at; null where it has none. */
export function clinicHours(): { input: ClockInput; now: Date } | null {
  try {
    const found = JSON.parse(document.querySelector('script[data-clock-input]')?.textContent ?? 'null') as Payload | null;
    return found?.input ? { input: found.input, now: found.fixedAt ? fromIndiaLocal(found.fixedAt) : new Date() } : null;
  } catch { return null; }
}

/** "Phones open 9:30 am tomorrow", or null while they are answered (and when that is not known). */
export function phonesOpen(data: BookingData): string | null {
  const h = clinicHours();
  /* the site does not say whether the clinic is open (`openNow` off): nor does this */
  if (!h?.input.live) return null;
  const now = india(h.now);
  for (let n = 0; n <= 60; n += 1) {
    const date = addDays(now.dateKey, n);
    const sessions = h.input.doctors.flatMap((d) => sessionsOn(d, date, weekday(date), h.input.holidays));
    if (n === 0 && sessions.some((s) => now.minutes >= s.from && now.minutes < s.to)) return null;
    const next = sessions.map((s) => s.from).filter((from) => n > 0 || from > now.minutes).sort((a, b) => a - b)[0];
    if (next === undefined) continue;
    const word = data.w[n === 0 ? 'state.phonesToday' : n === 1 ? 'state.phonesTomorrow' : 'state.phonesOn'] ?? '';
    return fill(word, { time: spokenTime(next, data.lang), date: formatDate(date, data.lang) });
  }
  return null;
}
