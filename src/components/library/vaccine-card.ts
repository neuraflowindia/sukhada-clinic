/* vaccine-card.ts — the choice on the vaccine card: By age, With diabetes, Weak heart or lungs, In pregnancy. The light moves to
   the chosen column and its seals are pressed down. The first seals are pressed as the lid opens. Nothing is kept or sent. */
import { $$, ready } from '../../scripts/env';
import { pressSeals } from './seal';

ready(() => {
  $$('[data-fv]').forEach((board) => {
    const buttons = $$<HTMLButtonElement>('[data-fv-col]', board), cells = $$('[data-fv-cell]', board);
    const stamp = (wait = 0): void => pressSeals($$('.fv-cell.is-on .seal', board), 30, wait);
    buttons.forEach((b) => b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') === 'true') return;
      const col = b.dataset.fvCol!;
      board.style.setProperty('--fv-col', col);
      buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      cells.forEach((c) => c.classList.toggle('is-on', c.dataset.fvCell === col));
      stamp();
    }));
    board.addEventListener('site:enter', () => stamp(420), { once: true });
  });
});
