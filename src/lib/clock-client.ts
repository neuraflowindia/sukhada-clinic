/* clock-client.ts — the browser half of the open-now line. The server draws every clock text in the page;
   this recomputes it with the same clock.ts on load and at the start of each minute, so a cached page never
   shows a stale "Open now". It sleeps while the tab is hidden and catches up when it returns.

   Markup contract (the page renders these; see notes/lib.md):
     <script type="application/json" data-clock-input>…ClockPayload…</script>   (once per page, from site.clockPayload)
     data-clock="topLine" | "heroLine" | "reply" | "row:<role>" | "when:<role>" (without the name) |
                "line:<role>" (the top line of that doctor's pages) | "weekly:<role>"
       → textContent replaced; an element whose text becomes empty gets `hidden`
     data-clock-open                → set to "true" / "false" on every [data-clock] element and on <html>
                                      (on a doctor's row, when or line: that doctor's own state)
     data-clock-state               → on the same three: open | later | away | next | none
   Usage (from src/scripts/init.ts): import { startClock } from '../lib/clock-client.ts'; startClock(); */

import { computeClock, fromIndiaLocal, type ClockInput, type ClockView } from './clock.ts';

export interface ClockPayload {
  input: ClockInput;
  /** Set only by the dev review panel's clock override: the page then holds that moment and does not tick. */
  fixedAt?: string;
}

function apply(view: ClockView, root: ParentNode): void {
  const values: Record<string, string | null | undefined> = {
    topLine: view.topLine,
    heroLine: view.heroLine,
    reply: view.reply,
  };
  for (const [part, texts] of Object.entries({ row: view.rows, when: view.when, line: view.lines, weekly: view.weekly }))
    for (const [role, text] of Object.entries(texts)) values[`${part}:${role}`] = text;
  /* each doctor's row carries that doctor's own state (fix round 1, A4/B1): data-clock-state = open | later | away |
     next | none, and data-clock-open follows the doctor, not the clinic, so a row's colour flips at its own minute */
  root.querySelectorAll<HTMLElement>('[data-clock]').forEach((el) => {
    const key = el.dataset.clock ?? '';
    if (!(key in values)) return;
    const text = values[key] ?? '';
    if (el.textContent !== text) el.textContent = text;
    el.hidden = text === '';
    if (/^(row|when|line):/.test(key)) {
      const state = view.doctors[key.slice(key.indexOf(':') + 1) as keyof typeof view.doctors]?.state ?? 'none';
      if (el.dataset.clockState !== state) el.dataset.clockState = state;
      const open = String(view.live && state === 'open');
      if (el.dataset.clockOpen !== open) el.dataset.clockOpen = open;
    } else if (el.dataset.clockOpen !== String(view.open)) el.dataset.clockOpen = String(view.open);
  });
  document.documentElement.dataset.clockOpen = String(view.open);
}

let now: () => void = () => {};
/** Redraws every time line at once: for parts of the page that arrive after the minute was drawn (a panel's lazy content). */
export function refreshClock(): void { now(); }

/** Starts the minute clock. Returns a stop function. Safe to call when the page has no clock. */
export function startClock(root: ParentNode = document): () => void {
  const source = root.querySelector<HTMLScriptElement>('script[data-clock-input]');
  if (!source?.textContent) return () => {};
  let payload: ClockPayload;
  try {
    payload = JSON.parse(source.textContent) as ClockPayload;
  } catch {
    return () => {};
  }
  const tick = () => apply(computeClock(payload.input, payload.fixedAt ? fromIndiaLocal(payload.fixedAt) : new Date()), root);
  tick();
  now = tick;
  if (payload.fixedAt) return () => {};

  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    if (document.hidden) return;
    const msToNextMinute = 60_000 - (Date.now() % 60_000) + 50;
    timer = setTimeout(() => {
      tick();
      schedule();
    }, msToNextMinute);
  };
  const onVisibility = () => {
    if (!document.hidden) tick();
    schedule();
  };
  document.addEventListener('visibilitychange', onVisibility);
  schedule();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
