/* /book: the same steps on a page of their own, and /book/confirmed, where they end. */
import { expect, test, vi } from 'vitest';
import { at, bookPage, button, clinic, field, fillIn, heading, leavePage, left, link, page, reads, robot, seen, soon, tap, userEvent } from './helpers.ts';

const goBack = async (): Promise<void> => { const went = new Promise((done) => addEventListener('popstate', done, { once: true })); history.back(); await went; };
async function booked(query = '?doctor=physician'): Promise<void> {
  await bookPage(query);
  await tap('6:20 pm');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
}

test('it asks for the doctor when the address names none, and leaves its own title in charge', async () => {
  await bookPage();
  await expect.element(heading('Which doctor?')).toBeVisible();
  await reads('Next free: Today, 11:20 am');
  /* a page just opened keeps the focus where the browser put it */
  expect(document.activeElement).toBe(document.body);
  await tap(/^Dr\. Meera Mehta/);
  await expect.element(heading('Choose a time')).toHaveFocus();
});

test('a doctor the address does not know is asked for, not guessed', async () => {
  await bookPage('?doctor=dentist');
  await expect.element(heading('Which doctor?')).toBeVisible();
});

test('booked, the address says so, and nothing the patient typed is in it; Back leads to a new booking, the slip one tap away', async () => {
  await booked();
  expect(location.pathname + location.search).toBe('/book/confirmed');
  await goBack();
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('You have a visit booked.');
  expect(seen()).not.toContain('Ramesh');
  await soon(() => button('6:20 pm').elements().length).toBe(0);
  await tap('See it');
  await reads('Booking number 4821 0573');
});

test('the confirmed page opened again shows the slip from the booking system, without the name', async () => {
  await booked();
  leavePage();
  await bookPage('', {}, true);
  await reads('Booking number 4821 0573');
  await reads('Tuesday 22 December 6:20 pm');
  expect(seen()).not.toContain('Ramesh');
  await reads('Keep this slip. No other message will come.');
});

test('while email is sent but it is not known whether one was given, the page does not claim that no message will come', async () => {
  clinic.channels = ['email'];
  await booked();
  await reads('Keep this slip. No other message will come.');
  leavePage();
  await bookPage('', {}, true);
  await reads('Keep this slip.');
  expect(seen()).not.toContain('No other message will come.');
});

test('the confirmed page without a visit in this tab keeps the server’s own words', async () => {
  await bookPage('', {}, true);
  await reads('This page no longer holds your booking.');
  expect(clinic.sent('/api/booking-policy')).toHaveLength(0);
});

test('half an hour later the confirmed page holds nothing any more', async () => {
  await booked();
  leavePage();
  vi.setSystemTime(Date.now() + 31 * 60_000);
  await bookPage('', {}, true);
  await reads('This page no longer holds your booking.');
  expect(sessionStorage).toHaveLength(0);
});

test('“Done” leads home and forgets the visit', async () => {
  await booked();
  await tap('Done');
  await soon(() => left).toEqual(['/']);
  expect(sessionStorage).toHaveLength(0);
});

test('the page’s own Book buttons lead to the steps, not to the page again; another doctor’s button starts with her', async () => {
  await bookPage('?doctor=physician');
  await expect.element(button('6:20 pm')).toBeVisible();
  await userEvent.click(link('Book a visit now'));
  await expect.element(heading('Choose a time')).toHaveFocus();
  await reads('Dr. Arjun Mehta');
  await userEvent.click(link('Book Meera'));
  await reads('Dr. Meera Mehta');
  await expect.element(button('11:20 am')).toBeVisible();
  expect(left).toEqual([]);
  await userEvent.click(link('Home'));
  await soon(() => left).toEqual(['/']);
});

test('the booking page in another language keeps the doctor and the person', async () => {
  await bookPage('?doctor=gynaecologist&for=other');
  expect((document.querySelector('a[hreflang]') as HTMLAnchorElement).search).toBe('?doctor=gynaecologist&for=other');
});

test('on a phone, a new step comes back into view', async () => {
  await page.viewport(393, 660);
  document.documentElement.dataset.motion = 'reduce';
  await bookPage('?doctor=physician');
  await expect.element(button('8:40 pm')).toBeVisible();
  await tap('8:40 pm');
  await expect.element(heading('Your details')).toHaveFocus();
  await soon(() => { const top = document.querySelector('[data-book-steps]')!.getBoundingClientRect().top; return top >= -1 && top < 400; }).toBe(true);
});

test('closed: the calm words stand on the card, without a second title', async () => {
  clinic.booking = false;
  await bookPage('?doctor=physician');
  await reads('Online booking is closed just now. Call or WhatsApp us, and we will find you a time.');
  expect(document.querySelectorAll('h2')).toHaveLength(0);
});

test('the browser’s Back returns from the details to the times with everything kept', async () => {
  await bookPage('?doctor=physician');
  await tap('6:20 pm');
  await fillIn();
  await goBack();
  await tap('6:40 pm');
  await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(clinic.sent('/api/checkout')[0]!.body).toMatchObject({ starts_at: at('2026-12-22', '18:40') });
  await soon(() => robot.removed).toBe(2);
});

test('the code step takes the focus to its own field', async () => {
  clinic.phoneCode = true;
  await bookPage('?doctor=physician');
  await tap('6:20 pm');
  await fillIn();
  await tap('Confirm my visit');
  await expect.element(field(/^6-digit code/)).toHaveFocus();
});

test('its own Back button leads to the times; Forward after the slip shows the slip again', async () => {
  await bookPage('?doctor=physician');
  await tap('6:20 pm');
  await expect.element(heading('Your details')).toBeVisible();
  await tap('Back');
  await expect.element(heading('Choose a time')).toBeVisible();
  await tap('6:40 pm');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  await goBack();
  await expect.element(heading('Choose a time')).toBeVisible();
  history.forward();
  await reads('Your visit is booked');
  await reads('6:40 pm');
  expect(location.pathname).toBe('/book/confirmed');
  expect(clinic.bookings.size).toBe(1);
});
