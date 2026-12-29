/* Draws the real page around a booking (the markup of BookingMount.astro, Book.astro and MyBooking.astro), starts its script the way
   the page does, and stands in for what lies outside the website: the booking system (clinic.ts), Cloudflare's check, and
   the browser leaving for another page. */
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
import '../../../src/styles/finish.css';
import '../../../src/styles/motion.css';
import '../../../src/styles/fields.css';
import '../../../src/styles/chips.css';
import '../../../src/components/parts/booking/booking.css';
import '../../../src/components/parts/booking/pages.css';
import type { DevOverrides } from '../../../src/lib/dev-overrides.ts';
import type { BookingData, Lang } from '../../../src/components/parts/booking/types.ts';
import { at, Clinic } from './clinic.ts';
import { siteWords } from './site.ts';

export { page, userEvent, at };
/** Each doctor's own number, as a link's address; and as it stands under the name while no doctor is chosen. */
export const NUMBER = { physician: 'tel:+919415049410', gynaecologist: 'tel:+919838655095' } as const;
export const EITHER = { physician: 'Dr. Sanjay 94150 49410', gynaecologist: 'Dr. Parul 98386 55095' } as const;
/** The switches with video visits on: the practice has none, the booking still knows how. */
export const VIDEO: DevOverrides = { switches: { video: true, 'video.physician': true, 'video.gynaecologist': true } };
/** The switch with a note to the doctor on: the practice asks for none, the booking still knows how. */
export const NOTE: DevOverrides = { switches: { 'booking.note': true } };
/** Check-ups with a price each, named in the note: the practice has none, the booking still knows how to name one. */
export const CHECKUPS: DevOverrides = { switches: { packages: true, testPrices: true, 'booking.note': true } };
/** Tuesday 22 December 2026, a minute past ten in Lucknow: 11:00 is inside the hour's notice the clinic wants, so the first free time is 11:20. */
export const TUESDAY_TEN = at('2026-12-22', '10:01');

/* ---------- Cloudflare's check ---------- */
type RobotOptions = Record<string, unknown> & { callback: (t: string) => void; 'error-callback': () => boolean; 'expired-callback': () => void };
export const robot = {
  /** what the check does as soon as it is drawn */
  mode: 'passes' as 'passes' | 'fails' | 'waits',
  /** its script does not arrive, or arrives with nothing in it (some blockers do that) */
  blocked: false as false | 'stopped' | 'emptied',
  scripts: 0,
  drawn: [] as RobotOptions[],
  renewed: 0,
  removed: 0,
  passes: 0,
  pass(): void { this.passes += 1; this.drawn.at(-1)!.callback(`pass-${this.passes}`); },
  act(): void { if (this.mode === 'passes') this.pass(); else if (this.mode === 'fails') this.drawn.at(-1)!['error-callback'](); },
};
const cloudflare = {
  render: (_place: HTMLElement, o: RobotOptions): string => { robot.drawn.push(o); queueMicrotask(() => robot.act()); return 'robot'; },
  reset: (): void => { robot.renewed += 1; queueMicrotask(() => robot.act()); },
  remove: (): void => { robot.removed += 1; },
};
function answerCloudflare(): void {
  const append = document.head.append.bind(document.head);
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    for (const node of nodes) {
      if (styles.broken && node instanceof HTMLLinkElement) { queueMicrotask(() => node.dispatchEvent(new Event('error'))); continue; }
      if (!(node instanceof HTMLScriptElement) || !node.src.startsWith('https://challenges.cloudflare.com/')) { append(node); continue; }
      robot.scripts += 1;
      const { blocked } = robot;
      queueMicrotask(() => {
        if (!blocked) (window as unknown as { turnstile: unknown }).turnstile = cloudflare;
        node.dispatchEvent(new Event(blocked === 'stopped' ? 'error' : 'load'));
      });
    }
  });
}

/** the panel's own styles do not arrive */
export const styles = { broken: false };

/* ---------- one visit to a page ---------- */
/** Addresses the browser would have left for. */
export const left: string[] = [];
/** Every address the page asked for by itself. */
export const fetched: string[] = [];
let listeners: Array<[EventTarget, string, EventListenerOrEventListenerObject | null, unknown]> = [];
let visits = 0;
const home = location.href;
const navigation = (window as unknown as { navigation: EventTarget }).navigation;
const onNavigate = (e: Event): void => {
  const n = e as Event & { navigationType: string; destination: { url: string; sameDocument: boolean } };
  if (n.destination.sameDocument || n.navigationType === 'traverse') return;
  e.preventDefault();
  left.push(n.destination.url.replace(location.origin, ''));
};

export let clinic = new Clinic();
/** What a file the website itself serves answers: /booking-data/<language>.json. */
let serveWords: () => Response | Promise<Response> = () => new Response(null, { status: 404 });
export function wordsAnswer(f: () => Response | Promise<Response>): void { serveWords = f; }

beforeEach(async () => {
  clinic = new Clinic();
  Object.assign(robot, { mode: 'passes', blocked: false, scripts: 0, drawn: [], renewed: 0, removed: 0, passes: 0 });
  styles.broken = false;
  left.length = 0;
  fetched.length = 0;
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(TUESDAY_TEN) });
  navigation.addEventListener('navigate', onNavigate);
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target) as EventTarget['addEventListener'];
    vi.spyOn(target as EventTarget, 'addEventListener').mockImplementation((type, f, o) => { listeners.push([target, type, f, o]); add(type, f, o); });
  }
  const asks = window.fetch.bind(window);
  vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
    fetched.push(url.href);
    if (url.pathname.startsWith('/api/')) return clinic.answer(url, init);
    if (url.pathname.startsWith('/booking-data/')) return serveWords();
    return asks(input, init);
  });
  answerCloudflare();
  await page.viewport(1210, 880);
});

/** The page is left: its script's listeners, its HTML and its address go, as they do when a browser moves on. */
export function leavePage(): void {
  document.querySelector<HTMLDialogElement>('.bk-dialog')?.close();
  for (const [target, type, f, o] of listeners) target.removeEventListener(type, f, o as EventListenerOptions);
  listeners = [];
  document.body.innerHTML = '';
  document.head.querySelectorAll('link[rel=stylesheet][href*="panel"]').forEach((l) => l.remove());
}
afterEach(async () => {
  leavePage();
  /* the drawing library waits for its next frame with the page's timers: one lost with the test's clock would stop it for every later test */
  if (inHand) await vi.advanceTimersByTimeAsync(200);
  inHand = false;
  vi.useRealTimers();
  vi.restoreAllMocks();
  navigation.removeEventListener('navigate', onNavigate);
  history.replaceState(null, '', home);
  delete document.documentElement.dataset.motion;
  document.documentElement.lang = 'en';
});

const start = (file: string): Promise<unknown> => { visits += 1; return import(/* @vite-ignore */ `../../../src/components/parts/booking/${file}?visit=${visits}`); };
const inPage = (d: BookingData): string => `<script type="application/json" id="booking-data">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`;

export interface Visit { lang?: Lang; change?: DevOverrides }

/** An ordinary page with Book buttons on it; none is pressed yet. */
export async function sitePage({ lang = 'en', change }: Visit = {}): Promise<BookingData> {
  const d = await siteWords(lang, change);
  serveWords = () => new Response(JSON.stringify(d), { headers: { 'Content-Type': 'application/json' } });
  history.replaceState(null, '', d.paths.home);
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  document.body.innerHTML = `
    <main>
      <a href="${d.paths.book}">Book</a>
      <a href="${d.paths.book}?doctor=physician" data-book="physician">Book Sanjay</a>
      <a href="${d.paths.book}?doctor=gynaecologist">Book Parul</a>
      <a href="${d.paths.book}?doctor=physician&for=other" data-book="physician" data-book-for="other">Book for your parent</a>
      <a href="${d.paths.book}?doctor=physician&checkup=diabetes">Book the check-up</a>
      <a href="#visit">Visit us</a>
      <button type="button">Menu</button>
    </main>
    <span hidden data-bk-path="${d.paths.book}" data-bk-data="/booking-data/${lang}.json"></span>`;
  await start('loader.ts');
  return d;
}
/** Presses a Book button and waits for the panel. */
export async function press(name: 'Book' | 'Book Sanjay' | 'Book Parul' | 'Book for your parent' | 'Book the check-up'): Promise<void> {
  await userEvent.click(link(name));
  await expect.element(page.getByRole('dialog')).toBeVisible();
}
/** Exactly this name. A button's label has a silent copy (finish.css, empty alternative text): the test finder reads it twice, the browser once. */
const named = (name: string | RegExp): RegExp => {
  if (name instanceof RegExp) return name;
  const text = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`^${text}(" / "\\s*${text})?$`);
};
/** Found as a patient finds them: by what they are and what they are called. */
export const button = (name: string | RegExp) => page.getByRole('button', { name: named(name) });
export const link = (name: string | RegExp) => page.getByRole('link', { name: named(name) });
export const field = (name: string | RegExp) => page.getByRole('textbox', { name });
export const heading = (name: string | RegExp) => page.getByRole('heading', { name: named(name) });
/** No doctor is chosen: the number of each stands there, under the name. */
export async function bothNumbers(): Promise<void> { for (const role of ['physician', 'gynaecologist'] as const) await expect.element(link(EITHER[role])).toHaveAttribute('href', NUMBER[role]); }
/** Everything a person can read on the page now. */
export const seen = (): string => (document.querySelector<HTMLElement>('.bk-dialog[open]') ?? document.body).innerText.replace(/[\u2060]/g, '').replace(/[\s\u00A0]+/g, ' ');

/** /book, with what stands behind the question mark, or /book/confirmed. */
export async function bookPage(query = '', { lang = 'en', change }: Visit = {}, confirmed = false): Promise<BookingData> {
  const d = await siteWords(lang, change);
  history.replaceState(null, '', (confirmed ? d.paths.confirmed : d.paths.book) + query);
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  document.body.innerHTML = `
    <header><a href="${d.paths.book}">Book a visit now</a> <a href="${d.paths.book}?doctor=gynaecologist">Book Parul</a> <a href="/hi/book" hreflang="hi">हिन्दी</a> <a href="${d.paths.home}">Home</a></header>
    <section class="bp"><div class="bp-in"><h1 class="bp-title" data-book-title>${confirmed ? 'Your booking' : 'Book a visit'}</h1>
      <div class="bp-main"><div class="bp-card" data-book-steps>${confirmed ? '<div class="bk-state"><p>This page no longer holds your booking.</p></div>' : '<div class="bp-wait" aria-hidden="true"></div>'}</div></div>
      <div class="bp-slip" data-book-slip></div></div></section>
    ${inPage(d)}`;
  await start('book-page.tsx');
  return d;
}
/** /my-booking, with the private link's key behind the # when there is one. */
export async function myBookingPage(hash = '', { lang = 'en', change }: Visit = {}): Promise<BookingData> {
  const d = await siteWords(lang, change);
  history.replaceState(null, '', d.paths.myBooking + hash);
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  document.body.innerHTML = `<section class="bp bp--my"><div class="bp-in"><h1 class="bp-title" data-my-title>My booking</h1><div class="bp-main"><div class="bp-card" data-my-booking><p>To find a visit, call or WhatsApp us.</p></div></div><div class="bp-slip" data-my-slip></div></div></section>${inPage(d)}`;
  await start('my-booking.tsx');
  return d;
}

/** Name, age, mobile number, as a patient types them. */
export async function fillIn(o: { name?: string; age?: string; mobile?: string } = {}): Promise<void> {
  await userEvent.fill(field(/^Name/), o.name ?? 'Ramesh Verma');
  await userEvent.fill(field(/^Age/), o.age ?? '58');
  await userEvent.fill(field(/^Mobile number/), o.mobile ?? '98390 10047');
}
/** The panel open on the details of a visit with Dr. Sanjay today at 6:20 pm. */
export async function atDetails(o: Visit = {}): Promise<BookingData> {
  const d = await sitePage(o);
  await press('Book Sanjay');
  await userEvent.click(button('6:20 pm'));
  await expect.element(heading('Your details')).toBeVisible();
  return d;
}
/** Time goes on: waits of the page itself run out at once. */
export async function hurry(ms: number): Promise<void> { await vi.advanceTimersByTimeAsync(ms); }
let inHand = false;
/** From here the page's own waits follow the test's clock, which also runs along by itself. */
export function clockInHand(): void {
  if (inHand) return;
  inHand = true;
  const now = Date.now();
  vi.useRealTimers();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'], now, shouldAdvanceTime: true });
}
/** Something that is so in a moment (a busy computer may take longer than Vitest's own second). */
export const soon = <T>(what: () => T) => expect.poll(what, { timeout: 8000, interval: 30 });
/** Waits until these words stand on the page, wherever they are. */
export const reads = (text: string): Promise<void> => soon(seen).toContain(text);
/** What a screen reader has been told without being asked: the filled live regions. */
export const announced = (): string => [...document.querySelectorAll<HTMLElement>('[role=status], [role=alert], [aria-live=polite]')].map((e) => e.innerText.replace(/[\s\u00A0]+/g, ' ').trim()).filter(Boolean).join(' | ');
/** Counts real presses from here on. */
export function countTaps(): () => number {
  let n = 0;
  document.addEventListener('click', (e) => { if (e.isTrusted) n += 1; }, true);
  return () => n;
}
/** The note stands behind its button until it is wanted. */
export async function note(words: string, doctor = 'Dr. Sanjay'): Promise<void> { await tap(`Add a note for ${doctor}`); await userEvent.fill(field(new RegExp(`^Anything ${doctor} should know`)), words); }
export const tap = async (name: string | RegExp): Promise<void> => { await userEvent.click(button(name)); };
/** "Which doctor?": the days and times of this doctor, or their next free time (straight to the details). */
export const times = (doctor: 'Dr. Sanjay' | 'Dr. Parul'): Promise<void> => tap(new RegExp(`^${doctor}\\. Other times`));
export const firstTime = (doctor: 'Dr. Sanjay' | 'Dr. Parul'): Promise<void> => tap(new RegExp(`^${doctor}\\. Next free: `));
/** The names and roles the browser itself hands a screen reader, in reading order. */
export async function spoken(...roles: string[]): Promise<string[]> {
  interface Node { ignored: boolean; role?: { value: string }; name?: { value: string } }
  interface Frame { frame: { id: string; url: string }; childFrames?: Frame[] }
  const s = cdp() as unknown as { send(method: string, params?: object): Promise<unknown> };
  const all = (f: Frame): Frame[] => [f, ...(f.childFrames ?? []).flatMap(all)];
  const { frameTree } = await s.send('Page.getFrameTree') as { frameTree: Frame };
  const frameId = all(frameTree).at(-1)!.frame.id;
  const { nodes } = await s.send('Accessibility.getFullAXTree', { frameId }) as { nodes: Node[] };
  return nodes.filter((n) => !n.ignored && roles.includes(n.role?.value ?? '')).map((n) => (n.name?.value ?? '').replace(/[\s\u00A0]+/g, ' '));
}
/** What the clinic was asked to book, last. */
export const asked = (): Record<string, unknown> => clinic.sent('/api/checkout').at(-1)!.body;
