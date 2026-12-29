/* A phone shared in the family, a clinic's visit: no name, number, age, email or note ever stands in an address, a line of the browser's
   log, or anything the browser keeps; and what is kept goes when it should. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { lostAfter, refuse } from './clinic.ts';
import { asked, at, atDetails, bookPage, clinic, clockInHand, fetched, field, fillIn, hurry, left, link, myBookingPage, NOTE, note, reads, robot, tap, userEvent } from './helpers.ts';

const SECRETS = ['Ramesh', 'Verma', '9839010047', '98390', 'ramesh@example.com', 'headaches'];
const clean = (text: string): void => { const t = decodeURIComponent(text.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')); for (const s of SECRETS) expect(t).not.toContain(s); };
let addresses: string[] = [];
let logged: string[] = [];

beforeEach(() => {
  addresses = [];
  logged = [];
  localStorage.clear();
  for (const how of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, how).mockImplementation((...a) => { logged.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : JSON.stringify(x))).join(' ')); });
  for (const how of ['pushState', 'replaceState'] as const) {
    const real = history[how].bind(history);
    vi.spyOn(history, how).mockImplementation((state, title, url) => { addresses.push(`${JSON.stringify(state)} ${url ?? ''}`); real(state, title, url); });
  }
});
/** Everything this visit left anywhere but on the screen and in the bodies sent to the clinic. */
afterEach(async () => {
  for (const place of [...addresses, ...fetched, ...logged, ...left, location.href, document.title, document.cookie, JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage }), JSON.stringify(history.state)]) clean(place);
  /* nothing at all in what outlives the tab */
  expect(localStorage).toHaveLength(0);
  expect((await indexedDB.databases()).map((d) => d.name)).toEqual([]);
  /* Cloudflare's check hears nothing of the patient */
  clean(JSON.stringify(robot.drawn));
});

async function everything(): Promise<void> {
  clinic.channels = ['email'];
  await atDetails({ change: NOTE });
  await fillIn();
  await userEvent.fill(field(/^Email/), 'ramesh@example.com');
  await note('Bad headaches');
}

test('a booked visit: this tab keeps a key and a time of day, nothing else', async () => {
  await everything();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ notes: 'Bad headaches' });
  expect(Object.keys(sessionStorage)).toEqual(['site.booking.visit']);
  expect(Object.keys(JSON.parse(sessionStorage.getItem('site.booking.visit')!) as object).sort()).toEqual(['at', 'request_id', 'secret']);
});

test('what the patient sends on or puts into the calendar names the clinic and the time, never the patient', async () => {
  await everything();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  for (const name of ['Send to me or family on WhatsApp', 'Add to calendar', 'Directions']) clean((link(name).element() as HTMLAnchorElement).href);
  /* a calendar is seen by others: no doctor and no reason in it either */
  expect(decodeURIComponent((link('Add to calendar').element() as HTMLAnchorElement).href)).not.toMatch(/Sanjay|physician|diabet/i);
});

test('a booking whose answer was lost: the key of the try, and it goes once the outcome is known', async () => {
  await everything();
  clockInHand();
  clinic.next('/api/checkout', lostAfter, lostAfter);
  clinic.always('/api/checkout/status', refuse('temporarily_unavailable', 503));
  await tap('Confirm my visit');
  await hurry(8000);
  await reads('We cannot tell yet');
  expect(Object.keys(sessionStorage)).toHaveLength(1);
  clean(JSON.stringify({ ...sessionStorage }));
  clinic.clear('/api/checkout/status');
  await tap('Check again');
  await reads('Your visit is booked');
  expect(Object.keys(sessionStorage)).toEqual(['site.booking.visit']);
});

test('a refused booking keeps nothing', async () => {
  await everything();
  clinic.next('/api/checkout', refuse('invalid_details', 422, { fields: ['full_name', 'phone'] }));
  await tap('Confirm my visit');
  await reads('Please check your details.');
  expect(sessionStorage).toHaveLength(0);
});

test('on the page of its own, the address ends at /book/confirmed and carries nothing', async () => {
  await bookPage('?doctor=physician');
  await tap('6:20 pm');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(location.pathname + location.search + location.hash).toBe('/book/confirmed');
});

test('a form sent with Enter goes to the clinic in the body, never as an address with the fields in it', async () => {
  await atDetails();
  await fillIn();
  await userEvent.click(field(/^Mobile number/));
  document.querySelector('form')!.requestSubmit();
  await reads('Your visit is booked');
  expect(left).toEqual([]);
});

test('My booking: the number and the code go in the body; nothing is kept, not even in this tab', async () => {
  clinic.channels = ['email'];
  clinic.book({ starts: at('2026-12-23', '10:20'), phone: '+919839010047' });
  await myBookingPage();
  await userEvent.fill(field(/^The mobile number you booked with/), '98390 10047');
  await tap('Send a code to my email');
  await userEvent.fill(field(/^6-digit code/), '482913');
  await reads('Your next visit');
  expect(sessionStorage).toHaveLength(0);
  expect(clinic.calls.map((c) => c.query.toString()).join('')).toBe('');
});

test('a browser that keeps nothing still books, from memory', async () => {
  const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  const { store } = await import(/* @vite-ignore */ new URL('../../../src/lib/booking/engine.ts?blocked', import.meta.url).href) as typeof import('../../../src/lib/booking/engine.ts');
  store.setItem('a', '1');
  expect(store.getItem('a')).toBe('1');
  store.removeItem('a');
  expect(store.getItem('a')).toBeNull();
  expect(blocked).toHaveBeenCalled();
});
