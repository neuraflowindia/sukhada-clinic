/* clinic-model.ts — the clinic model of "Our doctors": which room is lit (ClinicModel.astro says what is seen when).
   A press on a sign or on a room, the arrow keys on the signs and the two buttons under the words all end in light().
   Nothing here runs in a loop; every change is an attribute, the movement is CSS. */
import { env } from '../../scripts/env.ts';
import { keepAlive } from './alive.ts';

export function clinicModel(root: HTMLElement): void {
  const all = <T extends Element>(css: string): T[] => [...root.querySelectorAll<T>(css)];
  const view = root.querySelector<HTMLElement>('[data-cm-view]')!;
  const words = root.querySelector<HTMLElement>('[data-cm-words]')!;
  const signs = all<HTMLElement>('[data-room]');
  const order = signs.map((s) => s.dataset.room!);
  let act = 0;

  /** The view leans a little towards the lit room. */
  const lean = (): void => {
    const [dx, dy] = (signs.find((s) => s.dataset.room === root.dataset.lit)?.dataset.lean ?? '0 0').split(' ').map(Number) as [number, number];
    view.style.transform = env.reduce || env.lite ? '' : `translate(${dx * 0.05}%, ${dy * 0.05}%) scale(1.05)`;
  };

  function light(room: string, focus?: HTMLElement | null): void {
    window.clearTimeout(act);
    delete root.dataset.cmAct;
    root.dataset.lit = room;
    for (const s of signs) {
      const on = s.dataset.room === room;
      s.setAttribute('aria-selected', String(on));
      if (on) s.removeAttribute('tabindex'); else s.tabIndex = -1;
    }
    for (const el of all<HTMLElement>('[data-shade]')) el.toggleAttribute('data-off', el.dataset.shade === room);
    for (const el of all<HTMLElement>('[data-glow]')) el.toggleAttribute('data-on', el.dataset.glow === room);
    for (const el of all<HTMLElement>('[data-words]')) el.toggleAttribute('data-shown', el.dataset.words === room);
    lean();
    focus?.focus({ preventScroll: true });
  }

  /** A room that could be lit next answers the hand: its lamp warms and its sign lifts. */
  const near = (room: string | null): void => {
    for (const el of all<HTMLElement>('[data-shade], .cm-sign')) el.toggleAttribute('data-near', !!room && (el.dataset.shade ?? el.dataset.room) === room);
  };

  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const go = t.closest<HTMLElement>('[data-go]');
    if (go) {
      const room = go.dataset.go!;
      /* the same button of the next room's words takes the focus, so that pressing on works */
      light(room, root.querySelector<HTMLElement>(`[data-words="${room}"] [data-way="${go.dataset.way}"]`));
      return;
    }
    const room = t.closest<HTMLElement>('[data-room]')?.dataset.room ?? t.closest<SVGElement>('[data-floor]')?.dataset.floor;
    if (!room) return;
    if (room !== root.dataset.lit) light(room);
    /* on phones the words stand above the model: a press on a room low in it brings them back into view (base.css keeps the top line clear) */
    words.scrollIntoView({ block: 'nearest', behavior: env.reduce ? 'instant' : 'smooth' });
  });
  root.addEventListener('keydown', (e) => {
    const from = (e.target as Element).closest<HTMLElement>('[data-room]');
    if (!from) return;
    const i = order.indexOf(from.dataset.room!);
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: order.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const n = (to + order.length) % order.length;
    light(order[n]!, signs[n]);
  });
  if (env.fine) {
    root.addEventListener('pointerover', (e) => {
      const t = e.target as Element;
      near(t.closest<HTMLElement>('[data-room]')?.dataset.room ?? t.closest<SVGElement>('[data-floor]')?.dataset.floor ?? null);
    });
    view.addEventListener('pointerleave', () => near(null));
  }

  /** Calls `then` once the view is near (`options`) and its pictures are in, so that the shades always fall together (1.5 s at most). */
  const whenIn = (options: IntersectionObserverInit, then: () => void): void => {
    const seen = new IntersectionObserver((list) => {
      if (!list.some((x) => x.isIntersecting)) return;
      seen.disconnect();
      const pictures = [...view.querySelectorAll('img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => undefined); });
      const late = new Promise((done) => { window.setTimeout(done, 1500); });
      void Promise.race([Promise.all(pictures), late]).then(() => { root.dataset.ready = ''; then(); });
    }, options);
    seen.observe(view);
  };

  /* timeline C: the roof is on until the model comes up; a visitor who is already past it finds it open */
  if (env.reduce || env.lite || view.getBoundingClientRect().top < window.innerHeight * 0.6) whenIn({ rootMargin: '60%' }, lean);
  else {
    all<HTMLElement>('[data-shade], [data-glow]').forEach((el) => el.style.setProperty('--n', String(Math.max(0, order.indexOf(el.dataset.shade ?? el.dataset.glow!)))));
    root.dataset.cmAct = 'shut';
    whenIn({ threshold: 0.4 }, () => {
      if (root.dataset.cmAct !== 'shut') return;
      root.dataset.cmAct = 'lift';
      act = window.setTimeout(() => {
        root.dataset.cmAct = 'dusk';
        lean();
        act = window.setTimeout(() => { delete root.dataset.cmAct; }, 700);
      }, 1150);
    });
  }
  keepAlive(root);
}
