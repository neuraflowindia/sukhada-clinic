/* week-calendar.ts — the week calendar's model and markup, shared by the server and the
   browser so the two always draw the same board.
     buildWeek(input, now)   the next seven days from today in India time (the clinic's zone, via lib/clock.ts):
                             each shown doctor's sessions per day after holidays and leave, the hours across the top, folded
                             where for two hours or more nobody ever sits, and the days that have the same hours together
     renderWeek(input, now)  the board's inner markup as one HTML string: the legend, the hours, seven day rows, and for phones
                             the days after today in groups ("Mon–Sat", "Sunday"). A sitting that is on now is lit, one of
                             today's that has ended is quiet; the minute clock keeps both true
     nowState(input, now)    where the "now" mark sits and what its chip says (the minute update)
     mountWeekCalendars()    the browser half: re-renders a board whose day differs from the server's (a cached page),
                             moves the "now" mark once a minute through the site's shared minute clock while the board
                             is on the screen (scripts/clock-hook.ts; it also sleeps on hidden tabs).
   Reusable: Home and Visit us show both doctors; a doctor's page passes one doctor and gets one lane.
   Words arrive already in the page's language (site.t); times are written by lib/clock.ts's formatters, so the
   board, the doctors' cards and the top line say the same thing. Nothing here touches [data-clock] (clock-client's). */

import { barTime, formatDate, formatDays, formatRange, formatRangeShort, formatTime, fromIndiaLocal, india, monthShort, sessionsOn, type ClockDoctor } from '../../lib/clock.ts';
import type { DateRange, Holiday, Lang, Role, Session } from '../../lib/types.ts';

const DAY_MS = 86_400_000;

export interface WeekWords {
  boardLabel: string;
  /** "Today" (the first row's pill) */
  today: string;
  /** "Closed" (Sunday, a closed holiday) */
  closed: string;
  /** "On leave" */
  onLeave: string;
  /** "No evening": one doctor's week, a day with a morning only */
  noEvening: string;
  /** "Now {time}" */
  now: string;
  /** "{day} {date}" ("Thu 17") */
  dayDate: string;
  /** "{doctor}, {day}, {time}" (a block's readable name) */
  blockLabel: string;
  /** short day names, index 0 = Sunday */
  days: string[];
}

/** what a doctor's Book does today; `online`: the booking itself, which can be told the day */
export interface WayToBook { href: string; label: string; online: boolean }

export interface WeekDoctor {
  role: Role;
  /** short name in the page's language ("Dr. Parul") */
  name: string;
  /** full name for the legend ("Dr. Parul Gupta") */
  fullName: string;
  /** the badge on the legend and on every sitting: the first letter of the first name ("M"; letterOf below) */
  letter: string;
  sessions: Session[];
  leave: DateRange[];
  /** what this doctor's Book button does today (bookControl): a booking link, "Call to book" or none */
  book: WayToBook | null;
}

export interface WeekInput {
  lang: Lang;
  /** only the doctors shown on the site, in order (upper lane first) */
  doctors: WeekDoctor[];
  holidays: Holiday[];
  /** the live clock (`openNow`): off → no "now" mark and no "Today" pill */
  live: boolean;
  words: WeekWords;
  /** the dev panel's clock override: the board holds that India moment */
  fixedAt?: string;
}

export interface WeekBlock {
  role: Role;
  from: number;
  to: number;
  onLeave: boolean;
}

export interface WeekDay {
  dateKey: string;
  dow: number;
  /** day of the month */
  date: number;
  /** 0 = today */
  offset: number;
  /** the month's short name, where a new month begins inside the week ("Fri 1 Jan"), otherwise empty */
  month: string;
  /** "Thursday 17" / "गुरुवार, 17" (screen readers) */
  long: string;
  closed: boolean;
  lanes: Array<{ role: Role; blocks: WeekBlock[] }>;
}

/** a part of the day in which somebody sits, and its place across the board (0–1) */
export interface Stretch { from: number; to: number; at: number; span: number }

/** the days after today that have the same hours (phones) */
export interface WeekGroup {
  /** "Mon–Sat", "Sunday"; days that differ from their usual week go by their date: "Fri 25" */
  label: string;
  /** the first of them: where a bar's booking opens */
  day: WeekDay;
}

export interface WeekModel {
  /** today in India time */
  dateKey: string;
  minutes: number;
  /** the time axis: the stretches in which somebody sits, side by side, a fold between two of them */
  stretches: Stretch[];
  ticks: number[];
  days: WeekDay[];
  groups: WeekGroup[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fill = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (whole, k: string) => vars[k] ?? whole);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Where a bar leads. The day goes along with the online booking only (in the address too, for a new tab): a call or a WhatsApp message has no use for it */
const bookDay = (way: WayToBook, day: WeekDay): string => (way.online
  ? `href="${esc(`${way.href}${way.href.includes('?') ? '&' : '?'}day=${day.dateKey}`)}" data-book-day="${day.dateKey}"` : `href="${esc(way.href)}"`);
const num = (n: number) => String(Math.round(n * 10000) / 10000);
/** From 4 pm a sitting stands in the evening's column (phones and tablets). */
const isLate = (b: { from: number }): boolean => b.from >= 16 * 60;
/** Hindi names the part of the day before its hours ("सुबह 9:30 – दोपहर 1:30"), longer than a phone's bar. There the words stand once,
    over the two columns, and the bar holds the figures; only where the column's own word is the sitting's first one, so no hour is misread. */
const PARTS_HI = ['सुबह', 'शाम'] as const;
const columnSays = (b: { from: number; to: number }, lang: Lang): boolean => lang === 'hi' && formatTime(b.from, lang).startsWith(PARTS_HI[isLate(b) ? 1 : 0]);
/** A sitting's hours. The long Hindi ones stand on two lines where the bar is narrow and keeps its words (a doctor's page, laptops). */
const hoursOf = (b: { from: number; to: number }, lang: Lang): string => {
  const said = formatRangeShort(b.from, b.to, lang);
  const [start = '', end] = said.split(' – ');
  const bare = columnSays(b, lang) ? `<span class="wk-bare">${esc(said.replace(/[^\d:–]/g, ''))}</span>` : '';
  return (end ? `<span class="wk-hours is-noon"><span>${esc(start)} –</span> <span>${esc(end)}</span></span>` : `<span class="wk-hours">${esc(start)}</span>`) + bare;
};
/** The letter on a doctor's badge: the first of her first name, as it is written in the page's language ("M", "मी"). */
export function letterOf(first: string): string {
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(first)][0]?.segment ?? '';
}

/** The moment the board draws: the dev override when set, otherwise the given instant. */
export function boardNow(input: WeekInput, now: Date = new Date()): Date {
  return input.fixedAt ? fromIndiaLocal(input.fixedAt) : now;
}

function clockDoctor(d: WeekDoctor, withLeave: boolean): ClockDoctor {
  return { role: d.role, name: d.name, sessions: d.sessions, leave: withLeave ? d.leave : [] };
}

/** From two hours in which nobody ever sits, the day is folded there. */
const FOLD_FROM = 120;
/** What a fold keeps of the board's width. */
const FOLD = 0.05;
/** The day as the clinic keeps it: sittings that touch or nearly touch are one stretch, and each gets the width its hours ask. */
function stretchesOf(sittings: Array<{ from: number; to: number }>): Stretch[] {
  const parts: Array<{ from: number; to: number }> = [];
  for (const { from, to } of [...sittings].sort((a, b) => a.from - b.from)) {
    const last = parts.at(-1);
    if (last && from - last.to < FOLD_FROM) last.to = Math.max(last.to, to);
    else parts.push({ from, to });
  }
  if (!parts.length) parts.push({ from: 9 * 60, to: 21 * 60 });
  const minutes = parts.reduce((sum, x) => sum + x.to - x.from, 0), room = 1 - FOLD * (parts.length - 1);
  let at = 0;
  return parts.map((x) => {
    const span = ((x.to - x.from) / minutes) * room, here = { ...x, at, span };
    at += span + FOLD;
    return here;
  });
}
/** Where a minute of the day stands across the board, 0–1; an hour inside a fold stands at the fold. */
function place(stretches: Stretch[], minutes: number): number {
  let end = 0;
  for (const x of stretches) {
    if (minutes < x.from) return end;
    if (minutes <= x.to) return x.at + ((minutes - x.from) / (x.to - x.from)) * x.span;
    end = x.at + x.span;
  }
  return end;
}

const hoursKey = (lanes: WeekDay['lanes']): string => lanes.map((l) => l.blocks.map((b) => `${b.from}-${b.to}${b.onLeave ? 'x' : ''}`).join()).join('/');

/** The days after today, those with the same hours together. A usual day goes by its weekday, and today counts among them where its
    hours are theirs ("Mon–Sat", whatever day it is); a holiday or leave goes by its date and stands first. */
function groupDays(input: WeekInput, days: WeekDay[]): WeekGroup[] {
  const usual = new Map<string, WeekDay[]>(), other: WeekDay[][] = [];
  for (const day of days) {
    const key = hoursKey(day.lanes);
    const asEver = key === hoursKey(input.doctors.map((d) => ({ role: d.role, blocks: sessionsOn(clockDoctor(d, false), day.dateKey, day.dow, []).map((s) => ({ role: d.role, from: s.from, to: s.to, onLeave: false })) })));
    if (asEver) usual.set(key, [...(usual.get(key) ?? []), day]);
    else if (day.offset > 0) {
      const run = other.at(-1), last = run?.at(-1);
      if (run && last && last.offset === day.offset - 1 && hoursKey(last.lanes) === key) run.push(day);
      else other.push([day]);
    }
  }
  const dated = (d: WeekDay): string => fill(input.words.dayDate, { day: input.words.days[d.dow] ?? '', date: `${d.date}${d.month ? ` ${d.month}` : ''}` });
  const monday = (d: WeekDay): number => (d.dow + 6) % 7;
  const week = [...usual.values()].filter((g) => g.some((d) => d.offset > 0)).sort((a, b) => Math.min(...a.map(monday)) - Math.min(...b.map(monday)));
  return [
    ...other.map((g) => ({ day: g[0]!, label: g.length > 1 ? `${dated(g[0]!)} – ${dated(g.at(-1)!)}` : dated(g[0]!) })),
    ...week.map((g) => {
      const day = g.find((d) => d.offset > 0)!;
      return { day, label: g.length > 1 ? formatDays(g.map((d) => d.dow), input.lang) : formatDate(day.dateKey, input.lang, false).replace(/,? \d+$/, '') };
    }),
  ];
}

export function buildWeek(input: WeekInput, now: Date): WeekModel {
  const at = india(now);
  const stretches = stretchesOf(input.doctors.flatMap((d) => d.sessions).map((x) => ({ from: toMin(x.from), to: toMin(x.to) })));
  /* the hours named over the rows: each stretch's own two ends, and between them 12, 3, 6 and 9 where they keep clear of the ends */
  const ticks = stretches.flatMap((x) => [x.from, ...Array.from({ length: 8 }, (_, i) => i * 180).filter((m) => m - x.from >= 75 && x.to - m >= 75), x.to]);

  const base = Date.UTC(at.wall.getUTCFullYear(), at.wall.getUTCMonth(), at.wall.getUTCDate());
  const days: WeekDay[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const wall = new Date(base + offset * DAY_MS);
    const dateKey = `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}`;
    const dow = wall.getUTCDay();
    const date = wall.getUTCDate();
    const lanes = input.doctors.map((d) => {
      const held = sessionsOn(clockDoctor(d, true), dateKey, dow, input.holidays);
      const usual = sessionsOn(clockDoctor(d, false), dateKey, dow, input.holidays);
      const away = !held.length && usual.length > 0 && d.leave.some((r) => dateKey >= r.from && dateKey <= r.to);
      const list = away ? usual : held;
      return { role: d.role, blocks: list.map((s) => ({ role: d.role, from: s.from, to: s.to, onLeave: away })) };
    });
    days.push({
      dateKey,
      dow,
      date,
      offset,
      month: date === 1 && offset > 0 ? monthShort(dateKey, input.lang) : '',
      long: formatDate(dateKey, input.lang, date === 1 && offset > 0),
      closed: lanes.every((l) => l.blocks.length === 0),
      lanes,
    });
  }
  return { dateKey: at.dateKey, minutes: at.minutes, stretches, ticks, days, groups: groupDays(input, days) };
}

/** "9 am", "12 pm" / Hindi "सुबह 9", "दोपहर 12" (the part of the day keeps Hindi times unambiguous). */
function tickLabel(minutes: number, lang: Lang): string {
  if (lang === 'hi') return formatTime(minutes, lang).replace(/:00 बजे$/, '').replace(/ बजे$/, '');
  return barTime(minutes, lang);
}

/** "11:40 am" / Hindi "11:40" (the "now" chip: the part of the day is plain from where the mark sits). */
function nowTime(minutes: number, lang: Lang): string {
  return lang === 'hi' ? formatTime(minutes, lang).replace(/ बजे$/, '').replace(/^\S+ (?=\d)/, '') : barTime(minutes, lang);
}

export interface NowState {
  /** draw the mark at all (live, and today has sessions) */
  shown: boolean;
  /** 0–1 along the hours, clamped */
  at: number;
  /** a doctor is sitting now: outside the clinic's hours the mark rests unseen (it says nothing useful there) */
  open: boolean;
  chip: string;
}

export function nowState(input: WeekInput, model: WeekModel): NowState {
  const today = model.days[0];
  const shown = input.live && !!today && !today.closed;
  const held = today?.lanes.flatMap((l) => l.blocks).filter((b) => !b.onLeave) ?? [];
  return {
    shown,
    at: place(model.stretches, model.minutes),
    open: shown && held.some((b) => isNow(input, model, today, b)),
    chip: fill(input.words.now, { time: nowTime(model.minutes, input.lang) }),
  };
}

/** a sitting of today that has ended: drawn quietly, so nobody comes for hours that have passed */
const isOver = (input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock): boolean =>
  input.live && day.offset === 0 && !b.onLeave && b.to <= model.minutes;
/** a sitting that is on at this minute: lit */
const isNow = (input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock): boolean =>
  input.live && day.offset === 0 && !b.onLeave && b.from <= model.minutes && model.minutes < b.to;

/** `named`: how the day is called, where not by its own name (a group of days) */
function renderBlock(input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock, index: number, named = day.long): string {
  const doc = input.doctors.find((d) => d.role === b.role)!;
  const start = place(model.stretches, b.from);
  const style = `--a:${num(start)};--b:${num(place(model.stretches, b.to) - start)};--k:${index}`;
  const cls = `wk-sit wk-sit--${b.role}${b.onLeave ? ' is-leave' : ''}${isLate(b) ? ' is-late' : ''}${isOver(input, model, day, b) ? ' is-over' : ''}${isNow(input, model, day, b) ? ' is-now' : ''}`;
  if (b.onLeave) {
    /* the usual hours, quiet; "On leave" written in it (no booking) */
    return `<span class="${cls}" style="${style}"><span class="wk-leave">${esc(input.words.onLeave)}</span>`
      + `<span class="va-sr">${esc(fill(input.words.blockLabel, { doctor: doc.name, day: named, time: input.words.onLeave }))}</span></span>`;
  }
  const label = fill(input.words.blockLabel, { doctor: doc.name, day: named, time: formatRange(b.from, b.to, input.lang) });
  const inner = `<span class="wk-fill" aria-hidden="true"></span><span class="wk-disc" aria-hidden="true">${esc(doc.letter)}</span>`
    + `<span class="wk-say" aria-hidden="true">${day.offset === 0 ? `<span class="wk-who">${esc(doc.name)}</span> ` : ''}${hoursOf(b, input.lang)}</span>`;
  if (!doc.book) return `<span class="${cls}" style="${style}">${inner}<span class="va-sr">${esc(label)}</span></span>`;
  return `<a class="${cls} is-link" style="${style}" ${bookDay(doc.book, day)}>${inner}`
    + `<span class="va-sr">${esc(label)}. </span><span class="wk-tip">${esc(doc.book.label)}</span></a>`;
}

/** A day's sittings: a lane for each doctor. On a day with a morning only, "No evening" once, where the evenings stand. */
function renderTrack(input: WeekInput, model: WeekModel, day: WeekDay, k: () => number, { mark = '', named }: { mark?: string; named?: string } = {}): string {
  if (day.closed) return `<div class="wk-track"><p class="wk-closed">${esc(input.words.closed)}</p></div>`;
  const evenings = input.doctors.flatMap((d) => d.sessions).map((s) => ({ from: toMin(s.from) })).filter(isLate).map((s) => s.from);
  const none = evenings.length > 0 && !day.lanes.some((l) => l.blocks.some(isLate));
  const lanes = day.lanes.map((lane) =>
    `<div class="wk-lane wk-lane--${lane.role}${lane.blocks.some((b) => b.onLeave) ? ' has-leave' : ''}"${lane.blocks.length && !lane.blocks.some(isLate) ? ` data-none="${esc(input.words.noEvening)}"` : ''}>`
    + (lane.blocks.length ? `<span class="wk-disc wk-disc--lane" aria-hidden="true">${esc(input.doctors.find((d) => d.role === lane.role)!.letter)}</span>` : '')
    + `${lane.blocks.map((b) => renderBlock(input, model, day, b, k(), named)).join('')}</div>`).join('');
  return `<div class="wk-track">${mark}${lanes}${none ? `<p class="wk-none" style="--a:${num(place(model.stretches, Math.min(...evenings)))}">${esc(input.words.noEvening)}</p>` : ''}</div>`;
}

/** The board's inner markup (everything inside the labelled region). */
export function renderWeek(input: WeekInput, now: Date): string {
  const model = buildWeek(input, now);
  const live = nowState(input, model);
  const share = (m: number): number => place(model.stretches, m);
  let n = 0;
  const k = (): number => n++;

  const legend = `<ul class="wk-legend" role="list">${input.doctors.map((d) =>
    `<li class="wk-key wk-key--${d.role}"><span class="wk-disc" aria-hidden="true">${esc(d.letter)}</span><span class="wk-key-name">${esc(d.fullName)}</span></li>`).join('')}</ul>`;

  /* the hours stand over the rows (laptops); the thin rules under them run through every row, and so does the fold */
  const starts = model.stretches.map((x) => x.from), ends = model.stretches.map((x) => x.to);
  const axis = `<div class="wk-axis" aria-hidden="true">${model.ticks.map((m) =>
    `<span class="wk-tick${starts.includes(m) ? ' is-first' : ends.includes(m) ? ' is-last' : ''}" style="--at:${num(share(m))}">${esc(tickLabel(m, input.lang))}</span>`).join('')}</div>`;
  const rules = [
    ...model.ticks.filter((m) => !starts.includes(m) && !ends.includes(m)).slice(0, 4).map((m, i) => `--r${i + 1}:${num(share(m) * 100)}%`),
    ...(model.stretches.length > 1 ? [`--fold:${num((model.stretches[0]!.span + FOLD / 2) * 100)}%`] : []),
  ].join(';');

  /* phones and tablets, Hindi: "सुबह" and "शाम" once, over the two columns */
  const parts = input.lang === 'hi' && model.days.some((d) => d.lanes.some((l) => l.blocks.some((b) => !b.onLeave && columnSays(b, input.lang))))
    ? `<p class="wk-parts" aria-hidden="true"><span>${PARTS_HI[0]}</span><span>${PARTS_HI[1]}</span></p>` : '';

  const days = model.days.map((day) => {
    const today = day.offset === 0;
    const marked = today && input.live;
    /* "Wed" over "23", as a calendar writes it; where a month begins, "1 Jan" */
    const name = fill(esc(input.words.dayDate), {
      day: marked ? `<span class="wk-pill">${esc(input.words.today)}</span>` : `<span class="wk-dn">${esc(input.words.days[day.dow] ?? '')}</span>`,
      date: `<span class="wk-dt">${day.date}</span>${day.month ? ` <span class="wk-dm">${esc(day.month)}</span>` : ''}`,
    });
    const head = `<p class="wk-head"><span class="wk-dd">${name}</span><span class="va-sr">, ${esc(day.long)}</span></p>`;
    const mark = today && live.shown
      ? `<div class="wk-now${live.open ? '' : ' is-off'}" style="--now:${num(live.at)}"><span class="wk-now-line" aria-hidden="true"></span><span class="wk-now-chip">${esc(live.chip)}</span></div>`
      : '';
    const track = renderTrack(input, model, day, k, { mark });
    const cls = `wk-day${today ? ' is-today' : ''}${day.closed ? ' is-closed' : ''}${today && live.open ? ' is-live' : ''}`;
    return `<li class="${cls}" style="--i:${day.offset}" data-date="${day.dateKey}">${head}${track}</li>`;
  }).join('');

  /* phones: after today, the days with the same hours together; a bar opens the booking on the first of them */
  const groups = model.groups.map((g) =>
    `<li class="wk-group${g.day.closed ? ' is-closed' : ''}"><p class="wk-group-name">${esc(g.label)}</p>${renderTrack(input, model, g.day, k, { named: g.label })}</li>`).join('');

  return `${legend}<div class="wk-grid${input.doctors.length === 1 ? ' is-one' : ''}" data-wk-date="${model.dateKey}" style="${rules}"${model.stretches.length > 1 ? ' data-folded' : ''}>${axis}${parts}<ol class="wk-days" role="list">${days}</ol><ul class="wk-groups" role="list">${groups}</ul></div>`;
}

/* ---------------- the browser half ---------------- */

type MinuteHook = (fn: (now: Date) => void) => () => void;

function readInput(board: HTMLElement): WeekInput | null {
  const src = board.querySelector<HTMLScriptElement>('script[data-wk-input]');
  if (!src?.textContent) return null;
  try {
    return JSON.parse(src.textContent) as WeekInput;
  } catch {
    return null;
  }
}

function moveNow(board: HTMLElement, input: WeekInput, now: Date): void {
  const body = board.querySelector<HTMLElement>('[data-wk-body]');
  const grid = body?.querySelector<HTMLElement>('.wk-grid');
  if (!body || !grid) return;
  const model = buildWeek(input, now);
  if (grid.dataset.wkDate !== model.dateKey) {
    /* the page was drawn on another day (a cached copy, or midnight passed): draw the week again, settled */
    body.innerHTML = renderWeek(input, now);
    return;
  }
  /* today's sittings: the one that is on is lit, one that has ended steps back (the blocks stand in the model's own order) */
  const today = model.days[0];
  const first = body.querySelector<HTMLElement>('.wk-day.is-today');
  if (!today || !first) return;
  const s = nowState(input, model);
  const blocks = first.querySelectorAll<HTMLElement>('.wk-sit');
  today.lanes.flatMap((l) => l.blocks).forEach((b, i) => {
    blocks[i]?.classList.toggle('is-over', isOver(input, model, today, b));
    blocks[i]?.classList.toggle('is-now', isNow(input, model, today, b));
  });
  first.classList.toggle('is-live', s.open);
  const mark = first.querySelector<HTMLElement>('.wk-now');
  if (!mark) return;
  const at = num(s.at);
  if (mark.style.getPropertyValue('--now') !== at) mark.style.setProperty('--now', at);
  mark.classList.toggle('is-off', !s.open);
  const chip = mark.querySelector<HTMLElement>('.wk-now-chip');
  if (chip && chip.textContent !== s.chip) chip.textContent = s.chip;
}

/** Wires every week calendar on the page (safe to call again). `onMinute` is the site's shared minute clock. */
export function mountWeekCalendars(onMinute: MinuteHook, scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>('[data-week]').forEach((board) => {
    if (board.dataset.weekWired) return;
    board.dataset.weekWired = '1';
    const input = readInput(board);
    if (!input) return;

    /* the right day at once, even before the board is seen */
    moveNow(board, input, boardNow(input));

    /* the minute clock only while the board is on the screen (it catches up the moment it returns) */
    let stop: (() => void) | null = null;
    const io = new IntersectionObserver((list) => {
      const seen = list.some((en) => en.isIntersecting);
      if (seen && !stop) stop = input.fixedAt ? null : onMinute((now) => moveNow(board, input, now));
      else if (!seen && stop) { stop(); stop = null; }
    }, { rootMargin: '120px 0px' });
    io.observe(board);
  });
}
