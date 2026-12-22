/* fasting-day.ts — the choice on the fasting-day figure: Navratri or Ramzan. Both days are in the page; the chosen one is
   shown. Nothing is kept or sent. */
import { $$, ready } from '../../scripts/env';

ready(() => {
  $$('[data-ff]').forEach((board) => {
    const days = $$('[data-ff-day]', board), buttons = $$<HTMLButtonElement>('.ff-choice button', board);
    buttons.forEach((b) => b.addEventListener('click', () => {
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      days.forEach((d) => d.classList.toggle('is-on', d.dataset.ffDay === b.value));
    }));
  });
});
