/* sayings.ts — when a tray is reached its sayings settle (CSS, FigureSayings.astro) and then its seal is pressed down, once. */
import { pressSeals } from './seal';

export function setupSayings(tray: HTMLElement): void {
  const papers = tray.querySelectorAll('.fs-says').length;
  tray.addEventListener('site:enter', (e) => { if (e.target === tray) pressSeals(tray.querySelectorAll('.seal'), 0, 420 + papers * 35); });
}
