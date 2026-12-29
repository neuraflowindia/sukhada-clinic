/* number-chart.ts — what the number tool does when a range is chosen (nothing is typed).
   It never judges: a tap on the scale names a printed row, and that row answers. The instrument shows a reading of the range,
   the raised face goes to the row in the chart below and the bead to its place on the scale; a new choice starts from what is
   on the screen, so quick taps never queue.
   Another test (or place) has ranges of its own: the row stays chosen where that test has it; HbA1c has neither "low" nor "very
   high", so there the nearest row takes over.
   The answer is the row's name in one large line with how soon to come, then the row's own steps, call and advice, copied from
   the printed row, and one button: book, or call. The table is folded under one line: the face finds its row again when the
   table is opened. Nothing is stored or sent. */
import { env } from '../../scripts/env';

export function setupNumberChart(root: HTMLElement): void {
  /** what the instrument shows, by test (or place) and by row */
  const shows = JSON.parse(root.dataset.shows ?? 'null') as Record<string, Record<string, string[]>> | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-nc-form]'), pick = find('[data-nc-pick]'), out = find('[data-nc-out]'), paper = find('[data-nc-paper]');
  const face = find('[data-nc-face]'), bead = find('[data-nc-bead]'), unit = find('[data-nc-unit]');
  if (!shows || !form || !pick || !out || !paper || !face || !bead) return;
  const kinds = [...root.querySelectorAll<HTMLInputElement>('[data-nc-tests] input')];
  const picks = [...pick.querySelectorAll<HTMLInputElement>('input')];
  const rows = [...root.querySelectorAll<HTMLElement>('.nc-row')];
  const figures = [...root.querySelectorAll<HTMLElement>('[data-nc-figure]')];

  /** the raised face and the marker go to the row (also after a resize) */
  let now: HTMLElement | null = null;
  function place(): void {
    if (!now) return;
    const top = now.getBoundingClientRect().top - paper!.getBoundingClientRect().top, h = now.offsetHeight;
    face!.style.setProperty('--y', `${top}px`);
    face!.style.setProperty('--h', `${h}px`);
    root.style.setProperty('--face-tone', getComputedStyle(now).getPropertyValue('--tone'));
    bead!.style.setProperty('--by', `${top + h / 2}px`);
  }

  /** the large line with how soon to come, then what the printed row says: its steps, its call, the rest; then the one button */
  function answer(row: HTMLElement): Node[] {
    const p = document.createElement('p'), b = document.createElement('b'), soon = row.querySelector('.nc-soon')?.textContent;
    p.className = 'nc-line';
    b.append(row.querySelector('.nc-name b')!.textContent!);
    if (soon) { const s = document.createElement('span'); s.textContent = soon; b.append(' ', s); }
    p.append(b);
    const act = row.dataset.act ? root.querySelector<HTMLTemplateElement>(`template[data-nc-act="${row.dataset.act}"]`)?.content.cloneNode(true) : undefined;
    return [p, ...[...(row.querySelector('.nc-do')?.children ?? [])].map((x) => x.cloneNode(true)), ...(act ? [act] : [])];
  }

  /** the row that is chosen, or the nearest one this test has */
  function chosen(has: Record<string, string[]>): HTMLInputElement {
    const at = Math.max(0, picks.findIndex((p) => p.checked));
    const near = picks.filter((p) => p.value in has).sort((a, b) => Math.abs(picks.indexOf(a) - at) - Math.abs(picks.indexOf(b) - at))[0]!;
    near.checked = true;
    return near;
  }

  function show(): void {
    const kind = kinds.find((k) => k.checked)?.value, has = shows![kind ?? 'reading']!;
    picks.forEach((p) => { p.closest('label')!.hidden = !(p.value in has); });
    const band = chosen(has).value, row = rows.find((r) => r.dataset.band === band)!, had = now;
    if (kind) { root.dataset.kind = kind; pick!.dataset.of = kind; }
    if (unit) unit.textContent = kind === 'hba1c' ? '%' : 'mg/dL';
    figures.forEach((f, i) => { f.textContent = has[band]![i]!; });
    bead!.textContent = has[band]![0]!;
    rows.forEach((r) => r.toggleAttribute('data-on', r === row));
    now = row;
    place();
    /* the first choice appears where it belongs; from then on it travels */
    if (had) root.dataset.moves = '';
    root.dataset.band = band;
    if (had !== row) out!.replaceChildren(...answer(row));
  }

  [...kinds, ...picks].forEach((x) => x.addEventListener('change', () => {
    show();
    out.scrollIntoView({ block: 'nearest', behavior: env.reduce ? 'auto' : 'smooth' });   // a long scale on a small phone: the answer is brought in
  }));
  form.addEventListener('submit', (e) => e.preventDefault());
  const again = (): void => { delete root.dataset.moves; place(); };
  new ResizeObserver(again).observe(paper);
  find('.nc-all')?.addEventListener('toggle', again);
  /* a choice the browser kept from before (back, reload) is answered again */
  if ([...kinds, ...picks].some((x) => x.checked !== x.defaultChecked)) show();
}
