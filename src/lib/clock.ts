/* clock.ts — India time, each doctor's open-now line, the closed wording, holiday notices and leave.
   Pure and dependency-free: the same module runs on the server (the first paint) and in the browser
   (src/lib/clock-client.ts recomputes it each minute), so a cached page never shows a stale "Open now".
   India has one time zone and no daylight saving: India time = UTC + 5:30. */

import type { DateRange, Holiday, Lang, Role, Session } from './types.ts';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 86_400_000;

/** The words the clock needs, already in the page's language (from the word list, `status.*` and friends). */
export interface ClockTemplates {
  openNow: string;
  closedNow: string;
  /** both doctors are in till the same time: "till 1:30 pm" */
  bothTill: string;
  doctorTill: string;
  doctorFrom: string;
  doctorAway: string;
  opensToday: string;
  opensTomorrow: string;
  opensOn: string;
  /** a doctor's own words: a clinic "opens", a doctor is here "from" and "till" ("here till {time}", "today from {time}",
      "tomorrow from {time}", "{day} from {time}", "away today") */
  hereTill: string;
  hereToday: string;
  hereTomorrow: string;
  hereOn: string;
  hereAway: string;
  /** "{doctor} · {when}" (rows) and "{doctor}: {when}" (the top line of that doctor's pages) */
  row: string;
  line: string;
  weekly: string;
  emergencyWithAmbulance: string;
  noticeClosedOn: string;
  noticeMorningOnly: string;
  noticeAway: string;
  noticeAwayDay: string;
  noticeOtherAsUsual: string;
}

export interface ClockDoctor {
  role: Role;
  /** The short name in the page's language ("Dr. Sanjay", "डॉ. संजय") */
  name: string;
  sessions: Session[];
  leave: DateRange[];
}

export interface ClockInput {
  lang: Lang;
  /** Only the doctors shown on the site (the `show.<role>` switches), in order */
  doctors: ClockDoctor[];
  holidays: Holiday[];
  templates: ClockTemplates;
  /** The `openNow` switch: when false, plain weekly timings and no closed-now line */
  live: boolean;
  /** How far ahead (days) a holiday or a leave shows as a notice */
  noticeDays?: number;
}

export type DoctorState =
  | { state: 'open'; until: number }
  | { state: 'later'; from: number }
  | { state: 'away' }
  | { state: 'next'; dayOffset: number; dow: number; at: number }
  | { state: 'none' };

export interface ClockView {
  /** India-time wall clock used, "YYYY-MM-DDTHH:MM" */
  at: string;
  live: boolean;
  open: boolean;
  /** "Open now · Dr. Sanjay till 1:30 pm · Dr. Parul from 6 pm" ("Open now · till 1:30 pm" with both in till then) / "Closed now · opens 9:30 am tomorrow" */
  topLine: string;
  /** The hero's line: as the top line, and while closed with the emergency clause */
  heroLine: string;
  /** One row per shown doctor ("Dr. Sanjay · here till 1:30 pm", "Dr. Parul · tomorrow from 11 am") */
  rows: Partial<Record<Role, string>>;
  /** The same without the name, for places that say it already ("tomorrow from 11 am"; StatusCapsule writes its first
      letter large). With `openNow` off: the weekly timings */
  when: Partial<Record<Role, string>>;
  /** The top line on a page of one doctor ("Dr. Parul: tomorrow from 11 am") */
  lines: Partial<Record<Role, string>>;
  doctors: Partial<Record<Role, DoctorState>>;
  /** Plain weekly timings per doctor ("Mon–Sat, 9:30 am–1:30 pm and 6–9 pm") */
  weekly: Partial<Record<Role, string>>;
  /** Holiday and leave notices for the notice strip, in date order */
  notices: string[];
}

/* ---------- language tables (dates and times are written in the page's language; digits stay 0–9) ---------- */

const DAY_LONG: Record<Lang, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hinglish: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  hi: ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'],
};
const DAY_SHORT: Record<Lang, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  hinglish: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  hi: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
};
const MONTH: Record<Lang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hinglish: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  hi: ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'],
};
const AND: Record<Lang, string> = { en: 'and', hinglish: 'aur', hi: 'और' };

/* ---------- India time ---------- */

export interface IndiaMoment {
  /** a Date whose UTC fields read as India wall-clock time */
  wall: Date;
  dateKey: string;
  dow: number;
  minutes: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function india(now: Date): IndiaMoment {
  const wall = new Date(now.getTime() + IST_OFFSET_MS);
  return {
    wall,
    dateKey: `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}`,
    dow: wall.getUTCDay(),
    minutes: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
  };
}

/** "2026-11-23T10:00" read as India time → the real instant. */
export function fromIndiaLocal(local: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(local.trim());
  if (!m) throw new Error(`Not an India date-time: "${local}" (expected YYYY-MM-DDTHH:MM)`);
  const [y, mo, d, h, mi] = [m[1], m[2], m[3], m[4] ?? '00', m[5] ?? '00'].map(Number) as [number, number, number, number, number];
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MS);
}

function dayKeyOffset(base: IndiaMoment, offset: number): { dateKey: string; dow: number; wall: Date } {
  const wall = new Date(Date.UTC(base.wall.getUTCFullYear(), base.wall.getUTCMonth(), base.wall.getUTCDate()) + offset * DAY_MS);
  return {
    wall,
    dateKey: `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}`,
    dow: wall.getUTCDay(),
  };
}

export const toMinutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const inRange = (dateKey: string, r: DateRange) => dateKey >= r.from && dateKey <= r.to;

/** The sessions a doctor holds on one date, after holidays and leave. */
export function sessionsOn(doc: ClockDoctor, dateKey: string, dow: number, holidays: Holiday[]): Array<{ from: number; to: number }> {
  const holiday = holidays.find((h) => h.date === dateKey);
  if (holiday?.kind === 'closed') return [];
  if (doc.leave.some((r) => inRange(dateKey, r))) return [];
  let list = doc.sessions
    .filter((s) => s.days.includes(dow))
    .map((s) => ({ from: toMinutes(s.from), to: toMinutes(s.to) }))
    .sort((a, b) => a.from - b.from);
  /* a morning-only day keeps the sessions that start before 2:00 pm */
  if (holiday?.kind === 'morningOnly') list = list.filter((s) => s.from < 14 * 60);
  return list;
}

export function doctorState(doc: ClockDoctor, now: IndiaMoment, holidays: Holiday[]): DoctorState {
  const today = sessionsOn(doc, now.dateKey, now.dow, holidays);
  const current = today.find((s) => now.minutes >= s.from && now.minutes < s.to);
  if (current) return { state: 'open', until: current.to };
  const laterToday = today.find((s) => s.from > now.minutes);
  if (laterToday) return { state: 'later', from: laterToday.from };
  const onLeaveToday = doc.leave.some((r) => inRange(now.dateKey, r));
  const holidayClosed = holidays.some((h) => h.date === now.dateKey && h.kind === 'closed');
  if (onLeaveToday && !holidayClosed && doc.sessions.some((s) => s.days.includes(now.dow))) return { state: 'away' };
  return nextDay(doc, now, holidays);
}

/** The first sitting on a day after this one: also for a doctor who is away today, for the clinic opens with whoever is back first. */
function nextDay(doc: ClockDoctor, now: IndiaMoment, holidays: Holiday[]): Extract<DoctorState, { state: 'next' | 'none' }> {
  for (let offset = 1; offset <= 60; offset++) {
    const day = dayKeyOffset(now, offset);
    const first = sessionsOn(doc, day.dateKey, day.dow, holidays)[0];
    if (first) return { state: 'next', dayOffset: offset, dow: day.dow, at: first.from };
  }
  return { state: 'none' };
}

/* ---------- formatting ---------- */

const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{([\w.]+)\}/g, (whole, key: string) => (vars[key] ?? whole));

function hindiPeriod(minutes: number): string {
  const h = Math.floor(minutes / 60);
  if (h >= 4 && h < 12) return 'सुबह';
  if (h >= 12 && h < 16) return 'दोपहर';
  if (h >= 16 && h < 19) return 'शाम';
  return 'रात';
}

const HINGLISH_PERIOD: Record<string, string> = { 'सुबह': 'subah', 'दोपहर': 'dopahar', 'शाम': 'shaam', 'रात': 'raat' };

function clock12(minutes: number): { hm: string; pm: boolean } {
  const h24 = Math.floor(minutes / 60) % 24;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hm: `${h12}:${pad(minutes % 60)}`, pm: h24 >= 12 };
}

/** "9:30 am" / "1:30 pm"; Hindi "सुबह 9:30 बजे". */
export function formatTime(minutes: number, lang: Lang): string {
  const { hm, pm } = clock12(minutes);
  if (lang === 'hi') return `${hindiPeriod(minutes)} ${hm} बजे`;
  return `${hm}\u00A0${pm ? 'pm' : 'am'}`;
}

/** A time inside a spoken line ("opens …", "here till …"): English "11 am", "5:30 pm"; Hindi "सुबह 11 बजे", "शाम 5:30 बजे";
    Hinglish "subah 11 baje", "shaam 5:30 baje" (the part of the day always said, ":00" never). Every line of the frame, the
    doctors' lines and the phone's bar write a time this one way. */
export function spokenTime(minutes: number, lang: Lang): string {
  if (lang === 'en') return barTime(minutes, lang).replace(' ', '\u00A0');
  const hm = barTime(minutes, lang, false);
  if (lang === 'hi') return `${hindiPeriod(minutes)} ${hm} बजे`;
  return `${HINGLISH_PERIOD[hindiPeriod(minutes)] ?? ''} ${hm} baje`;
}

/** The end of a stretch ("here till …"): English "1:30 pm"; Hindi "1:30 बजे"; Hinglish "1:30 baje". The part of the day is
    left out: the doctor is here now, so it is plain which 1:30 is meant. */
export function untilTime(minutes: number, lang: Lang): string {
  if (lang === 'en') return spokenTime(minutes, lang);
  return `${barTime(minutes, lang, false)} ${lang === 'hi' ? 'बजे' : 'baje'}`;
}

/** "9:30 am–1:30 pm", "6:00–9:00 pm"; Hindi "सुबह 9:30 से दोपहर 1:30 बजे तक". */
export function formatRange(from: number, to: number, lang: Lang): string {
  if (lang === 'hi') return `${hindiPeriod(from)} ${clock12(from).hm} से ${hindiPeriod(to)} ${clock12(to).hm} बजे तक`;
  const a = clock12(from);
  const b = clock12(to);
  if (a.pm === b.pm) return `${a.hm}–${b.hm}\u00A0${b.pm ? 'pm' : 'am'}`;
  return `${a.hm}\u00A0${a.pm ? 'pm' : 'am'}–${b.hm}\u00A0${b.pm ? 'pm' : 'am'}`;
}

/** The short form for timetables, where every column and row already says which doctor and which day:
    "9:30 am–1:30 pm", "6–9 pm", "11 am–2 pm", "5:30–8 pm" (":00" dropped; am/pm once when both ends share it);
    Hindi "शाम 6–9", "शाम 5:30–8" (the part of the day said once, at the start; no से…बजे तक), and both parts where the
    stretch crosses noon: "सुबह 9:30 – दोपहर 1:30".
    Screen-reader sentences keep the complete `formatRange` ("सुबह 9:30 से दोपहर 1:30 बजे तक"). */
export function formatRangeShort(from: number, to: number, lang: Lang): string {
  const a = barTime(from, lang, false);
  const b = barTime(to, lang, false);
  if (lang === 'hi') return from < 720 && to >= 720 ? `${hindiPeriod(from)} ${a} – ${hindiPeriod(to)} ${b}` : `${hindiPeriod(from)} ${a}–${b}`;
  const ap = clock12(from).pm ? 'pm' : 'am';
  const bp = clock12(to).pm ? 'pm' : 'am';
  return ap === bp ? `${a}–${b}\u00A0${bp}` : `${a}\u00A0${ap}–${b}\u00A0${bp}`;
}

/** A range inside a sentence of timings: "9:30 am–1:30 pm", "6–9 pm"; Hindi "सुबह 11 से दोपहर 2 बजे तक" (":00" never). */
export function spokenRange(from: number, to: number, lang: Lang): string {
  if (lang !== 'hi') return formatRangeShort(from, to, lang);
  return `${hindiPeriod(from)} ${barTime(from, lang, false)} से ${hindiPeriod(to)} ${barTime(to, lang, false)} बजे तक`;
}

/** "a, b and c" in the page's language. */
export function joinList(items: string[], lang: Lang, separator = ', '): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(separator)} ${AND[lang]} ${items[items.length - 1]}`;
}

/** A weekday's name from the tables above (index 0 = Sunday). */
const dayName = (table: Record<Lang, string[]>, lang: Lang, dow: number) => table[lang][dow] ?? '';

/** "Mon–Sat" for a run of three or more days, otherwise "Mon, Wed and Fri". Weeks run Monday → Sunday. */
export function formatDays(days: number[], lang: Lang): string {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const sorted = order.filter((d) => days.includes(d));
  const runs: number[][] = [];
  for (const d of sorted) {
    const run = runs[runs.length - 1];
    if (run && order.indexOf(d) === order.indexOf(run[run.length - 1] ?? -1) + 1) run.push(d);
    else runs.push([d]);
  }
  const parts = runs.flatMap((run) =>
    run.length >= 3
      ? [`${dayName(DAY_SHORT, lang, run[0] ?? 0)}–${dayName(DAY_SHORT, lang, run[run.length - 1] ?? 0)}`]
      : run.map((d) => dayName(DAY_SHORT, lang, d)),
  );
  return joinList(parts, lang);
}

/** "Mon–Sat, 9:30 am–1:30 pm and 6–9 pm" / "Mon–Sat, 11 am–2 pm; Mon, Wed and Fri, 5:30–8 pm". */
export function weeklyTimings(sessions: Session[], lang: Lang): string {
  const groups: Array<{ days: number[]; ranges: string[] }> = [];
  for (const s of sessions) {
    const range = spokenRange(toMinutes(s.from), toMinutes(s.to), lang);
    const last = groups[groups.length - 1];
    if (last && last.days.join() === [...s.days].sort().join()) last.ranges.push(range);
    else groups.push({ days: [...s.days].sort(), ranges: [range] });
  }
  return groups.map((g) => `${formatDays(g.days, lang)}, ${joinList(g.ranges, lang)}`).join('; ');
}

/** "Thursday 25 December" / Hindi "गुरुवार, 25 दिसंबर". */
export function formatDate(dateKey: string, lang: Lang, withMonth = true): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const day = dayName(DAY_LONG, lang, dow);
  const month = MONTH[lang][m - 1] ?? '';
  if (lang === 'hi') return withMonth ? `${day}, ${d} ${month}` : `${day}, ${d}`;
  return withMonth ? `${day} ${d} ${month}` : `${day} ${d}`;
}

/** "22 December" / Hindi "22 दिसंबर". */
export function formatDayMonth(dateKey: string, lang: Lang): string {
  const [, m = 1, d = 1] = dateKey.split('-').map(Number);
  return `${d} ${MONTH[lang][m - 1] ?? ''}`;
}

/** "Jan" / Hindi "जनवरी": for a calendar's small key. Hindi keeps the whole name: it has no short one that everybody reads
    ("1 जन" says "one person"), and the whole one is short enough. */
export function monthShort(dateKey: string, lang: Lang): string {
  const month = MONTH[lang][Number(dateKey.slice(5, 7)) - 1] ?? '';
  return lang === 'hi' ? month : month.slice(0, 3);
}

/** A weekday's short name ("Tue", "मंगल"), 0 = Sunday. */
export const weekdayShort = (dow: number, lang: Lang): string => dayName(DAY_SHORT, lang, dow);

function opensPhrase(t: ClockTemplates, lang: Lang, dayOffset: number, dow: number, at: number): string {
  const time = spokenTime(at, lang);
  if (dayOffset === 0) return fill(t.opensToday, { time });
  if (dayOffset === 1) return fill(t.opensTomorrow, { time });
  return fill(t.opensOn, { time, day: dayName(DAY_LONG, lang, dow) });
}

/** When a doctor is here, without the name: "here till 1:30 pm", "today from 6 pm", "tomorrow from 11 am",
    "Monday from 9:30 am", "away today"; "" when there is nothing to say. */
function whenPhrase(t: ClockTemplates, lang: Lang, s: DoctorState): string {
  if (s.state === 'open') return fill(t.hereTill, { time: untilTime(s.until, lang) });
  if (s.state === 'later') return fill(t.hereToday, { time: spokenTime(s.from, lang) });
  if (s.state === 'away') return t.hereAway;
  if (s.state === 'next') return fill(s.dayOffset === 1 ? t.hereTomorrow : t.hereOn, { time: spokenTime(s.at, lang), day: dayName(DAY_LONG, lang, s.dow) });
  return '';
}

/* ---------- the view ---------- */

/** The minute at which every one of two or more doctors stops, when all are in now and stop together; otherwise null. */
function sameEnd(states: DoctorState[]): number | null {
  const first = states[0];
  if (states.length < 2 || first?.state !== 'open') return null;
  return states.every((s) => s.state === 'open' && s.until === first.until) ? first.until : null;
}

export function computeClock(input: ClockInput, now: Date): ClockView {
  const { lang, templates: t, doctors, holidays } = input;
  const at = india(now);
  const weekly: Partial<Record<Role, string>> = {};
  for (const d of doctors) weekly[d.role] = weeklyTimings(d.sessions, lang);
  const notices = buildNotices(input, at);
  const atKey = `${at.dateKey}T${pad(Math.floor(at.minutes / 60))}:${pad(at.minutes % 60)}`;

  if (!input.live) {
    const lines = doctors.map((d) => fill(t.weekly, { doctor: d.name, timings: weekly[d.role] ?? '' }));
    const rows: Partial<Record<Role, string>> = {};
    doctors.forEach((d, i) => (rows[d.role] = lines[i]));
    return { at: atKey, live: false, open: false, topLine: lines.join('\u00A0· '), heroLine: lines.join('\u00A0· '), rows, when: weekly, lines: rows, doctors: {}, weekly, notices };
  }

  const states: Partial<Record<Role, DoctorState>> = {};
  for (const d of doctors) states[d.role] = doctorState(d, at, holidays);
  const open = doctors.some((d) => states[d.role]?.state === 'open');

  const rows: Partial<Record<Role, string>> = {};
  const whens: Partial<Record<Role, string>> = {};
  const own: Partial<Record<Role, string>> = {};
  for (const d of doctors) {
    const when = whenPhrase(t, lang, states[d.role]!);
    const plain = fill(t.weekly, { doctor: d.name, timings: weekly[d.role] ?? '' });
    whens[d.role] = when || (weekly[d.role] ?? '');
    rows[d.role] = when ? fill(t.row, { doctor: d.name, when }) : plain;
    own[d.role] = when ? fill(t.line, { doctor: d.name, when }) : plain;
  }

  let topLine: string;
  let heroLine: string;
  if (open) {
    /* the same end for everybody is said once, without names */
    const until = sameEnd(doctors.map((d) => states[d.role]!));
    const parts = until !== null ? [fill(t.bothTill, { time: untilTime(until, lang) })] : doctors.flatMap((d) => {
      const s = states[d.role]!;
      if (s.state === 'open') return [fill(t.doctorTill, { doctor: d.name, time: untilTime(s.until, lang) })];
      if (s.state === 'later') return [fill(t.doctorFrom, { doctor: d.name, time: spokenTime(s.from, lang) })];
      if (s.state === 'away') return [fill(t.doctorAway, { doctor: d.name })];
      return [];
    });
    topLine = [t.openNow, ...parts].join('\u00A0· ');
    heroLine = topLine;
  } else {
    /* the clinic's next opening: the earliest next session of any shown doctor */
    let best: { dayOffset: number; dow: number; at: number } | null = null;
    for (const d of doctors) {
      const own = states[d.role]!;
      const s = own.state === 'away' ? nextDay(d, at, holidays) : own;
      const cand = s.state === 'later' ? { dayOffset: 0, dow: at.dow, at: s.from } : s.state === 'next' ? s : null;
      if (cand && (!best || cand.dayOffset < best.dayOffset || (cand.dayOffset === best.dayOffset && cand.at < best.at))) best = cand;
    }
    topLine = best ? `${t.closedNow}\u00A0· ${opensPhrase(t, lang, best.dayOffset, best.dow, best.at)}` : t.closedNow;
    heroLine = `${topLine}\u00A0· ${t.emergencyWithAmbulance}`;
  }
  return { at: atKey, live: true, open, topLine, heroLine, rows, when: whens, lines: own, doctors: states, weekly, notices };
}

function buildNotices(input: ClockInput, at: IndiaMoment): string[] {
  const { lang, templates: t, doctors, holidays } = input;
  const horizon = dayKeyOffset(at, input.noticeDays ?? 21).dateKey;
  const items: Array<{ key: string; text: string }> = [];
  for (const h of holidays) {
    if (h.date < at.dateKey || h.date > horizon) continue;
    const date = formatDate(h.date, lang);
    items.push({ key: h.date, text: fill(h.kind === 'closed' ? t.noticeClosedOn : t.noticeMorningOnly, { date }) });
  }
  for (const d of doctors) {
    for (const r of d.leave) {
      if (r.to < at.dateKey || r.from > horizon) continue;
      const sameMonth = r.from.slice(0, 7) === r.to.slice(0, 7);
      let text = r.from === r.to
        ? fill(t.noticeAwayDay, { doctor: d.name, date: formatDate(r.from, lang) })
        : fill(t.noticeAway, { doctor: d.name, from: formatDate(r.from, lang, !sameMonth), to: formatDate(r.to, lang) });
      const others = doctors.filter((o) => o.role !== d.role && !o.leave.some((x) => x.from <= r.to && x.to >= r.from));
      if (others.length) text += ` ${fill(t.noticeOtherAsUsual, { doctor: joinList(others.map((o) => o.name), lang) })}`;
      items.push({ key: r.from, text });
    }
  }
  return items.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map((i) => i.text);
}

/* ---------- the phone action bar's short status ----------
   One short state for the bar, from the same India-time rules.
   The clinic's (every page that is not one doctor's):
     open      whose hour it is, for "Open · till 2 pm" would leave the visitor to guess who is there: one doctor in,
               "Dr. Parul" / "here till 2 pm"; both in till the same time, "Open now" / "till 1:30 pm"; both in with
               different ends, a line each: "Dr. Sanjay till 1:30 pm" / "Dr. Parul till 2 pm"
     today     "Opens 6 pm"           closed now, the next session starts later today (Hindi "शाम 6 बजे खुलेगा")
     on        "Opens Mon 9:30 am"    closed until another day (tomorrow included): the day's short name and the time
     none      no status (no session in the next 60 days)
   One doctor's (`role`: their own page, their page of problems, their articles), on two lines, `who` above `text`:
     "Dr. Parul" / "here till 2 pm" · "today from 5:30 pm" · "tomorrow 11 am" · "Mon 11 am" · "away today"
   Times are compact: "9 pm", "5:30 pm" (":00" dropped); Hindi "शाम 6 बजे", Hinglish "shaam 6 baje"; on another day of the
   clinic without "बजे" ("सोम सुबह 9:30 से"), so that the line fits. The words come from the word list (`bar.*`, the day names from `days.short.*`); the caller
   passes them already in the page's language. */

export interface BarTemplates {
  /** both in till the same time, on two lines: "Open now" / "till {time}" */
  openNow: string;
  bothTill: string;
  /** "{doctor} till {time}": a line for each when both are in */
  doctorTill: string;
  /** "Opens {time}" */
  opensToday: string;
  /** "Opens {day} {time}" */
  opensOn: string;
  /** a doctor's own: "here till {time}", "today from {time}", "tomorrow {time}", "{day} {time}", "away today" */
  hereTill: string;
  hereToday: string;
  hereTomorrow: string;
  hereOn: string;
  hereAway: string;
  /** short day names, index 0 = Sunday ("Sun" … "Sat"; Hinglish "Ravi" …; Hindi "रवि" …) */
  days: string[];
}

export interface BarStatus {
  state: 'open' | 'today' | 'on' | 'none';
  /** the line above: the doctor's name; with both in, "Open now" or the first one's own line ("Dr. Sanjay till 1:30 pm") */
  who?: string;
  /** both are in: the two lines weigh the same */
  both?: boolean;
  /** the words shown ("" for none) */
  text: string;
  /** a shorter form for the narrowest fallback, still plain by itself ("6 pm", "Mon 9:30 am"); a line with a name has none */
  time: string;
}

/** "9 pm", "5:30 pm"; Hindi "9 बजे"; withPeriod false → "9:30" / "9". */
export function barTime(minutes: number, lang: Lang, withPeriod = true): string {
  const { hm, pm } = clock12(minutes);
  const compact = hm.endsWith(':00') ? hm.slice(0, -3) : hm;
  if (!withPeriod) return compact;
  if (lang === 'hi') return `${compact} बजे`;
  return `${compact} ${pm ? 'pm' : 'am'}`;
}

/** A start time in the bar: English "6 pm"; Hindi and Hinglish with the part of the day ("शाम 6 बजे", "shaam 6 baje"). */
const barStart = (minutes: number, lang: Lang): string => (lang === 'en' ? barTime(minutes, lang) : spokenTime(minutes, lang));
/** An end time in the bar: "9 pm", "9 बजे", "9 baje" (which half of the day is plain while someone is there). */
const barEnd = (minutes: number, lang: Lang): string => (lang === 'hinglish' ? `${barTime(minutes, lang, false)} baje` : barTime(minutes, lang));

/** The bar's short state at a moment; `role`: that doctor's own. Null when the `openNow` switch is off (the bar then shows
    no status). */
export function barStatus(input: ClockInput, bar: BarTemplates, now: Date, role?: Role): BarStatus | null {
  if (!input.live) return null;
  const at = india(now);
  const { lang, doctors, holidays } = input;

  /* one doctor's line: their name above, when they are here below */
  const ofOne = (doc: ClockDoctor): BarStatus => {
    const s = doctorState(doc, at, holidays);
    const say = (state: BarStatus['state'], text: string): BarStatus => ({ state, who: doc.name, text, time: '' });
    if (s.state === 'open') return say('open', fill(bar.hereTill, { time: barEnd(s.until, lang) }));
    if (s.state === 'later') return say('today', fill(bar.hereToday, { time: barStart(s.from, lang) }));
    if (s.state === 'away') return say('on', bar.hereAway);
    if (s.state === 'next') return say('on', fill(s.dayOffset === 1 ? bar.hereTomorrow : bar.hereOn, { time: barStart(s.at, lang), day: bar.days[s.dow] ?? '' }));
    return { state: 'none', text: '', time: '' };
  };
  const own = role && doctors.find((d) => d.role === role);
  if (own) return ofOne(own);

  const until = sameEnd(doctors.map((d) => doctorState(d, at, holidays)));
  if (until !== null) return { state: 'open', who: bar.openNow, text: fill(bar.bothTill, { time: barEnd(until, lang) }), time: '' };

  /* the clinic's: whoever is in now, by name */
  const inNow = doctors.flatMap((d) => {
    const s = doctorState(d, at, holidays);
    return s.state === 'open' ? [{ doc: d, line: fill(bar.doctorTill, { doctor: d.name, time: barEnd(s.until, lang) }) }] : [];
  });
  const [first, second] = inNow;
  if (first && second) return { state: 'open', who: first.line, both: true, text: second.line, time: '' };
  if (first) return ofOne(first.doc);

  const today = doctors
    .flatMap((d) => sessionsOn(d, at.dateKey, at.dow, holidays))
    .sort((a, b) => a.from - b.from);
  const later = today.find((s) => s.from > at.minutes);
  if (later) {
    const time = barStart(later.from, lang);
    return { state: 'today', text: fill(bar.opensToday, { time }), time };
  }
  let best: { dow: number; at: number; offset: number } | null = null;
  for (const d of doctors) {
    const s = nextDay(d, at, holidays);
    if (s.state === 'next' && (!best || s.dayOffset < best.offset || (s.dayOffset === best.offset && s.at < best.at))) {
      best = { dow: s.dow, at: s.at, offset: s.dayOffset };
    }
  }
  if (!best) return { state: 'none', text: '', time: '' };
  const day = bar.days[best.dow] ?? '';
  const time = lang === 'en' ? barTime(best.at, lang) : spokenTime(best.at, lang).replace(/ (बजे|baje)$/, '');
  return { state: 'on', text: fill(bar.opensOn, { day, time }), time: `${day} ${time}` };
}
