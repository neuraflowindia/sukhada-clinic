/* period-check.ts — what the period check does when an answer is chosen (chunk 16 plan §6.1): her month is redrawn
   (period-month.ts), and the card says the most urgent answer's "do" and why (data/women-bands.ts), right under the row she
   has just pressed; the pressed answer itself does not move on the screen. A second press on a chosen answer takes it back. The words are there at once; a screen reader hears them 200 ms later, so moving through
   the answers with the arrow keys does not start a sentence for each. Emptied when the page is left. */
import { periodAnswer, type Timing } from '../../data/women-bands';
import { monthOf } from './period-month';

interface Say { does: Record<Timing, string>; why: Record<string, string> }

export function setupPeriodCheck(root: HTMLElement): void {
  const say = JSON.parse(root.dataset.say ?? 'null') as Say | null;
  const find = <T extends HTMLElement>(sel: string): T | null => root.querySelector<T>(sel);
  const form = find<HTMLFormElement>('[data-pk-form]'), month = find('[data-dm]'), box = find('[data-pk-answer]'), out = find('[data-pk-out]'), status = find('[data-pk-status]'), call = find('[data-pk-call]');
  if (!say || !form || !month || !box || !out || !status || !call) return;
  const inputs = [...form.querySelectorAll<HTMLInputElement>('input')];
  const dots = [...month.querySelectorAll<HTMLElement>('.dm-dot')];
  /** the answer that stands in each question, to know a second press from a first */
  const held = new Map<string, HTMLInputElement>();
  let wait = 0;

  function show(): void {
    const chosen = inputs.filter((i) => i.checked).map((i) => i.value);
    monthOf(chosen).forEach((s, i) => { const d = dots[i]!; if (s) d.dataset.s = s; else delete d.dataset.s; });
    month!.dataset.flow = chosen.find((c) => c.startsWith('pad')) ?? '';

    const answer = periodAnswer(chosen);
    box!.hidden = !answer;
    call!.hidden = answer?.timing !== 'hospital';
    const does = answer ? say!.does[answer.timing] : '', why = answer ? answer.why.map((k) => say!.why[k]).join(' ') : '';
    if (answer) {
      box!.dataset.timing = answer.timing;
      const b = document.createElement('b');
      b.textContent = does;
      out!.replaceChildren(b, ` ${why}`);
    }
    clearTimeout(wait);
    wait = window.setTimeout(() => { status!.textContent = answer ? `${does} ${why}` : ''; }, 200);
  }

  /** the answer goes under the row of `i`; what was above it may have moved, so the page moves with it */
  const answerAt = (i: HTMLInputElement): void => {
    const row = i.closest('fieldset')!, was = row.getBoundingClientRect().top;
    if (row.nextElementSibling !== box) row.after(box!);
    show();
    const moved = row.getBoundingClientRect().top - was;
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
    if (!box!.hidden) box!.scrollIntoView({ block: 'nearest' });
  };
  inputs.forEach((i) => {
    const press = (): void => {
      if (held.get(i.name) === i) { i.checked = false; held.delete(i.name); } else held.set(i.name, i);
      answerAt(i);
    };
    i.addEventListener('click', press);
    /* browsers do nothing when Space is pressed on a chosen answer; here it takes the answer back, as a second tap does */
    i.addEventListener('keydown', (e) => { if (e.key === ' ' && i.checked) { e.preventDefault(); press(); } });
    /* a choice made with the arrow keys, where the browser sends no click for it */
    i.addEventListener('change', () => { if (i.checked && held.get(i.name) !== i) { held.set(i.name, i); answerAt(i); } });
  });
  form.addEventListener('submit', (e) => e.preventDefault());
  window.addEventListener('pagehide', () => { form.reset(); held.clear(); show(); });
}
