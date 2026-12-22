/* iron-plate.ts — the scene follows the reader's two choices in CSS (FigureIronPlate.astro); this only says the new answer to
   a screen reader, because a line that CSS shows is not announced. */
import { answerOf } from './figure-data-iron-plate';

export function setupIronPlate(root: HTMLElement): void {
  const later = root.querySelector<HTMLInputElement>('[value="later"]'), nimbu = root.querySelector<HTMLInputElement>('.va-switch'), status = root.querySelector('[data-ip-status]');
  if (!later || !nimbu || !status) return;
  root.addEventListener('change', () => { status.textContent = root.querySelector(`[data-answer="${answerOf(later.checked, nimbu.checked)}"]`)?.textContent ?? ''; });
}
