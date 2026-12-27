/* Home opened in a window, and what a visitor sees of the organ's card there. */
import { device, finish, middle, mouse, paint, scrollTo, shown, size, start, tab } from './helpers';
import { afterEach, vi } from 'vitest';
import type { Role } from './hero-data';
import { DOCTOR, dressHero, homePage } from './hero-page';

export let page: HTMLElement;
export const usePage = (own: HTMLElement): void => { page = own; };
export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => page.querySelector<T>(sel)!;
export const $$ = (sel: string): HTMLElement[] => [...page.querySelectorAll<HTMLElement>(sel)];
export const card = (): HTMLDialogElement => $('[data-oc-card]');
export const state = (): string => $('[data-oc]').dataset.state!;
export const name = (): string | undefined => card().querySelector('.pc-h')?.textContent ?? undefined;
export const label = (key: string): HTMLElement => $(`a[data-problem$=".${key}"]`);
/** The figure of which most is on the screen on this layout (the hero's stands close, cut by its case), and an organ's place on it. */
export const figure = (): HTMLElement => {
  const seen = (f: HTMLElement): number => {
    const r = f.getBoundingClientRect(), c = f.closest('.hb-case, .hb-fig')!.getBoundingClientRect();
    return f.checkVisibility() ? Math.min(r.bottom, c.bottom, innerHeight) - Math.max(r.top, c.top, 0) : 0;
  };
  return $$('[data-bf]').reduce((a, b) => (seen(b) > seen(a) ? b : a));
};
export const organ = (n: string): readonly [number, number] => middle(figure().querySelector(`.bf-hit[data-organ="${n}"]`)!);
/** The links to a doctor's booking that can be seen in the card. */
export const books = (): string[] => $$('[data-oc-book]').filter(shown).map((b) => `${b.textContent} → ${b.getAttribute('href')}`);
export const book = (role: Role): string[] => [`Book with ${DOCTOR[role]} → /book?doctor=${role}`];
export const lit = (): string[] => [...figure().querySelectorAll<HTMLElement>('.bf-o--lit.is-lit')].map((o) => o.dataset.organ!);
export const gone = async (): Promise<void> => { await vi.waitFor(() => { if (state() !== 'shut') throw new Error(state()); }, 3000); await paint(); };
export const cards = (): number => [...document.querySelectorAll('dialog')].filter((d) => d.open).length;

export const top = (sel: string): number => $(sel).getBoundingClientRect().top + window.scrollY;
/** Home on this window: on a laptop the band with its labels fills the screen, on a phone the hero's figure does. */
export const open = async (window_: readonly [number, number], options: { reduce?: boolean; cores?: number; roles?: Role[] } = {}): Promise<void> => {
  document.documentElement.dataset.js = 'on';      // as the page's first script says
  await device(options);
  await size(window_);
  await mouse.move([2, 100]);
  page = homePage(options.roles);
  tab('hidden');
  await start('home/HeroBody');
  tab('shown');
  await paint(3);
  const stage = matchMedia('(min-width: 1200px) and (min-height: 760px)').matches && page.querySelector('[data-mode="stage"]');
  if (window_[0] < 1100) await toFigure();
  else if (stage) await scrollTo(top('.hb-track') + window_[1] * 1.02);        // the band has opened
  else await scrollTo(top('.hb-band') - 64);
  await finish(page);
};
/** On a phone or a tablet: the one figure, in the hero, under the header. */
export const toFigure = (): Promise<void> => scrollTo(top('.hb-case') - 80);
export const settled = async (): Promise<void> => { await finish(page); await paint(); };

dressHero();
afterEach(async () => { page.querySelectorAll('dialog').forEach((d) => d.close()); page.remove(); await scrollTo(0); });
