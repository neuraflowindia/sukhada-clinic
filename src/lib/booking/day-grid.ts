/* day-grid.ts — a day's visits as the clinic keeps them, so a time always stands in the same place (D-047).
   Each session of the doctor's hours is a fixed grid from its first visit to its last, parted at noon and at five; a row is one hour, a column always
   the same minutes past it. A time that is taken stays in its place, dimmed. Only whole rows that can no longer be
   booked today (passed, or closer than the clinic's notice) leave. */
import type { Day, Provider, Slot } from './engine.ts';
import { minutesOf, weekday } from './format.ts';

export interface Cell { minutes: number; slot: Slot | null }
export interface SessionGrid { part: 'morning' | 'afternoon' | 'evening'; columns: number; cells: Cell[]; free: boolean }

const minutes = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const partOf = (m: number): SessionGrid['part'] => (m < 12 * 60 ? 'morning' : m < 17 * 60 ? 'afternoon' : 'evening');

export function dayGrid(day: Day, provider: Provider | undefined, visitMinutes: number, soonest: { date: string; minutes: number }): SessionGrid[] {
  const free = new Map(day.slots.map((s) => [minutesOf(s.starts_at), s]));
  const known = [...free.keys(), ...day.taken.map(minutesOf)];
  const columns = 60 % visitMinutes === 0 && 60 / visitMinutes <= 4 ? Math.max(3, 60 / visitMinutes) : 3;
  const hours = (provider?.hours ?? []).filter((h) => (h.weekday + 1) % 7 === weekday(day.date)).sort((a, b) => minutes(a.start) - minutes(b.start));
  let sessions = hours.map((h) => {
    const out: number[] = [];
    for (let m = minutes(h.start); m + visitMinutes <= minutes(h.end); m += visitMinutes) out.push(m);
    return out;
  });
  /* a day with hours of its own (an extra session): its times as the booking system gave them */
  const planned = new Set(sessions.flat());
  if (known.some((m) => !planned.has(m))) sessions = [[...new Set(known)].sort((a, b) => a - b)];
  const today = day.date === soonest.date;
  /* hours that run on past noon stand under "Afternoon" from there */
  return sessions
    .flatMap((times) => (['morning', 'afternoon', 'evening'] as const).map((p) => times.filter((m) => partOf(m) === p)))
    .map((times): SessionGrid => {
      let cells = times.map((m): Cell => ({ minutes: m, slot: free.get(m) ?? null }));
      if (today) {
        const rows: Cell[][] = [];
        for (let i = 0; i < cells.length; i += columns) rows.push(cells.slice(i, i + columns));
        while (rows[0] && rows[0].every((c) => !c.slot && c.minutes < soonest.minutes)) rows.shift();
        cells = rows.flat();
      }
      return { part: partOf(times[0] ?? 0), columns, cells, free: cells.some((c) => c.slot) };
    })
    .filter((s) => s.cells.length > 0);
}

/** The free times on either side of one that has just gone, to be pointed out. */
export function nearest(day: Day, at: string): string[] {
  const t = Date.parse(at);
  const before = day.slots.filter((s) => Date.parse(s.starts_at) < t).at(-1);
  const after = day.slots.find((s) => Date.parse(s.starts_at) > t);
  return [before, after].flatMap((s) => (s ? [s.starts_at] : []));
}
