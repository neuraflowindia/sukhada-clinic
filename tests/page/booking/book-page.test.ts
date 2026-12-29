/* /book: the same steps on a page of their own, and /book/confirmed, where they end. */
import { expect, test, vi } from 'vitest';
import { at, bookPage, button, clinic, field, fillIn, heading, leavePage, left, link, page, reads, robot, seen, soon, tap, times, userEvent, VIDEO } from './helpers.ts';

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
  /* nothing is chosen yet: no slip stands beside the doctors */
  expect(document.querySelectorAll('.sl')).toHaveLength(0);
  /* a page just opened keeps the focus where the browser put it */
  expect(document.activeElement).toBe(document.body);
  await times('Dr. Parul');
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
  await reads('We will not send an SMS. Save this slip.');
});

test('while email is sent but it is not known whether one was given, the page does not claim that no message will come', async () => {
  clinic.channels = ['email'];
  await booked();
  await reads('We will not send an SMS. Save this slip.');
  leavePage();
  await bookPage('', {}, true);
  await reads('Please come 10 minutes early.');
  await reads('Eat, and take your medicines as usual, unless we asked you not to.');
  expect(seen()).not.toContain('We will not send an SMS.');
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

test('the large slip comes in with the doctor and fills itself: the day and the time, then the name; the stamp comes with the booking', async () => {
  await bookPage();
  const slip = page.getByRole('region', { name: 'Booking slip' });
  await expect.element(heading('Which doctor?')).toBeVisible();
  const reads2 = (): string => (slip.element() as HTMLElement).innerText.replace(/[\s\u00A0]+/g, ' ');
  await times('Dr. Sanjay');
  await soon(reads2).toContain('R. K. Medical Centre 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016 Doctor Dr. Sanjay Gupta At the clinic · ₹1,000 Change Day and time Patient');
  /* one slip only: none in the card */
  expect(document.querySelectorAll('.sl')).toHaveLength(1);
  expect(document.querySelector('.bp-slip .sl--paper')).not.toBeNull();
  await tap('6:20 pm');
  await soon(reads2).toContain('Day and time Today, 22 December 6:20 pm Change Patient');
  await userEvent.fill(field(/^Name/), 'Ramesh Verma');
  await soon(reads2).toContain('Patient Ramesh Verma');
  expect(document.querySelector('.sl-stamp')).toBeNull();
  await fillIn();
  await tap('Confirm my visit');
  await soon(reads2).toContain('Booking number 4821 0573 Copy Pay at the clinic, by UPI or in cash');
  expect(document.querySelector('.bp-slip .sl-stamp')!.textContent!.replace(/\u00A0/g, ' ')).toBe('R. K. Medical Centre · Lucknow · Booked');
  /* the page's own title says it, once, and is read out */
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Your visit is booked');
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
  expect(heading('Your visit is booked').elements()).toHaveLength(1);
  for (const over of ['Done', 'Print', 'Change']) expect(button(over).elements(), over).toHaveLength(0);
});

test('a new booking after the slip gets the page’s own title back', async () => {
  await booked();
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Your visit is booked');
  await goBack();
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Book a visit');
});

test('booked by video, the slip names no address', async () => {
  Object.assign(clinic, { channels: ['email'], video: true });
  await bookPage('?doctor=physician&visit=video', { change: VIDEO });
  await reads('By video. The link comes by email.');
  expect(document.querySelector('.bp-slip')!.textContent).not.toContain('Tedhi Pulia');
});

test('on a phone the slim slip stands in the card, and none beside it', async () => {
  await page.viewport(393, 660);
  await bookPage('?doctor=physician');
  await expect.element(button('8:30 pm')).toBeVisible();
  expect(document.querySelectorAll('.sl')).toHaveLength(1);
  expect(document.querySelector('[data-book-steps] .sl')!.classList.contains('sl--paper')).toBe(false);
});

test('a window made narrower and wider again keeps the booking and shows one slip at a time', async () => {
  await bookPage('?doctor=physician');
  await tap('6:20 pm');
  await fillIn();
  await page.viewport(700, 880);
  await soon(() => document.querySelectorAll('[data-book-steps] .sl').length).toBe(1);
  await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
  await page.viewport(1210, 880);
  await soon(() => document.querySelectorAll('.bp-slip .sl--paper').length).toBe(1);
  expect(document.querySelectorAll('.sl')).toHaveLength(1);
  await reads('Patient Ramesh Verma');
});

test('the page’s own Book buttons lead to the steps, not to the page again; another doctor’s button starts with her', async () => {
  await bookPage('?doctor=physician');
  await expect.element(button('6:20 pm')).toBeVisible();
  await userEvent.click(link('Book a visit now'));
  await expect.element(heading('Choose a time')).toHaveFocus();
  await reads('Dr. Sanjay Gupta');
  await userEvent.click(link('Book Parul'));
  await reads('Dr. Parul Gupta');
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
  await expect.element(button('8:30 pm')).toBeVisible();
  await tap('8:30 pm');
  await expect.element(heading('Your details')).toHaveFocus();
  await soon(() => { const top = document.querySelector('[data-book-steps]')!.getBoundingClientRect().top; return top >= -1 && top < 400; }).toBe(true);
});

test('closed: the title of the step says how to book, and each doctor stands under it with face, fee and number', async () => {
  clinic.booking = false;
  await bookPage('?doctor=physician');
  await expect.element(heading('Call or WhatsApp us, and we will find you a time.')).toBeVisible();
  expect(document.querySelectorAll('h2')).toHaveLength(1);
  const frames = [...document.querySelectorAll('.bk-doc')];
  expect(frames.map((d) => d.querySelector('.bk-doc-f')?.textContent)).toEqual(['₹1,000', '₹1,000']);
  for (const d of frames) expect(d.querySelector('.bk-face img')?.getAttribute('src')).toMatch(/portraits\/(physician|gynaecologist)-face/);
  expect(frames.map((d) => [...d.querySelectorAll('a')].map((a) => a.getAttribute('aria-label')!.replace(/\u00A0/g, ' ')))).toEqual([
    ['Dr. Sanjay. Call 94150 49410', 'Dr. Sanjay. WhatsApp'], ['Dr. Parul. Call 98386 55095', 'Dr. Parul. WhatsApp'],
  ]);
  expect(document.body.innerText).not.toMatch(/closed|not open|soon/i);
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
