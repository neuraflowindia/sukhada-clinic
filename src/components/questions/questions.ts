/* questions.ts — the open book's behaviour: the two ways to an answer, choosing a subject and
   saying what you want to know, and the ways in and back. The finding itself is find.ts. What is typed stays in the box: it is
   never sent, stored or put into the address; it leaves only inside the WhatsApp message a person sends. The address never
   changes by itself either (phones are shared in families): the chosen subject and the opened answers are remembered in
   this visit's history entry only, so that coming back from another page finds them. */
import { env } from '../../scripts/env';
import { makeFind, type FindRow, type Found } from './find';

const wide = window.matchMedia('(min-width: 1100px)');
const glide = (): ScrollBehavior => (env.reduce ? 'auto' : 'smooth');
/** plays a CSS animation that hangs on a class, from its start */
function play(el: Element | null | undefined, name: string): void {
  if (!el || env.reduce) return;
  el.classList.remove(name);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(name);
  el.addEventListener('animationend', () => el.classList.remove(name), { once: true });
}

export function setupAsk(desk: HTMLElement): void {
  const $ = <T extends HTMLElement = HTMLElement>(name: string, scope: ParentNode = desk): T | null => scope.querySelector<T>(`[data-ask-${name}]`);
  const all = <T extends HTMLElement = HTMLElement>(name: string, scope: ParentNode = desk): T[] => [...scope.querySelectorAll<T>(`[data-ask-${name}]`)];
  const book = $('book')!, left = $('left')!, right = $('right')!, subjects = $('subjects')!, box = $<HTMLInputElement>('box')!, clear = $('clear')!, found = $('found')!;
  const groups = all('group'), most = groups[0]!, links = all<HTMLAnchorElement>('to');
  const answers = [...subjects.querySelectorAll<HTMLDetailsElement>('details[data-find]')];
  const idOf = (d: HTMLDetailsElement): string => d.id.slice(2);

  /* ---------- a subject ----------
     Laptops: one always stands on the right page, "Most asked" first. Phones and tablets: "Most asked" on a sheet of its own, always
     there, then nine rows, closed; at most one is open. */
  const list = $('list')!, asked = [...most.querySelectorAll<HTMLElement>('[data-most]')];
  let at = groups[0]!.dataset.askGroup!, open = false;       // `open`: whether its row is open on a phone
  const remember = (): void => {
    history.replaceState({ ...(history.state as object | null), ask: { at, row: open, open: answers.filter((d) => d.open).map(idOf), most: asked.filter((one) => 'open' in one.dataset).map((one) => one.dataset.most) } }, '');
  };
  const place = (): void => {
    const row = list.querySelector<HTMLElement>(`[data-ask-to="${at}"]`);
    if (!row?.offsetHeight) return;
    list.style.setProperty('--y', `${(row.parentElement as HTMLElement).offsetTop}px`);
    list.style.setProperty('--h', `${row.offsetHeight}px`);
  };
  /** opened with its page: the answer is there at once (Subjects.astro) */
  const reveal = (d: HTMLDetailsElement): void => { d.dataset.with = ''; d.open = true; };
  /** out of sight, but the browser's own find-in-page still reaches it (beforematch) */
  const away = (el: HTMLElement, yes: boolean): void => { if (yes) el.setAttribute('hidden', 'until-found'); else el.removeAttribute('hidden'); };
  const show = (id: string, row = open): void => {
    at = id;
    open = row;
    groups.forEach((g) => {
      const now = g.dataset.askGroup === id, unfolded = now && row && !wide.matches;
      g.classList.toggle('is-now', now);
      away(g, wide.matches && !now);
      if (g === most) return;
      g.toggleAttribute('data-open', unfolded);
      away($('body', g)!, !wide.matches && !unfolded);
      $('fold', g)!.setAttribute('aria-expanded', String(unfolded));
      if ((unfolded || (now && wide.matches)) && !g.querySelector('details[open]')) reveal(g.querySelector('details')!);
    });
    subjects.dataset.set = '';
    list.querySelectorAll('a').forEach((a) => (a.dataset.askTo === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    place();
  };
  const group = (id: string): HTMLElement => groups.find((g) => g.dataset.askGroup === id)!;
  const choose = (id: string, keys: boolean): void => {
    const asking = 'asking' in book.dataset;
    if (asking) empty();
    if (id !== at || asking) { list.dataset.moves = ''; show(id); play(group(id), 'is-turned'); play(right, 'is-turning'); }
    if (book.getBoundingClientRect().top < 0) book.scrollIntoView({ block: 'start', behavior: glide() });
    if (keys) group(id).querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
    remember();
  };
  links.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); choose(a.dataset.askTo!, e.detail === 0); }));
  /** phones: what has just opened comes into view, as far as it fits below the box */
  const bring = (el: HTMLElement): void => {
    const r = el.getBoundingClientRect(), floor = innerHeight - (document.querySelector<HTMLElement>('.sf-bar')?.offsetHeight ?? 0) - 12;
    const title = r.top - under() - 8;     // below zero: the row was pressed while the box covered a part of it
    const by = title < 0 ? title - behind() : Math.max(0, Math.min(r.bottom - floor, title));
    if (by) window.scrollBy({ top: by, behavior: glide() });
  };
  /* "Most asked" on phones: each answer opens by itself; nothing closes under the reader */
  const unfoldOne = (one: HTMLElement, yes: boolean): void => {
    one.toggleAttribute('data-open', yes);
    $('more-of', one)!.setAttribute('aria-expanded', String(yes));
  };
  asked.forEach((one) => $('more-of', one)!.addEventListener('click', () => {
    unfoldOne(one, !one.hasAttribute('data-open'));
    if (one.hasAttribute('data-open')) { play(one, 'is-turned'); bring(one); }
    remember();
  }));
  groups.forEach((g) => {
    g.addEventListener('beforematch', () => show(g.dataset.askGroup!, true));
    if (g === most) return;
    /* phones: the pressed row stays under the finger although another one closes above it; then what has opened comes into view */
    $('fold', g)!.addEventListener('click', () => {
      const before = g.getBoundingClientRect().top, unfold = !g.hasAttribute('data-open');
      show(g.dataset.askGroup!, unfold);
      window.scrollBy({ top: g.getBoundingClientRect().top - before, behavior: 'instant' });
      if (unfold) { play(g, 'is-turned'); bring(g); }
      remember();
    });
  });
  right.addEventListener('toggle', (e) => { const d = e.target as HTMLDetailsElement; if (!d.open) delete d.dataset.with; remember(); }, true);
  wide.addEventListener('change', () => { lay(); show(at); });
  new ResizeObserver(place).observe(list);

  /* ---------- phones: the box stays at the top of the screen ----------
     Its label slips off the top (--slip); while it is stuck there it lies on a plain bar. */
  const field = box.parentElement!, top = $('top')!;
  /** where the box ends when it stands at the top of the screen */
  const under = (): number => (parseFloat(getComputedStyle(left).top) || 0) + left.offsetHeight - 8;
  /** going up brings the phone's header back above the box: the room it will take, while it is away */
  const behind = (): number => { const h = document.querySelector<HTMLElement>('.sf-head'); return h && (h.dataset.phone === 'off' || h.dataset.phone === 'away') ? h.offsetHeight : 0; };
  let edges: IntersectionObserver[] = [];
  /** `name` on the box while its place in the page lies above `line` */
  const past = (name: string, line: number): IntersectionObserver => {
    const o = new IntersectionObserver(([e]) => left.toggleAttribute(name, !e!.isIntersecting && e!.boundingClientRect.top < innerHeight / 2), { rootMargin: `${-line - 1}px 0px 0px 0px` });
    o.observe(top);
    return o;
  };
  function lay(): void {
    edges.forEach((o) => o.disconnect());
    edges = [];
    if (wide.matches) return;
    book.style.setProperty('--slip', `${Math.max(0, Math.round(field.getBoundingClientRect().top - left.getBoundingClientRect().top) - 10)}px`);
    /* the header may come back above the box on phones (Desk.astro): then it is stuck a little earlier */
    const stop = parseFloat(getComputedStyle(left).getPropertyValue('--stop-at')) || 0, header = document.querySelector<HTMLElement>('.sf-head')?.offsetHeight ?? 0;
    edges = [past('data-stuck', stop), past('data-near', Math.max(stop, header))];
  }
  lay();
  new ResizeObserver(lay).observe(field);
  /** phones: what has just changed under the box is read from its top */
  const align = (el: HTMLElement): void => {
    if (wide.matches) return;
    const by = el.getBoundingClientRect().top - under() - 12;
    if (by < 0) window.scrollBy({ top: by, behavior: 'instant' });
  };

  /* ---------- what you want to know ---------- */
  const count = $('count')!, rowsAt = $('rows')!, ways = $('ways')!, more = $('more'), loss = $('loss'), said = $('said')!, poison = $('poison')!, chest = $('chest')!, now = $('now')!;
  const text = found.dataset as Record<'one' | 'many' | 'close' | 'about' | 'message' | 'saidOne' | 'saidMany' | 'saidClose' | 'saidNone', string>;
  const problems = new Map(all<HTMLTemplateElement>('problem').map((t) => [t.dataset.askProblem!, t]));
  const messages = [...document.querySelectorAll<HTMLAnchorElement>('[data-ask-wa]')].map((a) => ({ a, own: a.href, say: a.dataset.say }));
  const fill = (line: string, v: Record<string, string>): string => line.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '');
  const short = (t: string): string => (t.length <= 40 ? t : `${t.slice(0, 41).replace(/\s+\S*$/, '').slice(0, 40)}…`);

  let find: ((t: string) => Found) | undefined;
  const finder = (): ((t: string) => Found) => (find ??= makeFind([
    ...answers.map((d): FindRow => ({ id: idOf(d), kind: 'question', words: d.dataset.find!, title: d.querySelector('h3')!.textContent!, group: $('name', d.closest('section')!)!.textContent!, text: d.querySelector('.va-q-a')!.textContent! })),
    ...[...problems].map(([id, t]): FindRow => ({ id, kind: 'problem', words: t.dataset.find!, title: t.content.querySelector('h3')!.textContent!, text: t.content.querySelector('p')!.textContent! })),
  ], JSON.parse($('lists')!.textContent!)));

  /** under every closed answer the line that brought it: the first sentence that holds a typed word, else the answer's first (a bare
      "No." with the sentence after it) */
  const lines = (f: Found): void => rowsAt.querySelectorAll('details').forEach((d) => {
    const said = [...d.querySelectorAll('.va-q-a > p:not(.qy)')].flatMap((p) => p.textContent!.trim().split(/(?<=[.?!।])\s+/)).filter(Boolean);
    d.querySelector('.qf-line')!.textContent = said.find((x) => f.marks(x).length > 0) ?? said.slice(0, (said[0]?.length ?? 0) > 5 ? 1 : 2).join(' ');
  });
  /** the typed words, marked in the rows that stand there */
  const mark = (f: Found): void => {
    rowsAt.querySelectorAll('mark').forEach((m) => m.replaceWith(m.textContent!));
    rowsAt.normalize();
    lines(f);
    rowsAt.querySelectorAll('h3, .qf-line, .va-q-a > p:not(.qy)').forEach((el) => [...el.childNodes].forEach((node) => {
      if (node.nodeType !== Node.TEXT_NODE) return;
      f.marks(node.textContent!).reverse().forEach(([from, to]) => {
        const word = (node as Text).splitText(from);
        word.splitText(to - from);
        const m = document.createElement('mark');
        word.replaceWith(m);
        m.append(word);
      });
    }));
  };
  const copy = (h: { id: string; kind: string }): HTMLDetailsElement => {
    const from = h.kind === 'question' ? document.getElementById(`q-${h.id}`)! : problems.get(h.id)!.content.firstElementChild!;
    const d = from.cloneNode(true) as HTMLDetailsElement;
    d.open = false;
    d.className = 'va-q';
    [d, ...d.querySelectorAll('[id]')].forEach((x) => x.removeAttribute('id'));
    const both = document.createElement('div'), line = document.createElement('p'), name = d.querySelector('h3')!;
    both.className = 'qf-row';
    line.className = 'qf-line';
    name.replaceWith(both);
    both.append(name, line);
    return d;
  };

  let shown = '', later = 0;
  function empty(): void {
    box.value = '';
    clear.hidden = found.hidden = true;
    delete book.dataset.asking;
    delete list.dataset.none;
    shown = '';
    window.clearTimeout(later);
    said.textContent = '';
    messages.forEach(({ a, own, say }) => { if (say === undefined) a.href = own; else a.dataset.say = say; });
  }
  function ask(): void {
    const typed = box.value.trim();
    clear.hidden = !box.value;
    if (!typed) { empty(); return; }
    const f = finder()(typed);
    /* the message carries what was typed: in the link itself, or for the dialog that asks which doctor gets it (parts.ts) */
    const message = fill(text.message, { words: typed });
    messages.forEach(({ a, own, say }) => { if (say === undefined) a.href = own.replace(/text=.*$/, `text=${encodeURIComponent(message)}`); else a.dataset.say = message; });
    if (f.empty) { if (!shown) return; }
    const quiet = f.loss && !!loss, low = f.alarm === 'low', danger = !!f.alarm && !low;
    const hits = low ? [] : f.hits;
    const us = !f.alarm && !quiet && (f.weak || !hits.length), close = f.close && !us && !f.alarm;
    const about = fill(text.about, { words: short(typed) });
    const key = JSON.stringify([hits, f.alarm, quiet, us, close]);
    if (key !== shown) {
      const begins = !shown;
      shown = key;
      rowsAt.replaceChildren(...hits.map(copy));
      if (hits.length && !us) reveal(rowsAt.firstElementChild as HTMLDetailsElement);
      all('alarm').forEach((a) => { a.hidden = !(a.dataset.askAlarm === 'low' ? low : danger); });
      poison.hidden = f.alarm !== 'poison';
      chest.hidden = f.alarm !== 'chest';
      now.hidden = !chest.hidden;
      if (loss) loss.hidden = !quiet;
      ways.hidden = !us;
      if (more) more.hidden = us || quiet || !!f.alarm;
      count.hidden = !us && !hits.length;
      found.hidden = false;
      book.dataset.asking = '';
      list.dataset.none = '';
      list.querySelectorAll('[aria-current]').forEach((a) => a.removeAttribute('aria-current'));
      if (begins) play(found, 'is-new');
      align(found);
    }
    count.textContent = us ? about : close ? text.close : fill(hits.length === 1 ? text.one : text.many, { n: String(hits.length) });
    const last = $('about');
    if (last) last.textContent = about;
    mark(f);
    /* a screen reader hears one line once the typing rests; a warning at once */
    window.clearTimeout(later);
    const head = rowsAt.querySelector('h3')?.textContent ?? '';
    const line = f.alarm || quiet ? [chest, now, poison, ...found.querySelectorAll<HTMLElement>('[data-ask-alarm="low"] p, [data-ask-loss]')].filter((p) => p.offsetHeight).map((p) => p.textContent!.trim()).join(' ')
      : us ? fill(text.saidNone, { words: short(typed) }) : fill(close ? text.saidClose : hits.length === 1 ? text.saidOne : text.saidMany, { n: String(hits.length), question: head });
    later = window.setTimeout(() => { if (said.textContent !== line) said.textContent = line; }, f.alarm ? 0 : 700);
  }

  box.addEventListener('input', () => ask());
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.value) { e.preventDefault(); empty(); show(at); align(subjects); } });
  clear.addEventListener('click', () => { empty(); show(at); align(subjects); box.focus({ preventScroll: true }); });
  $<HTMLFormElement>('form')!.addEventListener('submit', (e) => {
    e.preventDefault();
    if (found.hidden) return;
    [...found.querySelectorAll<HTMLElement>('[data-ask-alarm] a, [data-ask-loss], [data-ask-ways] a, summary')].find((x) => x.offsetHeight)?.focus({ preventScroll: wide.matches });
  });
  /* phones: the box goes to the top of the screen, so that its answers stand above the keyboard; once for each visit to it, after
     the browser's own scrolling */
  box.addEventListener('focus', () => {
    if (wide.matches) return;
    window.setTimeout(() => {
      const by = left.getBoundingClientRect().top - (parseFloat(getComputedStyle(left).top) || 0);   // as far as it can stick
      if (document.activeElement === box && by > 8) window.scrollBy({ top: by, behavior: glide() });
    }, 320);
  });

  /* ---------- arriving by a link, and coming back ---------- */
  const arrive = (): boolean => {
    const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const g = target && subjects.contains(target) && target.closest<HTMLElement>('[data-ask-group]');
    if (!target || !g) return false;
    if ('asking' in book.dataset) empty();
    show(g.dataset.askGroup!, true);
    const d = target.closest('details');
    if (d) { if (!d.open) reveal(d); play(d, 'is-here'); }
    if (wide.matches) (d ?? book).scrollIntoView({ block: d ? 'center' : 'start' });
    /* phones: under the box stands the subject's own row, or the question where the row would push it off the screen */
    else (d && d.getBoundingClientRect().bottom - g.getBoundingClientRect().top > innerHeight * 0.7 ? d : g).scrollIntoView({ block: 'start' });
    return true;
  };
  window.addEventListener('hashchange', arrive);
  const before = (history.state as { ask?: { at: string; row?: boolean; open: string[]; most?: string[] } } | null)?.ask;
  if (before && groups.some((g) => g.dataset.askGroup === before.at)) {
    answers.forEach((d) => { d.open = before.open.includes(idOf(d)); });
    if (before.most) asked.forEach((one) => unfoldOne(one, before.most!.includes(one.dataset.most!)));
    show(before.at, !!before.row);
  } else if (!arrive()) show(at);
  if (box.value) ask();

  /* the light on the stethoscope passes only while it is on the screen and the tab is visible */
  const counter = $('counter')!;
  let seen = true;
  const live = (): void => { counter.classList.toggle('is-live', seen && !document.hidden && !env.reduce && !env.lite); };
  new IntersectionObserver(([e]) => { seen = e!.isIntersecting; live(); }).observe(counter);
  document.addEventListener('visibilitychange', live);
}
