/* week-strip.ts — one doctor's week at a glance, on Our doctors: a small chart of seven days from today, a bar for every sitting. Its
   model and its markup, shared by the server and the browser so that the two always draw the same strip (as parts/week-calendar.ts does for
   the big calendar, from the same rules: lib/clock.ts, sittings after holidays and leave).
     buildStrip(input, now)    the days, and one row for each sitting the doctor holds in a usual week ("9:30 am–1:30 pm")
     renderStrip(input, now)   the strip's inner markup as one HTML string. Days that follow one another with the same sitting are one
                               bar (`to-next`, `to-prev`); today stands by itself. The sitting that is on now is green and says "Now",
                               one of today's that has ended is an empty outline
     stripKey(input, now)      what the strip shows, in short: the minute clock draws it again only when this changes
   The strip is a picture of the week: people who listen to the page have the same in one sentence beside it (week-line.ts). */
import { formatRangeShort, india, sessionsOn, weekdayShort, type ClockDoctor } from '../../lib/clock.ts';
import type { Holiday, Lang } from '../../lib/types.ts';

export interface StripInput {
  lang: Lang;
  doctor: ClockDoctor;
  holidays: Holiday[];
  /** the live clock (`openNow`): off → no day is marked as today, and no sitting is lit */
  live: boolean;
  /** "Today" */
  today: string;
  /** "Now", written in the sitting that is on */
  now: string;
  /** where a press on a day leads: this doctor's booking, on that day; null while booking is off */
  book: string | null;
}

export type Lid = 'on' | 'now' | 'over' | 'off';
export interface StripDay { dateKey: string; dow: number; today: boolean; name: string; letter: string }
export interface StripRow { from: number; to: number; hours: string; lids: Lid[] }
export interface StripModel { days: StripDay[]; rows: StripRow[] }

const DAY_MS = 86_400_000;
const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** a row's label names one part of the day, as the clinic's calendar does over its columns: "सुबह 9:30–1:30", not "सुबह 9:30 – दोपहर 1:30" */
const once = (hours: string): string => hours.replace(/\s*–\s*[^\d\s:–]+\s*(?=\d)/, '–');
/** a weekday in the least room, no two alike: "Tu" and "Th"; Hindi "मं" and "गु" */
const letterOf = (name: string, lang: Lang): string => (lang === 'hi' ? [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(name)][0]?.segment ?? '' : name.slice(0, 2));

export function buildStrip(input: Omit<StripInput, 'now' | 'book'>, now: Date): StripModel {
  const at = india(now);
  const base = Date.UTC(at.wall.getUTCFullYear(), at.wall.getUTCMonth(), at.wall.getUTCDate());
  const held = Array.from({ length: 7 }, (_, n) => {
    const wall = new Date(base + n * DAY_MS), dateKey = wall.toISOString().slice(0, 10), dow = wall.getUTCDay();
    return { dateKey, dow, sittings: sessionsOn(input.doctor, dateKey, dow, input.holidays) };
  });
  const days = held.map((d, n) => {
    const today = n === 0 && input.live, name = weekdayShort(d.dow, input.lang);
    return { dateKey: d.dateKey, dow: d.dow, today, name: today ? input.today : name, letter: letterOf(name, input.lang) };
  });
  /* a row for every sitting of a usual week, held in these seven days or not: a week with leave in it still says the hours */
  const hours = new Map(input.doctor.sessions.map((s) => [`${s.from}-${s.to}`, { from: minutes(s.from), to: minutes(s.to) }]));
  const rows = [...hours.values()].sort((a, b) => a.from - b.from || a.to - b.to).map((h) => ({
    ...h,
    hours: once(formatRangeShort(h.from, h.to, input.lang)),
    lids: held.map((d, n): Lid => {
      if (!d.sittings.some((s) => s.from === h.from && s.to === h.to)) return 'off';
      if (n > 0 || !input.live) return 'on';
      return h.to <= at.minutes ? 'over' : h.from <= at.minutes ? 'now' : 'on';
    }),
  }));
  return { days, rows };
}

export const stripKey = (input: StripInput, now: Date): string => {
  const m = buildStrip(input, now);
  return `${m.days[0]!.dateKey} ${m.rows.map((r) => r.lids.join('')).join(' ')}`;
};

export function renderStrip(input: StripInput, now: Date): string {
  const m = buildStrip(input, now);
  const hours = `<span class="ws-hours">${m.rows.map((r) => `<b>${esc(r.hours)}</b>`).join('')}</span>`;
  const days = m.days.map((d, n) => {
    const bookable = m.rows.some((r) => r.lids[n] === 'on' || r.lids[n] === 'now');
    const inner = `<span class="ws-name">${d.today ? esc(d.name) : `<span class="ws-long">${esc(d.name)}</span><span class="ws-short">${esc(d.letter)}</span>`}</span>`
      + m.rows.map((r) => {
        const lid = r.lids[n]!, joins = (k: number): boolean => lid === 'on' && !d.today && !m.days[k]?.today && r.lids[k] === 'on';
        return `<i class="ws-lid is-${lid}${joins(n - 1) ? ' to-prev' : ''}${joins(n + 1) ? ' to-next' : ''}">${lid === 'now' ? `<b>${esc(input.now)}</b>` : ''}</i>`;
      }).join('');
    const cls = `ws-day${d.today ? ' is-today' : ''}`;
    /* the same as the Book button below, one step shorter: a pointer's shortcut, so it is no stop for the keyboard */
    return input.book && bookable
      ? `<a class="${cls}" href="${esc(input.book)}" data-book-day="${d.dateKey}" tabindex="-1" draggable="false">${inner}</a>`
      : `<span class="${cls}">${inner}</span>`;
  }).join('');
  return `${hours}${days}`;
}
