/* book-page.tsx — the same booking as the panel, on a page of its own: /book (templates/Book.astro) and, once booked,
   /book/confirmed. Reached by a shared link, a message, or a browser that did not load the panel.
   The address decides the doctor (?doctor=physician|gynaecologist), for whom (&for=other) and the check-up named in the
   note (&checkup=diabetes). A Book button on this page (the header's) leads to the steps instead of loading the page again. */
import { render } from 'preact';
import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { visit } from '../../../lib/booking/engine.ts';
import { Flow } from './flow.ts';
import { Ico } from './pieces.tsx';
import { counted, Steps, titleOf } from './screens.tsx';
import type { BookingData, Role } from './types.ts';

function Page({ f }: { f: Flow }) {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const head = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  /* listening before the first frame: the booking starts in the same moment */
  useLayoutEffect(() => f.subscribe(() => draw(0)), []);
  /* a new step: its title is read out (the code's own field takes the focus itself), and its start comes back into view on a phone */
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (f.direction === 'none') return;
    if (f.step !== 'code') head.current?.focus({ preventScroll: true });
    toSteps(true);
  }, [f.step]);
  /* the page's own title already says "Book a visit": the states that carry no title of their own have none here */
  const titled = !['closed', 'checking', 'unknown'].includes(f.step);
  return (
    <>
      {titled && <header class="bk-head">
        {f.depth > 0 && ['time', 'details', 'doctor', 'code'].includes(f.step) && <button class="bk-x bk-back" type="button" aria-label={f.w('back')} onClick={() => f.back()}><Ico name="arrow-left" /></button>}
        <h2 class="bk-title" tabIndex={-1} ref={head}>{titleOf(f)}</h2>
        {counted(f) && <span class="bk-count t-num"><span aria-hidden="true">{f.w('frame.count', { n: f.number, total: f.total })}</span><span class="va-sr">{f.w('frame.countSpoken', { n: f.number, total: f.total })}</span></span>}
      </header>}
      <Steps f={f} />
    </>
  );
}

const card = document.querySelector<HTMLElement>('[data-book-steps]');
/** Bring the steps into view; `up`: only when their start has left the screen above. */
function toSteps(up = false): void {
  if (!card || (up && card.getBoundingClientRect().top > 0)) return;
  card.scrollIntoView({ block: 'start', behavior: document.documentElement.dataset.motion === 'reduce' ? 'auto' : 'smooth' });
}
const roleOf = (q: URLSearchParams): Role | null => { const d = q.get('doctor'); return d === 'physician' || d === 'gynaecologist' ? d : null; };

const source = document.getElementById('booking-data');
if (card && source) {
  const data = JSON.parse(source.textContent ?? '') as BookingData;
  const f = new Flow(data, { close: () => { location.href = data.paths.home; }, page: true });
  const q = new URLSearchParams(location.search);
  const begin = (): void => {
    history.replaceState({ ...(history.state as object | null), bk: 0 }, '');
    f.start(roleOf(q), q.get('for') === 'other', q.get('checkup'));
  };
  const onConfirmed = (): boolean => location.pathname === data.paths.confirmed;
  /* /book/confirmed without a visit in this tab keeps the words the server wrote: the way to My booking */
  if (!onConfirmed() || visit.read()) {
    /* the same doctor and check-up in the other language */
    document.querySelectorAll<HTMLAnchorElement>('a[hreflang]').forEach((a) => { a.search = location.search; });
    begin();
    if (onConfirmed()) void f.seeBooked();
    card.textContent = '';
    render(<Page f={f} />, card);
    addEventListener('popstate', (e) => {
      const at = (e.state as { bk?: number } | null)?.bk;
      if (typeof at !== 'number') return;
      if (onConfirmed()) void f.seeBooked(); else f.popped(at);
    });
    document.addEventListener('click', (e) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (!a?.href || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const to = new URL(a.href, location.href);
      if (to.pathname !== data.paths.book || onConfirmed()) return;
      e.preventDefault();
      const role = roleOf(to.searchParams) ?? (a.dataset.book === 'physician' || a.dataset.book === 'gynaecologist' ? a.dataset.book : null);
      if (role && role !== f.role && f.step !== 'booked') { history.replaceState({ ...(history.state as object | null), bk: 0 }, ''); f.start(role, false, to.searchParams.get('checkup')); }
      toSteps();
      card.querySelector<HTMLElement>('.bk-title')?.focus({ preventScroll: true });
    });
  }
}
