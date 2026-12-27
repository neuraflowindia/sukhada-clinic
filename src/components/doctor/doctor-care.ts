/* doctor-care.ts — the index and its card on a doctor's page (DoctorCare.astro draws them; chunk 07 plan §5.2, §6 I).
   Laptops: the rows become a vertical tab list and the panels its tab panels; choosing only moves attributes
   (data-open, data-out, data-wait) and the number --n of the open row, and CSS transitions carry the rest, so any choice
   can interrupt the last. Phones and tablets: the rows open Home's sheet (home/organ-callout.ts, fetched only there).
   The two swap when the window crosses 1,100 px. */
import { $$ } from '../../scripts/env';
import type { Callout } from '../home/organ-callout';

const LAPTOP = window.matchMedia('(min-width: 1100px)');
const SINK = 150;          // ms the old picture is kept while it sinks (its transition is 140)

export function setupCare(root: HTMLElement): void {
  if (root.dataset.dcareWired) return;
  root.dataset.dcareWired = '1';
  const list = root.querySelector<HTMLElement>('[data-dcare-list]')!;
  const index = list.parentElement!;
  const rows = $$<HTMLAnchorElement>('[data-problem]', list);
  const panels = rows.map((row) => root.querySelector<HTMLElement>(`[data-panel="${row.dataset.problem}"]`)!);
  const leaving = new Map<HTMLElement, number>();
  let now = Math.max(0, rows.findIndex((r) => r.hasAttribute('data-open')));

  /* ---------- the standing card ---------- */
  /** a problem's picture starts to load; it had no box until now */
  const prepare = (i: number): void => {
    const p = panels[i];
    if (!p || p.hasAttribute('data-ready')) return;
    p.setAttribute('data-ready', '');
    const img = p.querySelector('img');
    if (!img || img.complete) return;
    img.loading = 'eager';
    p.setAttribute('data-wait', '');          // the picture rises once it is here
    const here = (): void => p.removeAttribute('data-wait');
    img.addEventListener('load', here, { once: true });
    img.addEventListener('error', here, { once: true });
  };
  const choose = (i: number, still: boolean): void => {
    if (i === now) return;
    const from = panels[now]!, to = panels[i]!;
    root.toggleAttribute('data-still', still);
    prepare(i);
    rows[now]!.removeAttribute('data-open');
    from.removeAttribute('data-open');
    if (!still && !from.hasAttribute('data-wait')) {
      from.setAttribute('data-out', '');
      leaving.set(from, window.setTimeout(() => { from.removeAttribute('data-out'); leaving.delete(from); }, SINK));
    }
    window.clearTimeout(leaving.get(to));
    leaving.delete(to);
    to.removeAttribute('data-out');
    to.setAttribute('data-open', '');
    rows[i]!.setAttribute('data-open', '');
    index.style.setProperty('--n', String(i));
    now = i;
    if (LAPTOP.matches) roles();
  };
  const roles = (): void => rows.forEach((r, i) => {
    r.setAttribute('aria-selected', String(i === now));
    r.tabIndex = i === now ? 0 : -1;
  });

  /* ---------- the sheet ---------- */
  let sheet: Promise<Callout | null> | null = null;
  const callout = (): Promise<Callout | null> => (sheet ??= import('../home/organ-callout').then((m) => {
    const c = m.setupCallout({ root });
    if (LAPTOP.matches) layout();             // turned wide while it loaded: the rows are tabs, not ways to the sheet
    return c;
  }, () => { sheet = null; return null; }));   // the file did not come: the next press asks for it again

  /* ---------- the two layouts ---------- */
  const layout = (): void => {
    const tabs = LAPTOP.matches;
    if (tabs) {
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-orientation', 'vertical');
      rows.forEach((r, i) => {
        r.parentElement!.setAttribute('role', 'presentation');
        r.setAttribute('role', 'tab');
        r.setAttribute('aria-controls', panels[i]!.id);
        r.removeAttribute('aria-haspopup');
        r.removeAttribute('aria-expanded');
        panels[i]!.setAttribute('role', 'tabpanel');
        panels[i]!.setAttribute('aria-labelledby', r.id);
      });
      roles();
      return;
    }
    list.setAttribute('role', 'list');
    list.removeAttribute('aria-orientation');
    rows.forEach((r) => {
      r.parentElement!.removeAttribute('role');
      ['role', 'aria-controls', 'aria-selected', 'tabindex'].forEach((a) => r.removeAttribute(a));
      r.setAttribute('aria-haspopup', 'dialog');
      r.setAttribute('aria-expanded', 'false');
    });
    void callout();
  };
  LAPTOP.addEventListener('change', layout);
  layout();

  /* ---------- pointer and keyboard ---------- */
  const rowOf = (e: Event): number => rows.indexOf((e.target as Element).closest<HTMLAnchorElement>('[data-problem]')!);
  const ahead = (e: Event): void => {
    const i = rowOf(e);
    if (i < 0) return;
    if (LAPTOP.matches) prepare(i);
    else if (e.type === 'pointerdown') void callout().then((c) => c?.prepare(rows[i]!.dataset.problem!));
  };
  list.addEventListener('pointerover', ahead, { passive: true });
  list.addEventListener('pointerdown', ahead, { passive: true });
  list.addEventListener('click', (e) => {
    const i = rowOf(e);
    if (i < 0 || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const row = rows[i]!;
    if (LAPTOP.matches) choose(i, e.detail === 0);
    else void callout().then((c) => {
      if (c) { c.open(row.dataset.problem!, row, null); return; }
      const more = panels[i]!.querySelector<HTMLAnchorElement>('a.pc-more');   // no sheet: the same problem, told on its own page
      if (more) location.assign(more.href);
    });
  });
  list.addEventListener('keydown', (e) => {
    const i = rowOf(e);
    if (!LAPTOP.matches || i < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = rows.length;
    const to = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1, ' ': i }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    choose(to, true);
    rows[to]!.focus({ preventScroll: false });
    prepare((to + 1) % n);                    // the next key press finds its picture ready
  });
}
