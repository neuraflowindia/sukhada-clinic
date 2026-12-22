/* number-chart.ts — what the number chart does when a number is typed (chunk 08 plan §4.4, §6 timeline N). It never judges:
   it finds the printed row the number belongs to (src/data/number-bands.ts) and marks it. 200 ms after the last digit
   the instrument shows the number, the raised face goes to the row and the bead to its place on the scale; a new number
   starts from what is on the screen, so quick typing never queues. A number that cannot be right gets no row, only
   "Please check the number", and only once the reader has finished it (left the field, pressed Done or typed too much).
   The answer under the number says the test, the row and the row's own advice. Nothing is stored or sent. */
import { BP, POSSIBLE, SUGAR, bpBand, depth, possible, sugarBand, type BpLimits, type SugarKind } from '../../data/number-bands';
import { env } from '../../scripts/env';

interface Say { names: Record<string, string>; does: Record<string, string>; calls: string[]; tests: Record<string, string>; yours: string; check: string; kinds: string; /** a BP chart's own limits, where they are not every adult's */ limits?: BpLimits }
/** the row, how deep in it the number lies, and how the number reads */
interface Found { band: string; at: number; text: string }

/** "१६२" → "162", "6,1" → "6.1" */
const read = (raw: string): string => raw.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).replace(',', '.').replace(/[^\d.]/g, '');

export function setupNumberChart(root: HTMLElement): void {
  const chart = root.dataset.nc as 'sugar' | 'bp';
  const say = JSON.parse(root.dataset.say ?? 'null') as Say | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-nc-form]'), out = find('[data-nc-out]'), paper = find('[data-nc-paper]'), unit = find('[data-nc-unit]');
  const callButton = find('[data-nc-call]');
  const face = find('[data-nc-face]'), bead = find('[data-nc-bead]');
  if (!say || !form || !out || !paper || !face || !bead) return;
  const inputs = [...form.querySelectorAll<HTMLInputElement>('[data-nc-in]')];
  const kinds = [...root.querySelectorAll<HTMLInputElement>('[data-nc-heads] input')];
  const rows = [...root.querySelectorAll<HTMLElement>('.nc-row')];
  const figure = (name: string): HTMLElement | null => root.querySelector(`[data-nc-figure="${name}"]`);
  const kind = (): SugarKind | null => (kinds.find((k) => k.checked)?.value as SugarKind | undefined) ?? null;

  /** the number(s), or what stands in the way: nothing typed, still typing, the test not chosen, or impossible */
  function look(): Found | 'empty' | 'more' | 'kind' | 'wrong' {
    const typed = inputs.map((i) => read(i.value));
    if (typed.every((v) => !v)) return 'empty';
    if (chart === 'sugar') {
      const k = kind(), n = Number(typed[0]);
      if (!k) return 'kind';
      const band = sugarBand(k, n);
      if (!band) return n > POSSIBLE[k][1] || Number.isNaN(n) ? 'wrong' : 'more';
      return { band, at: depth(n, SUGAR[band][k]!, POSSIBLE[k]), text: `${say!.tests[k]} ${typed[0]}${k === 'hba1c' ? '%' : ''}` };
    }
    if (typed.some((v) => !v)) return 'more';
    const [upper, lower] = typed.map(Number) as [number, number];
    if (upper > POSSIBLE.upper[1] || lower > POSSIBLE.lower[1]) return 'wrong';
    if (!possible('upper', upper) || !possible('lower', lower)) return 'more';
    const limits: BpLimits = say!.limits ?? BP;
    const hit = bpBand(upper, lower, limits);
    if (!hit) return 'more';
    const row = limits[hit.band]!;
    return { band: hit.band, at: hit.by === 'upper' ? depth(upper, row.upper, POSSIBLE.upper) : depth(lower, row.lower!, POSSIBLE.lower), text: `${upper}/${lower}` };
  }

  /** the raised face and the bead go to the row (also after a resize) */
  let now: Found | null = null;
  function place(): void {
    if (!now) return;
    const row = rows.find((r) => r.dataset.band === now!.band)!;
    const top = row.getBoundingClientRect().top - paper!.getBoundingClientRect().top, h = row.offsetHeight;
    face!.style.setProperty('--y', `${top}px`);
    face!.style.setProperty('--h', `${h}px`);
    root.style.setProperty('--face-tone', getComputedStyle(row).getPropertyValue('--tone'));
    /* the bead keeps clear of the row's two ends, so it never stands between two rows */
    bead!.style.setProperty('--by', `${top + 14 + (h - 28) * now.at}px`);
  }

  function show(done: boolean): void {
    const typed = inputs.map((i) => read(i.value));
    inputs.forEach((i, n) => { const f = figure(i.dataset.ncIn!); if (f && f.textContent !== typed[n]) f.textContent = (typed[n] ?? '').slice(0, 4); });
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
    }
    const wrong = r === 'wrong' || (r === 'more' && done && typed.every(Boolean));
    const line = found ? say!.yours.replace('{number}', found.text).replace('{band}', say!.names[found.band]!) : r === 'kind' ? say!.kinds : wrong ? say!.check : '';
    const does = found ? say!.does[found.band]! : '';
    if (out!.textContent !== `${line}${does && ` ${does}`}`) {
      const name = document.createElement('b'), rest = document.createElement('span');
      name.textContent = line;
      rest.textContent = does && ` ${does}`;
      out!.replaceChildren(...(line ? [name, ...(does ? [rest] : [])] : []));
    }
    if (callButton) callButton.hidden = !found || !say!.calls.includes(found.band);
    out!.dataset.state = wrong ? 'check' : found ? 'found' : '';
    inputs.forEach((i) => (wrong ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid')));
  }

  let wait = 0;
  inputs.forEach((i, n) => {
    i.addEventListener('input', () => {
      clearTimeout(wait);
      wait = window.setTimeout(() => show(false), 200);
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
      /* the keyboard is gone: if the row is off the screen, bring it in */
      window.setTimeout(() => rows.find((r) => r.hasAttribute('data-on'))?.scrollIntoView({ block: 'nearest', behavior: env.reduce ? 'auto' : 'smooth' }), 120);
    });
  });
  kinds.forEach((k) => k.addEventListener('change', () => show(true)));
  form.addEventListener('submit', (e) => e.preventDefault());
  new ResizeObserver(() => { delete root.dataset.moves; place(); }).observe(paper);
  /* a number the browser kept from before (back, reload) is read again */
  if (inputs.some((i) => i.value) || kinds.some((k) => k.checked)) show(true);
}
