/* number-chart.ts — what the number tool does when a number is typed (chunk 08 plan §4.4, §6 timeline N). It never judges:
   it finds the printed row the number belongs to (src/data/number-bands.ts) and marks it. 200 ms after the last digit
   the instrument shows the number, the raised face goes to the row and the bead to its place on the scale; a new number
   starts from what is on the screen, so quick typing never queues. A small number that would say "take sugar" waits a little
   longer: 32 may be on its way to 320. A number that cannot be right gets no row, only "Please check the number", and
   only once the reader has finished it (left the field, pressed Done or typed too much).
   Which test it was, or where a BP was taken, is asked only where it makes a difference.
   The answer is one large sentence, "Fasting 168: diabetes range. Come this week.", then the row's own steps, call and advice,
   copied from the printed row so that every word stands in the page once, and one button: book, or call. With nothing typed
   the tool shows its example again. Nothing is stored or sent. */
import { BP, BP_HOME, POSSIBLE, SUGAR, bpAnyway, bpBand, depth, possible, sugarAnyway, sugarBand, type BpLimits, type BpPlace, type SugarKind } from '../../data/number-bands';
import { env } from '../../scripts/env';

interface Say {
  names: Record<string, string>;
  tests: Record<string, string>;
  /** a sugar whose test is not chosen: "Blood sugar" */
  any: string;
  yours: string;
  check: string;
  /** HbA1c was chosen, and the number can only be a blood sugar */
  percent: string;
  kinds: string;
  /** what the instrument shows before a number is typed */
  rest: Record<string, string>;
  /** a BP chart's own limits, where they are not every adult's */
  limits?: BpLimits;
}
/** the row, how deep in it the number lies, how the number reads, and the one that stands on the scale */
interface Found { band: string; at: number; text: string; mark: string }

/** "१६२" → "162", "6,1" → "6.1" */
const read = (raw: string): string => raw.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(',', '.').replace(/[^\d.]/g, '');

export function setupNumberChart(root: HTMLElement): void {
  const chart = root.dataset.nc as 'sugar' | 'bp';
  const say = JSON.parse(root.dataset.say ?? 'null') as Say | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-nc-form]'), out = find('[data-nc-out]'), paper = find('[data-nc-paper]'), unit = find('[data-nc-unit]');
  const tests = find('[data-nc-tests]');
  const face = find('[data-nc-face]'), bead = find('[data-nc-bead]');
  if (!say || !form || !out || !paper || !face || !bead) return;
  const inputs = [...form.querySelectorAll<HTMLInputElement>('[data-nc-in]')];
  const kinds = [...root.querySelectorAll<HTMLInputElement>('[data-nc-tests] input')];
  const rows = [...root.querySelectorAll<HTMLElement>('.nc-row')];
  const figure = (name: string): HTMLElement | null => root.querySelector(`[data-nc-figure="${name}"]`);
  const kind = (): string | null => kinds.find((k) => k.checked)?.value ?? null;

  /** the number(s), or what stands in the way: nothing typed, still typing, the test not chosen, or impossible */
  function look(): Found | 'empty' | 'more' | 'kind' | 'wrong' | 'percent' {
    const typed = inputs.map((i) => read(i.value)), k = kind();
    if (typed.every((v) => !v)) return 'empty';
    if (chart === 'sugar') {
      const n = Number(typed[0]), test = k as SugarKind | null, band = test ? sugarBand(test, n) : sugarAnyway(n);
      if (band) {
        const of = test ?? 'after';
        return { band, at: depth(n, SUGAR[band][of]!, POSSIBLE[of]), text: `${test ? say!.tests[test] : say!.any} ${typed[0]}${test === 'hba1c' ? '%' : ''}`, mark: typed[0]! };
      }
      if (!test) return Number.isNaN(n) || n > POSSIBLE.fasting[1] ? 'wrong' : 'kind';
      if (test === 'hba1c' && possible('fasting', n) && !possible('hba1c', n)) return 'percent';
      return n > POSSIBLE[test][1] || Number.isNaN(n) ? 'wrong' : 'more';
    }
    if (typed.some((v) => !v)) return 'more';
    const [upper, lower] = typed.map(Number) as [number, number];
    if (upper > POSSIBLE.upper[1] || lower > POSSIBLE.lower[1]) return 'wrong';
    if (!possible('upper', upper) || !possible('lower', lower) || upper <= lower) return 'more';
    const limits: BpLimits = say!.limits ?? (k === 'home' ? BP_HOME : BP);
    const hit = say!.limits || k ? bpBand(upper, lower, limits) : bpAnyway(upper, lower);
    if (!hit) return 'kind';
    const row = limits[hit.band]!, where = k ? `${say!.tests[k as BpPlace]} ` : '';
    return { band: hit.band, at: hit.by === 'upper' ? depth(upper, row.upper, POSSIBLE.upper) : depth(lower, row.lower!, POSSIBLE.lower), text: `${where}${upper}/${lower}`, mark: String(hit.by === 'upper' ? upper : lower) };
  }

  /** the raised face and the marker go to the row (also after a resize) */
  let now: Found | null = null;
  function place(): void {
    if (!now) return;
    const row = rows.find((r) => r.dataset.band === now!.band)!;
    const top = row.getBoundingClientRect().top - paper!.getBoundingClientRect().top, h = row.offsetHeight;
    face!.style.setProperty('--y', `${top}px`);
    face!.style.setProperty('--h', `${h}px`);
    root.style.setProperty('--face-tone', getComputedStyle(row).getPropertyValue('--tone'));
    /* the marker keeps clear of the row's two ends, so it never stands between two rows */
    bead!.style.setProperty('--by', `${top + 18 + (h - 36) * now.at}px`);
    bead!.textContent = now.mark;
  }

  /** the large sentence with how soon to come, then what the printed row says: its steps (open here), its call, the rest; then the one button */
  let said = '';
  function answer(line: string, row: HTMLElement): Node[] {
    const p = document.createElement('p'), b = document.createElement('b'), soon = row.querySelector('.nc-soon')?.textContent;
    p.className = 'nc-line';
    b.append(line);
    if (soon) { const s = document.createElement('span'); s.textContent = soon; b.append(' ', s); }
    p.append(b);
    const act = row.dataset.act ? root.querySelector<HTMLTemplateElement>(`template[data-nc-act="${row.dataset.act}"]`)?.content.cloneNode(true) : undefined;
    return [p, ...[...(row.querySelector('.nc-do')?.children ?? [])].map((x) => (x.querySelector('.nc-steps') ?? x).cloneNode(true)), ...(act ? [act] : [])];
  }

  function show(done: boolean): void {
    const typed = inputs.map((i) => read(i.value)), none = typed.every((v) => !v);
    root.toggleAttribute('data-rest', none);
    inputs.forEach((i, n) => {
      const f = figure(i.dataset.ncIn!), text = none ? say!.rest[i.dataset.ncIn!] ?? '' : (typed[n] ?? '').slice(0, 4);
      if (f && f.textContent !== text) f.textContent = text;
    });
    const k = kind();
    if (k) root.dataset.kind = k;
    if (unit) unit.textContent = k === 'hba1c' ? '%' : 'mg/dL';
    const r = look();
    const found = typeof r === 'object' ? r : null;
    const had = now;
    now = found;
    root.toggleAttribute('data-ask', r === 'kind');
    rows.forEach((row) => row.toggleAttribute('data-on', row.dataset.band === found?.band));
    if (found) {
      place();
      /* the first answer appears where it belongs; from then on it travels */
      if (had) root.dataset.moves = '';
      root.dataset.band = found.band;
    } else {
      delete root.dataset.band;
      delete root.dataset.moves;
      root.style.removeProperty('--face-tone');
    }
    const wrong = r === 'wrong' || r === 'percent' || (r === 'more' && done && typed.every(Boolean));
    const line = found ? say!.yours.replace('{number}', found.text).replace('{band}', say!.names[found.band]!) : r === 'kind' ? say!.kinds : r === 'percent' ? say!.percent : wrong ? say!.check : '';
    if (said !== line) {
      said = line;
      out!.replaceChildren(...(found ? answer(line, rows.find((row) => row.dataset.band === found.band)!) : line ? [line] : []));
    }
    out!.dataset.state = wrong ? 'check' : found ? 'found' : r === 'kind' ? 'ask' : '';
    inputs.forEach((i) => (wrong ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid')));
  }

  /** the keyboard is gone, or the test is chosen: what comes next is brought in, if it is off the screen */
  const bring = (): void => (root.hasAttribute('data-ask') ? tests : now && out)?.scrollIntoView({ block: 'nearest', behavior: env.reduce ? 'auto' : 'smooth' });

  let wait = 0;
  inputs.forEach((i, n) => {
    i.addEventListener('input', () => {
      clearTimeout(wait);
      const r = look(), early = chart === 'sugar' && typeof r === 'object' && r.band === 'low';
      wait = window.setTimeout(() => show(false), early ? 900 : 200);
    });
    i.addEventListener('blur', (e) => {
      clearTimeout(wait);
      show(!inputs.includes(e.relatedTarget as HTMLInputElement));
    });
    i.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const next = inputs[n + 1];
      if (next && !next.value) { next.focus(); return; }
      i.blur();
      window.setTimeout(bring, 120);
    });
  });
  kinds.forEach((k) => k.addEventListener('change', () => { show(true); bring(); }));
  form.addEventListener('submit', (e) => e.preventDefault());
  new ResizeObserver(() => { delete root.dataset.moves; place(); }).observe(paper);
  /* a number the browser kept from before (back, reload) is read again */
  if (inputs.some((i) => i.value) || kinds.some((k) => k.checked)) show(true);
}
