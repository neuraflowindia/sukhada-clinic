/* week-finder.ts — what the week finder does with a date (chunk 16 plan §6.2). It fills the two lists with the days that
   exist and have come (lib/week-dates.ts, today in India), and once both are chosen: the pearl goes to her week, the
   answer says where she is and what comes next, and every stop shows her dates. The words are there at once; only their
   dates fade in, row after row. When a change of month takes away the day she chose, the day is emptied and asked for
   again: the page never moves her day by itself. Nothing is kept: the lists are emptied when the page is left. */
import { PREGNANCY } from '../../data/women-bands';
import { dayNumber, dayText, daysOf, monthText, monthsBack, placeOf, rangeText, stopDays, todayOf } from '../../lib/week-dates';
import { onMinute } from '../../scripts/clock-hook';
import type { Lang } from '../../lib/types';

type Text = 'dates' | 'weeksDays' | 'weeksDay' | 'weeksOnly' | 'early' | 'earlyNext' | 'today' | 'now' | 'next' | 'unseen' | 'late' | 'dayAgain' | 'tagNow' | 'tagNext';
type Say = Record<Text, string> & { lang: Lang; stops: string[] };
const fill = (text: string, vars: Record<string, string | number>): string => text.replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all));

export function setupWeekFinder(root: HTMLElement): void {
  const say = JSON.parse(root.dataset.say ?? 'null') as Say | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-wf-form]'), day = find<HTMLSelectElement>('[data-wf-in="day"]'), month = find<HTMLSelectElement>('[data-wf-in="month"]');
  const out = find('[data-wf-out]'), call = find('[data-wf-call]'), wheel = root.querySelector<SVGElement>('.ww');
  const big = wheel?.querySelector('.ww-big');
  if (!say || !form || !day || !month || !out || !call || !wheel || !big) return;
  const rows = [...root.querySelectorAll<HTMLElement>('[data-wf-row]')];
  let today = 0;

  const option = (value: string, text: string): HTMLOptionElement => new Option(text, value);
  const chosenMonth = (): { y: number; m: number } | null => { const [y, m] = month!.value.split('-').map(Number); return y && m ? { y, m } : null; };

  function lists(): void {
    const had = month!.value;
    month!.replaceChildren(option('', ''), ...monthsBack(today).map((x) => option(`${x.y}-${x.m}`, monthText(x, say!.lang))));
    month!.value = had;
    days();
  }
  /** the days of the chosen month (every day a month can have, until one is chosen); true: the chosen day had to go */
  function days(): boolean {
    const had = day!.value, m = chosenMonth();
    const list = m ? daysOf(m, today) : Array.from({ length: 31 }, (_, i) => i + 1);
    day!.replaceChildren(option('', ''), ...list.map((d) => option(String(d), String(d))));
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
    wheel!.style.setProperty('--n', String(Math.min(n, PREGNANCY.due)));
    big!.textContent = at ? String(at.weeks) : '';
    wheel!.classList.toggle('ww--blank', !at);

    /* the answer: its first sentence is what she asked */
    const lines: string[] = [];
    if (again) lines.push(say!.dayAgain);
    else if (at?.state === 'late') lines.push(say!.late);
    else if (at?.state === 'early') lines.push(say!.early, fill(say!.earlyNext, range(0)));
    else if (at) {
      const time = fill(at.days === 0 ? say!.weeksOnly : at.days === 1 ? say!.weeksDay : say!.weeksDays, { w: at.weeks, d: at.days });
      lines.push(fill(say!.today, { time, due: dayText(start! + PREGNANCY.due, today, say!.lang) }));
      if (at.now !== null) lines.push(fill(say!.now, { stop: say!.stops[at.now]!, to: range(at.now).to }));
      if (at.next !== null) lines.push(fill(say!.next, { stop: say!.stops[at.next]!, ...range(at.next) }));
      if (at.unseen) lines.push(say!.unseen);
    }
    out!.replaceChildren(...lines.map((text, i) => { const el = document.createElement(i ? 'span' : 'b'); el.textContent = i ? ` ${text}` : text; return el; }));
    call!.hidden = at?.state !== 'late';

    /* the stops: her dates, and where she stands among them; nothing of it once she is past the last */
    const dated = !!at && at.state !== 'late';
    rows.forEach((row, i) => {
      const cell = row.querySelector<HTMLElement>('[data-wf-dates]')!, tag = row.querySelector<HTMLElement>('[data-wf-tag]')!;
      const text = dated ? fill(say!.dates, range(i)) : '';
      if (cell.textContent !== text) {
        cell.textContent = text;
        cell.style.setProperty('--i', String(i));
        cell.toggleAttribute('data-new', true);
      }
      const here = dated && at.now === i ? 'now' : dated && at.next === i ? 'next' : '';
      if (here) row.dataset.at = here; else delete row.dataset.at;
      tag.hidden = !here;
      tag.textContent = here === 'now' ? say!.tagNow : here === 'next' ? say!.tagNext : '';
    });
    void root.offsetWidth;
    rows.forEach((row) => row.querySelector('[data-wf-dates]')!.removeAttribute('data-new'));
  }

  day.addEventListener('change', () => show(false));
  month.addEventListener('change', () => show(days()));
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
