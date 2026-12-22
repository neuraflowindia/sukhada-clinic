/* dengue-days.ts — "Which day of the fever is it?": the slider under the three charts moves the column and the beads, lights that
   day's line and speaks it. Nothing is kept or sent. */
import { $$, ready } from '../../scripts/env';

ready(() => {
  $$('[data-fd]').forEach((board) => {
    const range = board.querySelector<HTMLInputElement>('[data-fd-range]');
    if (!range) return;
    const beads = $$('[data-fd-bead]', board).map((el) => ({ el, y: el.dataset.fdBead!.split(' ') }));
    const lines = $$('[data-fd-line]', board), numerals = $$('[data-fd-n]', board), answers = $$('[data-fd-answer]', board);
    const show = (): void => {
      const i = Number(range.value) - 1;
      board.style.setProperty('--day', range.value);
      beads.forEach(({ el, y }) => el.style.setProperty('--y', y[i]!));
      [lines, numerals, answers].forEach((set) => set.forEach((x, n) => x.classList.toggle('is-on', n === i)));
      range.setAttribute('aria-valuetext', lines[i]!.dataset.say!);
    };
    range.addEventListener('input', show);
    show();                                       // a browser that kept the day on "back" shows it again
  });
});
