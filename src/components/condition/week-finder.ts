/* week-finder.ts — what the week finder does with a date (chunk 16 plan §6.2). It fills the two lists with the days that
   exist and have come (lib/week-dates.ts, today in India), and once both are chosen: the pearl goes to her week, the
   answer says in one large sentence where she is and what is due, and every stop shows her dates. The words are there at
   once; only their dates fade in, row after row. Until then, and again when a date is taken away, the dial, the sentence
   and the first row show the example the page was built with. When a change of month takes away the day she chose, the day is emptied and asked for
   again: the page never moves her day by itself. Nothing is kept: the lists are emptied when the page is left. */
import { PREGNANCY } from '../../data/women-bands';
import { dayNumber, dayText, daysOf, monthText, monthsBack, placeOf, rangeText, stopDays, todayOf } from '../../lib/week-dates';
import { onMinute } from '../../scripts/clock-hook';
import { env } from '../../scripts/env';
import type { Lang } from '../../lib/types';

type Text = 'dates' | 'weeksDays' | 'weeksDay' | 'weeksOnly' | 'early' | 'earlyNext' | 'you' | 'now' | 'next' | 'after' | 'when' | 'due' | 'unseen' | 'late' | 'dayAgain' | 'day' | 'month' | 'tagNow' | 'tagNext';
type Say = Record<Text, string> & { lang: Lang; stops: string[] };
const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all));

/** a day and its month never part at the end of a line */
const dated = (text: string): string => text.replace(/(\d) (?=\p{L})/gu, '$1\u00a0');
/** a line of the answer: the first in bold, what is due in it kept together */
function line(text: string | [string, string], i: number): HTMLElement {
  const el = document.createElement(i ? 'span' : 'b');
  if (typeof text === 'string') el.textContent = i ? ` ${dated(text)}` : text;
  else {
    const due = document.createElement('span');
    due.textContent = text[1];
    el.append(`${text[0]} `, due);
  }
  return el;
}

export function setupWeekFinder(root: HTMLElement): void {
  const say = JSON.parse(root.dataset.say ?? 'null') as Say | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-wf-form]'), day = find<HTMLSelectElement>('[data-wf-in="day"]'), month = find<HTMLSelectElement>('[data-wf-in="month"]');
  const out = find('[data-wf-out]'), call = find('[data-wf-call]'), wheel = root.querySelector<SVGElement>('.ww');
  const big = wheel?.querySelector('.ww-big');
  if (!say || !form || !day || !month || !out || !wheel || !big) return;
  const example = { n: wheel.style.getPropertyValue('--n'), big: big.textContent, said: [...out.childNodes].map((x) => x.cloneNode(true)) };
  const rows = [...root.querySelectorAll<HTMLElement>('[data-wf-row]')];
  let today = 0;

  const option = (value: string, text: string): HTMLOptionElement => new Option(text, value);
  const chosenMonth = (): { y: number; m: number } | null => { const [y, m] = month!.value.split('-').map(Number); return y && m ? { y, m } : null; };

  function lists(): void {
    const had = month!.value;
    month!.replaceChildren(option('', say!.month), ...monthsBack(today).map((x) => option(`${x.y}-${x.m}`, monthText(x, say!.lang))));
    month!.value = had;
    days();
  }
  /** the days of the chosen month (every day a month can have, until one is chosen); true: the chosen day had to go */
  function days(): boolean {
    const had = day!.value, m = chosenMonth();
    const list = m ? daysOf(m, today) : Array.from({ length: 31 }, (_, i) => i + 1);
    day!.replaceChildren(option('', say!.day), ...list.map((d) => option(String(d), String(d))));
    const still = !had || list.includes(Number(had));
    day!.value = still ? had : '';
    return !still;
  }

  function show(again: boolean): void {
    const m = chosenMonth(), d = Number(day!.value);
    const start = m && d ? dayNumber(m.y, m.m, d) : null;
    const n = start === null ? 0 : today - start;
    const at = start === null ? null : placeOf(n);
    const range = (stop: number): { from: string; to: string } => { const [a, b] = stopDays(start!, stop); return rangeText(a, b, today, say!.lang); };

    /* the wheel */
    if (at) root.dataset.moves = '';
    wheel!.style.setProperty('--n', at ? String(Math.min(n, PREGNANCY.due)) : example.n);
    big!.textContent = at ? String(at.weeks) : example.big;

    /* the answer: its first sentence is what she asked */
    const lines: (string | [string, string])[] = [];
    if (again) lines.push(say!.dayAgain);
    else if (at?.state === 'late') lines.push(say!.late);
    else if (at?.state === 'early') lines.push(say!.early, fill(say!.earlyNext, range(0)));
    else if (at) {
      const time = fill(at.days === 0 ? say!.weeksOnly : at.days === 1 ? say!.weeksDay : say!.weeksDays, { w: at.weeks, d: at.days });
      const you = fill(say!.you, { time }), due = fill(say!.due, { due: dayText(start! + PREGNANCY.due, today, say!.lang) });
      const stop = (i: number): string => say!.stops[i]!;
      if (at.now !== null) {
        lines.push([you, fill(say!.now, { stop: stop(at.now) })]);
        if (at.next !== null) lines.push(fill(say!.after, { stop: stop(at.next), ...range(at.next) }));
      } else if (at.next !== null) lines.push([you, fill(say!.next, { stop: stop(at.next) })], fill(say!.when, range(at.next)));
      else lines.push(you);
      lines.push(due);
      if (at.unseen) lines.push(say!.unseen);
    }
    const said = lines.length ? lines.map(line) : example.said.map((x) => x.cloneNode(true));
    /* what already stands there is not written, and so not read out, again */
    if (said.map((x) => x.textContent).join('') !== out!.textContent) out!.replaceChildren(...said);
    out!.dataset.state = again ? 'again' : at ? at.state : 'example';
    if (call) call.hidden = at?.state !== 'late';

    /* the stops: her dates, and where she stands among them; nothing of it once she is past the last */
    const known = !!at && at.state !== 'late';
    rows.forEach((row, i) => {
      const cell = row.querySelector<HTMLElement>('[data-wf-dates]')!, tag = row.querySelector<HTMLElement>('[data-wf-tag]')!;
      const text = known ? fill(say!.dates, range(i)) : '';
      if (cell.textContent !== text) {
        cell.textContent = text;
        cell.style.setProperty('--i', String(i));
        cell.toggleAttribute('data-new', true);
      }
      const here = known && at.now === i ? 'now' : known && at.next === i ? 'next' : '';
      if (here) row.dataset.at = here;
      else if (!at && !again && row.hasAttribute('data-wf-example')) row.dataset.at = 'example';
      else delete row.dataset.at;
      tag.hidden = !here;
      tag.textContent = here === 'now' ? say!.tagNow : here === 'next' ? say!.tagNext : '';
    });
    void root.offsetWidth;
    rows.forEach((row) => row.querySelector('[data-wf-dates]')!.removeAttribute('data-new'));
  }

  /** both are chosen: the answer is brought in, if it is off the screen */
  const bring = (): void => {
    if (day.value && month.value) requestAnimationFrame(() => requestAnimationFrame(() => out.scrollIntoView({ block: 'nearest', behavior: env.reduce ? 'auto' : 'smooth' })));
  };
  /* how tall the dial's column is, for the place where it stays */
  const side = form.parentElement!;
  new ResizeObserver(() => root.style.setProperty('--wf-h', `${side.offsetHeight}px`)).observe(side);
  day.addEventListener('change', () => { show(false); bring(); });
  month.addEventListener('change', () => { show(days()); bring(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  window.addEventListener('pagehide', () => { form.reset(); day.value = month.value = ''; delete root.dataset.moves; days(); show(false); });
  /* the lists follow the day: a page left open overnight counts from the new today */
  onMinute((now) => {
    const t = todayOf(now);
    if (t === today) return;
    today = t;
    lists();
    show(false);
  });
}
