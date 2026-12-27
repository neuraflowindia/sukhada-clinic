/* week-calendar.ts — the week calendar's model and markup (chunk 05 plan §7.4, D-047), shared by the server and the
   browser so the two always draw the same board.
     buildWeek(input, now)   the next seven days from today in India time (the clinic's zone, via lib/clock.ts):
                             each shown doctor's sessions per day after holidays and leave, the hours across the top
     renderWeek(input, now)  the board's inner markup as one HTML string: the legend, the hours, seven day rows. A sitting
                             that is on now is lit, one of today's that has ended is quiet; the minute clock keeps both true
     nowState(input, now)    where the "now" mark sits and what its chip says (the minute update)
     mountWeekCalendars()    the browser half: re-renders a board whose day differs from the server's (a cached page),
                             moves the "now" mark once a minute through the site's shared minute clock while the board
                             is on the screen (scripts/clock-hook.ts; it also sleeps on hidden tabs).
   Reusable: Home and Visit us show both doctors; a doctor's page passes one doctor and gets one lane.
   Words arrive already in the page's language (site.t); times are written by lib/clock.ts's formatters, so the
   board, the doctors' cards and the top line say the same thing. Nothing here touches [data-clock] (clock-client's). */

import { barTime, formatDate, formatRange, formatRangeShort, formatTime, fromIndiaLocal, india, monthShort, sessionsOn, type ClockDoctor } from '../../lib/clock.ts';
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

/** what Book does today; `online`: the booking itself, which can be told the day */
export interface WayToBook { href: string; label: string; online: boolean }

export interface WeekDoctor {
  role: Role;
  /** short name in the page's language ("Dr. Meera") */
  name: string;
  /** full name for the legend ("Dr. Meera Mehta") */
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
  /** the one button at the end of the first day that can still be booked, on laptops: "Book" (bookControl; a short "Call" while booking is off), or none */
  book: WayToBook | null;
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

export interface WeekModel {
  /** today in India time */
  dateKey: string;
  minutes: number;
  /** the time axis, minutes from midnight */
  from: number;
  to: number;
  ticks: number[];
  days: WeekDay[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fill = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (whole, k: string) => vars[k] ?? whole);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Where a bar or a day's "Book" leads. The day goes along with the online booking only (in the address too, for a new tab): a call or a WhatsApp message has no use for it */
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

export function buildWeek(input: WeekInput, now: Date): WeekModel {
  const at = india(now);
  /* the axis: 9 am to 9 pm, widened to whole hours if any session starts earlier or ends later */
  let from = 9 * 60;
  let to = 21 * 60;
  for (const d of input.doctors) {
    for (const s of d.sessions) {
      from = Math.min(from, Math.floor(toMin(s.from) / 60) * 60);
      to = Math.max(to, Math.ceil(toMin(s.to) / 60) * 60);
    }
  }
  const ticks: number[] = [];
  for (let m = from; m <= to; m += 180) ticks.push(m);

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
  return { dateKey: at.dateKey, minutes: at.minutes, from, to, ticks, days };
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
  /** today still has a sitting to come or going on: until then today can be booked */
  left: boolean;
  chip: string;
}

export function nowState(input: WeekInput, model: WeekModel): NowState {
  const today = model.days[0];
  const shown = input.live && !!today && !today.closed;
  const held = today?.lanes.flatMap((l) => l.blocks).filter((b) => !b.onLeave) ?? [];
  return {
    shown,
    at: Math.min(1, Math.max(0, (model.minutes - model.from) / (model.to - model.from))),
    open: shown && held.some((b) => isNow(input, model, today, b)),
    left: held.some((b) => !input.live || b.to > model.minutes),
    chip: fill(input.words.now, { time: nowTime(model.minutes, input.lang) }),
  };
}

/** a sitting of today that has ended: drawn quietly, so nobody comes for hours that have passed */
const isOver = (input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock): boolean =>
  input.live && day.offset === 0 && !b.onLeave && b.to <= model.minutes;
/** a sitting that is on at this minute: lit */
const isNow = (input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock): boolean =>
  input.live && day.offset === 0 && !b.onLeave && b.from <= model.minutes && model.minutes < b.to;

function renderBlock(input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock, index: number): string {
  const doc = input.doctors.find((d) => d.role === b.role)!;
  const span = model.to - model.from;
  const style = `--a:${num((b.from - model.from) / span)};--b:${num((b.to - b.from) / span)};--k:${index}`;
  const cls = `wk-sit wk-sit--${b.role}${b.onLeave ? ' is-leave' : ''}${isLate(b) ? ' is-late' : ''}${isOver(input, model, day, b) ? ' is-over' : ''}${isNow(input, model, day, b) ? ' is-now' : ''}`;
  if (b.onLeave) {
    /* the usual hours, quiet; "On leave" written in it (no booking) */
    return `<span class="${cls}" style="${style}"><span class="wk-leave">${esc(input.words.onLeave)}</span>`
      + `<span class="va-sr">${esc(fill(input.words.blockLabel, { doctor: doc.name, day: day.long, time: input.words.onLeave }))}</span></span>`;
  }
  const label = fill(input.words.blockLabel, { doctor: doc.name, day: day.long, time: formatRange(b.from, b.to, input.lang) });
  const inner = `<span class="wk-fill" aria-hidden="true"></span><span class="wk-disc" aria-hidden="true">${esc(doc.letter)}</span>`
    + `<span class="wk-say" aria-hidden="true">${day.offset === 0 ? `<span class="wk-who">${esc(doc.name)}</span> ` : ''}${hoursOf(b, input.lang)}</span>`;
  if (!doc.book) return `<span class="${cls}" style="${style}">${inner}<span class="va-sr">${esc(label)}</span></span>`;
  return `<a class="${cls} is-link" style="${style}" ${bookDay(doc.book, day)}>${inner}`
    + `<span class="va-sr">${esc(label)}. </span><span class="wk-tip">${esc(doc.book.label)}</span></a>`;
}

/** The board's inner markup (everything inside the labelled region). */
export function renderWeek(input: WeekInput, now: Date): string {
  const model = buildWeek(input, now);
  const live = nowState(input, model);
  const share = (m: number): number => (m - model.from) / (model.to - model.from);
  let k = 0;

  const legend = `<ul class="wk-legend" role="list">${input.doctors.map((d) =>
    `<li class="wk-key wk-key--${d.role}"><span class="wk-disc" aria-hidden="true">${esc(d.letter)}</span><span class="wk-key-name">${esc(d.fullName)}</span></li>`).join('')}</ul>`;

  /* the hours stand over the rows (laptops); the thin rules under them run through every row */
  const axis = `<div class="wk-axis" aria-hidden="true">${model.ticks.map((m, i) =>
    `<span class="wk-tick${i === 0 ? ' is-first' : i === model.ticks.length - 1 ? ' is-last' : ''}" style="--at:${num(share(m))}">${esc(tickLabel(m, input.lang))}</span>`).join('')}</div>`;
  const rules = model.ticks.filter((m) => m > model.from && m < model.to).slice(0, 4).map((m, i) => `--r${i + 1}:${num(share(m) * 100)}%`).join(';');

  /* phones and tablets, Hindi: "सुबह" and "शाम" once, over the two columns */
  const parts = input.lang === 'hi' && model.days.some((d) => d.lanes.some((l) => l.blocks.some((b) => !b.onLeave && columnSays(b, input.lang))))
    ? `<p class="wk-parts" aria-hidden="true"><span>${PARTS_HI[0]}</span><span>${PARTS_HI[1]}</span></p>` : '';

  /* "Book" stands once: at the end of today, or of the next open day while nothing is left of today (the minute clock's .is-done) */
  const open = model.days.filter((d) => d.lanes.some((l) => l.blocks.some((b) => !b.onLeave)));
  const next = open.find((d) => d.offset > 0);
  const days = model.days.map((day) => {
    const today = day.offset === 0;
    const marked = today && input.live;
    /* "Wed" over "23", as a calendar writes it; where a month begins, "1 Jan" */
    const name = fill(esc(input.words.dayDate), {
      day: marked ? `<span class="wk-pill">${esc(input.words.today)}</span>` : `<span class="wk-dn">${esc(input.words.days[day.dow] ?? '')}</span>`,
      date: `<span class="wk-dt">${day.date}</span>${day.month ? ` <span class="wk-dm">${esc(day.month)}</span>` : ''}`,
    });
    const head = `<p class="wk-head"><span class="wk-dd">${name}</span><span class="va-sr">, ${esc(day.long)}</span></p>`;
    let track: string;
    if (day.closed) {
      track = `<div class="wk-track"><p class="wk-closed">${esc(input.words.closed)}</p></div>`;
    } else {
      const lanes = day.lanes.map((lane) =>
        `<div class="wk-lane wk-lane--${lane.role}${lane.blocks.some((b) => b.onLeave) ? ' has-leave' : ''}"${lane.blocks.length && !lane.blocks.some(isLate) ? ` data-none="${esc(input.words.noEvening)}"` : ''}>`
        + (lane.blocks.length ? `<span class="wk-disc wk-disc--lane" aria-hidden="true">${esc(input.doctors.find((d) => d.role === lane.role)!.letter)}</span>` : '')
        + `${lane.blocks.map((b) => renderBlock(input, model, day, b, k++)).join('')}</div>`).join('');
      const mark = today && live.shown
        ? `<div class="wk-now${live.open ? '' : ' is-off'}" style="--now:${num(live.at)}"><span class="wk-now-line" aria-hidden="true"></span><span class="wk-now-chip">${esc(live.chip)}</span></div>`
        : '';
      track = `<div class="wk-track">${mark}${lanes}</div>`;
      if (input.book && open.includes(day) && (today || day === next)) {
        track += `<a class="wk-book${today ? '' : ' wk-book--next'}" ${bookDay(input.book, day)}>${esc(input.book.label)}<span class="va-sr">, ${esc(day.long)}</span></a>`;
      }
    }
    const cls = `wk-day${today ? ' is-today' : ''}${day.closed ? ' is-closed' : ''}${today && live.open ? ' is-live' : ''}${today && !live.left ? ' is-done' : ''}`;
    return `<li class="${cls}" style="--i:${day.offset}" data-date="${day.dateKey}">${head}${track}</li>`;
  }).join('');

  return `${legend}<div class="wk-grid${input.doctors.length === 1 ? ' is-one' : ''}" data-wk-date="${model.dateKey}" style="${rules}">${axis}${parts}<ol class="wk-days" role="list">${days}</ol></div>`;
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
  first.classList.toggle('is-done', !s.left);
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
