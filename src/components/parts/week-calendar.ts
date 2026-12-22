/* week-calendar.ts — the week calendar's model and markup (chunk 05 plan §7.4, D-047), shared by the server and the
   browser so the two always draw the same board.
     buildWeek(input, now)   the next seven days from today in India time (the clinic's zone, via lib/clock.ts):
                             each shown doctor's sessions per day after holidays and leave, the time axis, the "now"
     renderWeek(input, now)  the board's inner markup as one HTML string (the legend, the axis, the seven days; a sitting
                             of today that has ended is quiet, kept true by the minute clock)
     nowState(input, now)    where the "now" mark sits and what its chip says (the minute update)
     mountWeekCalendars()    the browser half: re-renders a board whose day differs from the server's (a cached page),
                             moves the "now" mark once a minute through the site's shared minute clock while the board
                             is on the screen (scripts/clock-hook.ts; it also sleeps on hidden tabs).
   Reusable: Home shows both doctors; a doctor's page (chunk 06) passes one doctor and gets one lane.
   Words arrive already in the page's language (site.t); times are written by lib/clock.ts's formatters, so the
   board, the doctors' cards and the top line say the same thing. Nothing here touches [data-clock] (clock-client's). */

import { barTime, formatDate, formatRange, formatTime, fromIndiaLocal, india, sessionsOn, type ClockDoctor } from '../../lib/clock.ts';
import type { DateRange, Holiday, Lang, Role, Session } from '../../lib/types.ts';

const DAY_MS = 86_400_000;

export interface WeekWords {
  boardLabel: string;
  /** "Today" (the first column's pill) */
  today: string;
  /** "Closed" (Sunday, a closed holiday) */
  closed: string;
  /** "On leave" */
  onLeave: string;
  /** "Now {time}" */
  now: string;
  /** "{day} {date}" ("Thu 17") */
  dayDate: string;
  /** "{doctor}, {day}, {time}" (a block's readable name) */
  blockLabel: string;
  /** short day names, index 0 = Sunday */
  days: string[];
}

export interface WeekDoctor {
  role: Role;
  /** short name in the page's language ("Dr. Meera") */
  name: string;
  /** full name for the legend ("Dr. Meera Mehta") */
  fullName: string;
  /** Latin monogram for the legend's disc ("MM") */
  initials: string;
  sessions: Session[];
  leave: DateRange[];
  /** what this doctor's Book button does today (bookControl): a booking link, "Call to book" or none */
  book: { href: string; label: string } | null;
}

export interface WeekInput {
  lang: Lang;
  /** only the doctors shown on the site, in order (left lane first) */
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
  /** "Thu 17" */
  short: string;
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
  /** the laptop's broken axis: the longest stretch (2 h or more, whole hours) when no shown doctor ever sits, drawn
      squeezed to GAP_SHARE of the track with a small gap mark (fit review, 16 Dec 2026). Phones keep the straight axis. */
  gap: { from: number; to: number } | null;
  /** the laptop's ticks: each part's ends and the hours between (the straight axis keeps `ticks`) */
  lapTicks: number[];
  days: WeekDay[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const toMin = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fill = (template: string, vars: Record<string, string>) => template.replace(/\{(\w+)\}/g, (whole, k: string) => vars[k] ?? whole);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** an axis label this close to the "now" chip (share of the axis) steps aside under it */
const NEAR = 0.06;
/** the same on the laptop's shorter axis, where the chip is two lines tall (≈ 34 px on a 236–310 px track; Hindi's
    "अभी / सुबह / 10:40" three lines) */
const nearL = (lang: Lang) => (lang === 'hi' ? 0.15 : 0.1);
const num = (n: number) => String(Math.round(n * 10000) / 10000);
/** the squeezed gap's share of the laptop track */
const GAP_SHARE = 0.15;

/** Where a minute sits along the track, 0–1: straight (phones) or with the gap squeezed (laptops). */
export function axisShare(model: Pick<WeekModel, 'from' | 'to' | 'gap'>, m: number, broken: boolean): number {
  const span = model.to - model.from;
  const g = model.gap;
  if (!broken || !g) return (m - model.from) / span;
  const k = (1 - GAP_SHARE) / (span - (g.to - g.from));
  if (m <= g.from) return (m - model.from) * k;
  if (m >= g.to) return (g.from - model.from) * k + GAP_SHARE + (m - g.to) * k;
  return (g.from - model.from) * k + ((m - g.from) / (g.to - g.from)) * GAP_SHARE;
}

/** The longest whole-hour stretch of 2 h or more inside the day when no shown doctor sits on any day. */
function findGap(input: WeekInput): { from: number; to: number } | null {
  const spans = input.doctors.flatMap((d) => d.sessions.map((s) => [toMin(s.from), toMin(s.to)] as const)).sort((x, y) => x[0] - y[0]);
  let gap: { from: number; to: number } | null = null;
  let end = -1;
  for (const [a, b] of spans) {
    if (end >= 0) {
      const gf = Math.ceil(end / 60) * 60;
      const gt = Math.floor(a / 60) * 60;
      if (gt - gf >= 120 && (!gap || gt - gf > gap.to - gap.from)) gap = { from: gf, to: gt };
    }
    end = Math.max(end, b);
  }
  return gap;
}

/** The laptop's ticks around a gap: each part's two ends, and every 3 h between (2 h in a part of 4 h or less). */
function partTicks(from: number, to: number, gap: { from: number; to: number } | null, ticks: number[]): number[] {
  if (!gap) return ticks;
  const out: number[] = [];
  for (const [a, b] of [[from, gap.from], [gap.to, to]] as const) {
    const step = b - a <= 240 ? 120 : 180;
    for (let m = a; b - m >= 90; m += step) out.push(m);
    out.push(b);
  }
  return out;
}

/** A block's own time as markup, short enough for a narrow lane, split where it may wrap: "9:30–" "1:30" (across noon,
    the axis says which part of the day), "6–9" "pm", "5:30–" "8 pm". The part of the day is a span of its own (.wk-part): narrow
    blocks leave it to the axis, so "6–9" keeps to one line; Hindi, whose words for it stand before the hours, always does. */
function blockTime(from: number, to: number, lang: Lang): string {
  const span = (words: string, cls = ''): string => `<span${cls ? ` class="${cls}"` : ''}>${words}</span>`;
  const a = barTime(from, lang, false);
  const b = barTime(to, lang, false);
  if (lang === 'hi') return (a + b).length <= 4 ? span(`${a}–${b}`) : span(`${a}–`) + span(b);
  const pm = (m: number) => Math.floor(m / 60) % 24 >= 12;
  if (pm(from) !== pm(to)) return span(`${a}–`) + span(b);
  const part = pm(to) ? 'pm' : 'am';
  /* whole hours stay together */
  return (a + b).length <= 4 ? `${span(`${a}–${b}`)} ${span(part, 'wk-part')}` : span(`${a}–`) + span(`${b}${span(`\u00A0${part}`, 'wk-part')}`);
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
  const gap = findGap(input);
  const lapTicks = partTicks(from, to, gap, ticks);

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
      short: fill(input.words.dayDate, { day: input.words.days[dow] ?? '', date: String(date) }),
      long: formatDate(dateKey, input.lang, false),
      closed: lanes.every((l) => l.blocks.length === 0),
      lanes,
    });
  }
  return { dateKey: at.dateKey, minutes: at.minutes, from, to, ticks, gap, lapTicks, days };
}

/** "9 am", "12 pm" / Hindi "सुबह 9", "दोपहर 12" (the part of the day keeps Hindi times unambiguous). */
function tickLabel(minutes: number, lang: Lang): string {
  if (lang === 'hi') return formatTime(minutes, lang).replace(/:00 बजे$/, '').replace(/ बजे$/, '');
  return barTime(minutes, lang);
}

/** A tick's label as markup: a Hindi part of the day ("सुबह 9") gets its word in its own span, so a phone can stack it
    over the number (the phone's axis is too narrow for "सुबह 9" beside "दोपहर 12"). */
function tickHtml(label: string): string {
  const m = /^(\S+) (\d.*)$/.exec(label);
  return m && /[\u0900-\u097F]/.test(m[1]) ? `<span class="wk-tw">${esc(m[1])}</span> <span class="wk-tn">${esc(m[2])}</span>` : esc(label);
}

/** "11:40 am" / Hindi "सुबह 11:40" (the "now" chip). */
function nowTime(minutes: number, lang: Lang): string {
  /* Hindi: the bare clock time ("अभी 3:43"): the part of the day is plain from where the mark sits, and the chip stays on
     one or two lines in the narrow axis gutter */
  if (lang === 'hi') return formatTime(minutes, lang).replace(/ बजे$/, '').replace(/^\S+ (?=\d)/, '');
  return barTime(minutes, lang);
}

export interface NowState {
  /** draw the mark at all (live, and today has sessions) */
  shown: boolean;
  /** 0–1 along the straight axis (phones), clamped */
  at: number;
  /** 0–1 along the laptop's broken axis, clamped */
  cat: number;
  /** a doctor is sitting now: outside the clinic's hours the mark rests unseen (it says nothing useful there) */
  open: boolean;
  chip: string;
}

export function nowState(input: WeekInput, model: WeekModel): NowState {
  const today = model.days[0];
  const shown = input.live && !!today && !today.closed;
  const raw = (model.minutes - model.from) / (model.to - model.from);
  return {
    shown,
    at: Math.min(1, Math.max(0, raw)),
    cat: Math.min(1, Math.max(0, axisShare(model, model.minutes, true))),
    open: shown && today.lanes.some((l) => l.blocks.some((b) => !b.onLeave && model.minutes >= b.from && model.minutes < b.to)),
    chip: fill(input.words.now, { time: nowTime(model.minutes, input.lang) }),
  };
}

/** a sitting of today that has ended: drawn quietly, so nobody comes for hours that have passed */
const isOver = (input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock): boolean =>
  input.live && day.offset === 0 && !b.onLeave && b.to <= model.minutes;

function renderBlock(input: WeekInput, model: WeekModel, day: WeekDay, b: WeekBlock, index: number): string {
  const doc = input.doctors.find((d) => d.role === b.role)!;
  const span = model.to - model.from;
  const ca = axisShare(model, b.from, true);
  const style = `--a:${num((b.from - model.from) / span)};--b:${num((b.to - b.from) / span)};--ca:${num(ca)};--cb:${num(axisShare(model, b.to, true) - ca)};--k:${index}`;
  const cls = `wk-block wk-block--${b.role}${b.onLeave ? ' is-leave' : ''}${b.from >= model.from + span * 0.62 ? ' is-late' : ''}${isOver(input, model, day, b) ? ' is-over' : ''}`;
  if (b.onLeave) {
    /* the usual hours, quiet; "On leave" written in it (no booking) */
    return `<span class="${cls}" style="${style}"><span class="wk-leave">${esc(input.words.onLeave)}</span>`
      + `<span class="va-sr">${esc(fill(input.words.blockLabel, { doctor: doc.name, day: day.long, time: input.words.onLeave }))}</span></span>`;
  }
  const label = fill(input.words.blockLabel, { doctor: doc.name, day: day.long, time: formatRange(b.from, b.to, input.lang) });
  /* the short range in unbreakable pieces, so a narrow block wraps only after the dash (or beside a part of the day) */
  const inner = `<span class="wk-fill" aria-hidden="true"></span><span class="wk-time" aria-hidden="true">${blockTime(b.from, b.to, input.lang)}</span>`;
  if (!doc.book) return `<span class="${cls}" style="${style}">${inner}<span class="va-sr">${esc(label)}</span></span>`;
  return `<a class="${cls} is-link" style="${style}" href="${esc(doc.book.href)}">${inner}`
    + `<span class="va-sr">${esc(label)}. </span><span class="wk-tip">${esc(doc.book.label)}</span></a>`;
}

/** The board's inner markup (everything inside the labelled region). */
export function renderWeek(input: WeekInput, now: Date): string {
  const model = buildWeek(input, now);
  const live = nowState(input, model);
  const span = model.to - model.from;
  const one = input.doctors.length === 1;
  let k = 0;

  const legend = `<ul class="wk-legend" role="list">${input.doctors.map((d) =>
    `<li class="wk-key wk-key--${d.role}"><span class="wk-disc" aria-hidden="true">${esc(d.initials)}</span><span class="wk-key-name">${esc(d.fullName)}</span></li>`).join('')}</ul>`;

  const near = (m: number) => live.open && Math.abs((m - model.from) / span - live.at) < NEAR;
  const underL = (m: number) => live.open && Math.abs(axisShare(model, m, true) - live.cat) < nearL(input.lang);
  /* one axis for both layouts: each tick says where it sits on the straight axis (--at, phones) and on the broken one
     (--cat, laptops), and which layouts show it */
  const all = [...new Set([...model.ticks, ...model.lapTicks])].sort((x, y) => x - y);
  const gapMark = model.gap
    ? `<span class="wk-break" style="--cat:${num(axisShare(model, (model.gap.from + model.gap.to) / 2, true))}"><i></i><i></i><i></i></span>`
    : '';
  const axis = `<div class="wk-axis" aria-hidden="true">${all.map((m, i) => {
    const p = model.ticks.includes(m);
    const l = model.lapTicks.includes(m);
    const at = num((m - model.from) / span);
    const cat = num(axisShare(model, m, true));
    const cls = `wk-tick${p ? '' : ' only-l'}${l ? '' : ' only-p'}${i === 0 ? ' is-first' : i === all.length - 1 ? ' is-last' : ''}${near(m) ? ' is-under' : ''}${underL(m) ? ' is-under-l' : ''}`;
    return `<span class="${cls}" style="--at:${at};--cat:${cat}" data-at="${at}" data-cat="${cat}">${tickHtml(tickLabel(m, input.lang))}</span>`;
  }).join('')}${gapMark}</div>`;
  /* the rules inside each day (functional, neutral): the ticks between the ends — straight (phones, --r*) and, on
     laptops, the broken axis's ticks inside each part (--c*); the gap itself is the break between the column's pieces */
  const inner = (list: number[]) => list.filter((m) => m > model.from && m < model.to && (!model.gap || (m !== model.gap.from && m !== model.gap.to)));
  const rules = [
    ...inner(model.ticks).slice(0, 4).map((m, i) => `--r${i + 1}:${num(((m - model.from) / span) * 100)}%`),
    ...inner(model.lapTicks).slice(0, 4).map((m, i) => `--c${i + 1}:${num(axisShare(model, m, true) * 100)}%`),
    ...(model.gap ? [`--g1:${num(axisShare(model, model.gap.from, true))}`, `--g2:${num(axisShare(model, model.gap.to, true))}`] : []),
  ].join(';');

  const days = model.days.map((day) => {
    const today = day.offset === 0;
    const pill = today && input.live;
    const head = pill
      ? `<p class="wk-head"><span class="wk-pill">${esc(input.words.today)} ${day.date}</span><span class="va-sr">, ${esc(day.long)}</span></p>`
      : `<p class="wk-head"><span class="wk-dd">${esc(day.short)}</span><span class="va-sr">, ${esc(day.long)}</span></p>`;
    let track: string;
    if (day.closed) {
      track = `<div class="wk-track"><p class="wk-closed">${esc(input.words.closed)}</p></div>`;
    } else {
      const lanes = day.lanes.map((lane) =>
        `<div class="wk-lane wk-lane--${lane.role}${lane.blocks.some((b) => b.onLeave) ? ' has-leave' : ''}">${lane.blocks.map((b) => renderBlock(input, model, day, b, k++)).join('')}</div>`).join('');
      const mark = today && live.shown
        ? `<div class="wk-now${live.open ? '' : ' is-off'}" style="--now:${num(live.at)};--cnow:${num(live.cat)}"><span class="wk-now-line" aria-hidden="true"></span><span class="wk-now-chip">${esc(live.chip)}</span></div>`
        : '';
      track = `<div class="wk-track">${lanes}${mark}</div>`;
    }
    const cls = `wk-day${today ? ' is-today' : ''}${day.closed ? ' is-closed' : ''}${today && live.open ? ' is-live' : ''}`;
    return `<li class="${cls}" style="--i:${day.offset}" data-date="${day.dateKey}">${head}${track}</li>`;
  }).join('');

  return `${legend}<div class="wk-grid${one ? ' is-one' : ''}${model.gap ? ' has-gap' : ''}" data-wk-date="${model.dateKey}" style="${rules}">${axis}<ol class="wk-days" role="list">${days}</ol></div>`;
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
  /* today's sittings that have ended step back (the blocks stand in the model's own order) */
  const today = model.days[0];
  if (today) {
    const blocks = body.querySelectorAll<HTMLElement>('.wk-day.is-today .wk-block');
    today.lanes.flatMap((l) => l.blocks).forEach((b, i) => blocks[i]?.classList.toggle('is-over', isOver(input, model, today, b)));
  }
  const mark = body.querySelector<HTMLElement>('.wk-now');
  if (!mark) return;
  const s = nowState(input, model);
  const at = num(s.at);
  const cat = num(s.cat);
  if (mark.style.getPropertyValue('--now') !== at) mark.style.setProperty('--now', at);
  if (mark.style.getPropertyValue('--cnow') !== cat) mark.style.setProperty('--cnow', cat);
  mark.classList.toggle('is-off', !s.open);
  mark.closest('.wk-day')?.classList.toggle('is-live', s.open);
  const chip = mark.querySelector<HTMLElement>('.wk-now-chip');
  if (chip && chip.textContent !== s.chip) chip.textContent = s.chip;
  /* laptops: an axis label steps aside exactly when the chip (two or three lines) would cover it, measured from layout
     sizes, so the entrance's movement does not matter; the server's guess (nearL) holds until then */
  const axis = body.querySelector<HTMLElement>('.wk-axis');
  const lap = window.matchMedia('(min-width: 1100px)').matches;
  const h = axis?.offsetHeight ?? 0;
  const ch = chip?.offsetHeight ?? 0;
  const centre = s.cat * h;
  body.querySelectorAll<HTMLElement>('.wk-tick').forEach((tick) => {
    tick.classList.toggle('is-under', s.open && Math.abs(Number(tick.dataset.at) - s.at) < NEAR);
    const under = !s.open ? false : lap && h && ch
      ? Math.abs(Number(tick.dataset.cat) * h - centre) < (ch + tick.offsetHeight) / 2 + 2
      : Math.abs(Number(tick.dataset.cat) - s.cat) < nearL(input.lang);
    tick.classList.toggle('is-under-l', under);
  });
}

/** Wires every week calendar on the page (safe to call again). `onMinute` is the site's shared minute clock. */
export function mountWeekCalendars(onMinute: MinuteHook, scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>('[data-week]').forEach((board) => {
    if (board.dataset.weekWired) return;
    board.dataset.weekWired = '1';
    const input = readInput(board);
    if (!input) return;

    /* the right day at once, even before the board is seen (again once the fonts have set the chip's size) */
    moveNow(board, input, boardNow(input));
    document.fonts?.ready.then(() => moveNow(board, input, boardNow(input)));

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
