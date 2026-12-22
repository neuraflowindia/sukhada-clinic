/* turnstile.ts — Cloudflare's check that a person is booking. Its script loads only once a visitor reaches the details of
   a booking (or "My booking"'s form), never with a page. The check runs unseen in a reserved place under the form; a box
   shows only if Cloudflare wants a tap. A pass is good for one request and about five minutes: `spent()` fetches the
   next one after every try, and Cloudflare renews an ageing one by itself. */

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const WAIT_MS = 25_000;

let api: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  api ??= new Promise<Turnstile>((done, failed) => {
    if (window.turnstile) { done(window.turnstile); return; }
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? done(window.turnstile) : failed(new Error('check')));
    s.onerror = () => failed(new Error('check'));
    document.head.append(s);
  }).catch((e: unknown) => { api = null; throw e; });
  return api;
}

export interface Check {
  /** the current pass, or the next one as soon as it is there; rejects when the check cannot run */
  token(): Promise<string>;
  /** the pass was sent: fetch another */
  spent(): void;
  remove(): void;
}

export function createCheck(o: { place: HTMLElement; siteKey: string; action: 'direct_booking' | 'phone_code' | 'booking_lookup'; language: string }): Check {
  let id: string | null = null;
  let token: string | null = null;
  let gone = false;
  let waiting: Array<{ done: (t: string) => void; failed: (e: Error) => void }> = [];
  const settle = (t: string | null): void => {
    token = t;
    const list = waiting;
    waiting = [];
    for (const w of list) { if (t) w.done(t); else w.failed(new Error('check')); }
  };
  const start = (): void => {
    load().then((ts) => {
      if (gone || id !== null) return;
      id = ts.render(o.place, {
        sitekey: o.siteKey, action: o.action, appearance: 'interaction-only', language: o.language,
        theme: document.documentElement.dataset.theme === 'night' ? 'dark' : 'light',
        'refresh-expired': 'auto', retry: 'auto',
        callback: (t: string) => settle(t),
        'expired-callback': () => { token = null; },
        'error-callback': () => { settle(null); return true; },
      });
    }, () => settle(null));
  };
  start();
  return {
    token: () => (token ? Promise.resolve(token) : new Promise<string>((done, failed) => {
      const w = { done: (t: string) => { clearTimeout(timer); done(t); }, failed: (e: Error) => { clearTimeout(timer); failed(e); } };
      const timer = setTimeout(() => { waiting = waiting.filter((x) => x !== w); failed(new Error('check')); }, WAIT_MS);
      waiting.push(w);
      if (id === null) start();
    })),
    spent: () => { token = null; if (id !== null) window.turnstile?.reset(id); },
    remove: () => { gone = true; if (id !== null) window.turnstile?.remove(id); id = null; },
  };
}
