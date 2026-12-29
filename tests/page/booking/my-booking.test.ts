/* "My booking": a visit found again by number and code, or by the private link of its confirmation; changed or cancelled by phone or
   WhatsApp (the practice's own rule). */
import { describe, expect, test, vi } from 'vitest';
import { held, lostBefore, notThere, refuse } from './clinic.ts';
import { announced, at, bothNumbers, button, clinic, clockInHand, field, heading, hurry, leavePage, link, myBookingPage, page, reads, robot, seen, soon, spoken, tap, userEvent, VIDEO } from './helpers.ts';

const MINE = '+919839010047';
const CALL = 'tel:+919415049410';
const number = field(/^The mobile number you booked with/);
const code = field(/^6-digit code/);
const TOKEN = `l1.current.${'A'.repeat(22)}.${'c'.repeat(64)}`;

/** The number typed, the code asked for. */
async function toCode(o: Parameters<typeof myBookingPage>[1] = {}): Promise<void> {
  clinic.channels = clinic.channels.length ? clinic.channels : ['email'];
  await myBookingPage('', o);
  await userEvent.fill(number, '98390 10047');
  await tap('Send a code to my email');
  await expect.element(code).toBeVisible();
}
async function toVisits(): Promise<void> { await toCode(); await userEvent.fill(code, '482913'); await expect.element(button('Find another visit')).toBeVisible(); await soon(seen).not.toContain('6-digit code'); }

describe('by number and code', () => {
  test('the page says first what it needs, and who gave no email finds the clinic under the button', async () => {
    clinic.channels = ['email'];
    await myBookingPage();
    await reads('My booking We send a code to the email you gave while booking. The mobile number you booked with* +91');
    await reads('Send a code to my email Booked without an email? Dr. Sanjay 94150 49410 Dr. Parul 98386 55095 WhatsApp');
    leavePage();
    clinic.channels = ['sms'];
    await myBookingPage();
    await reads('We send a code to this number.');
    expect(seen()).not.toContain('email');
  });

  test('where nobody answers on WhatsApp, a visit is changed and cancelled by telephone', async () => {
    clinic.channels = ['email'];
    clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
    await toCode({ change: { switches: { whatsapp: false } } });
    await userEvent.fill(code, '482913');
    await expect.element(link('Change the time')).toHaveAttribute('href', CALL);
    await expect.element(link('Cancel the visit')).toHaveAttribute('href', CALL);
  });

  test('two fields and one tap: the next visit stands there, stamped, with the way to change or cancel it', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
    await toCode();
    await reads('If +91 98390 10047 has a visit, we have emailed you a code.');
    await expect.element(code).toHaveFocus();
    await userEvent.fill(code, '482913');
    await expect.element(heading('Your next visit')).toHaveFocus();
    const slip = seen();
    for (const line of ['Dr. Sanjay Gupta', 'Wednesday 23 December', '10:20 am', 'Booking number 4821 0573', 'Booked', 'Pay at the clinic, by UPI or in cash', 'Please come 10 minutes early.', 'Eat, and take your medicines as usual, unless we asked you not to.']) expect(slip).toContain(line);
    /* changed and cancelled by the clinic itself: the doctor’s WhatsApp opens with the booking number written out */
    for (const [name, words] of [['Change the time', 'Please change the time of my visit. Booking number 4821 0573.'], ['Cancel the visit', 'Please cancel my visit. Booking number 4821 0573.']] as const) {
      const url = new URL((link(name).element() as HTMLAnchorElement).href);
      expect([url.origin + url.pathname, url.searchParams.get('text')]).toEqual(['https://wa.me/919415049410', words]);
    }
    for (const name of ['Add to calendar', 'Directions']) await expect.element(link(name)).toBeVisible();
    await expect.element(button('Save slip')).toBeVisible();
    expect(clinic.sent('/api/booking/lookup/start')[0]!.body).toMatchObject({ phone: MINE, language: 'en', turnstile_token: 'pass-1' });
    expect(robot.drawn[0]).toMatchObject({ action: 'booking_lookup' });
  });

  test('several visits: the next one open, the others by a tap, the earlier ones and the cancelled ones as plain lines', async () => {
    clinic.book({ starts: at('2026-12-28', '18:20'), phone: MINE, service: 'physician-clinic' });
    clinic.book({ starts: at('2026-12-23', '11:20'), phone: MINE, service: 'gynaecologist-clinic' });
    clinic.book({ starts: at('2026-12-24', '10:20'), phone: MINE, state: 'cancelled' });
    clinic.book({ starts: at('2026-11-03', '18:00'), phone: MINE });
    clinic.book({ starts: at('2026-12-26', '10:20'), phone: '+919839010099' });
    await toVisits();
    await reads('Your next visit');
    await reads('Wednesday 23 December 11:20 am');
    await reads('Other visits Monday 28 December, 6:20 pm Dr. Sanjay Gupta');
    await reads('Earlier visits Thursday 24 December, 10:20 am Dr. Sanjay Gupta · Cancelled Tuesday 3 November, 6:00 pm Dr. Sanjay Gupta');
    expect(seen()).not.toContain('26 December');
    /* her visit is changed through her own number, his through his */
    expect(new URL((link('Change the time').element() as HTMLAnchorElement).href).pathname).toBe('/919838655095');
    await tap(/^Monday 28 December/);
    await reads('4821 0573');
    await soon(() => (link('Change the time').elements() as HTMLAnchorElement[]).map((a) => new URL(a.href).pathname)).toEqual(['/919838655095', '/919415049410']);
    expect(document.querySelectorAll('.sl')).toHaveLength(2);
  });

  test('another visit cannot be opened just now: said; pressed again it opens', async () => {
    clinic.book({ starts: at('2026-12-23', '11:20'), phone: MINE });
    clinic.book({ starts: at('2026-12-28', '18:20'), phone: MINE });
    await toVisits();
    clinic.next('/api/booking/lookup/list', refuse('temporarily_unavailable', 503));
    await tap(/^Monday 28 December/);
    await soon(announced).toContain('Something went wrong on our side. Please try again, or call us.');
    const slow = held();
    clinic.next('/api/booking/lookup/list', slow.reply);
    await tap(/^Monday 28 December/);
    await tap(/^Monday 28 December/);
    slow.go();
    await soon(() => document.querySelectorAll('.sl').length).toBe(2);
    await soon(announced).not.toContain('Something went wrong');
    expect(clinic.sent('/api/booking/lookup/list')).toHaveLength(4);
  });

  test('only past visits: no coming one, the way to a new one, and the past ones under their own title', async () => {
    clinic.book({ starts: at('2026-11-03', '18:00'), phone: MINE });
    await toVisits();
    await expect.element(heading('You have no coming visits')).toHaveFocus();
    await expect.element(link('Book a visit')).toHaveAttribute('href', '/book');
    await expect.element(heading('Earlier visits')).toBeVisible();
    await reads('Tuesday 3 November, 6:00 pm');
  });

  test('nothing is booked with the number: said, with a new visit first, then call, WhatsApp and another number', async () => {
    await toVisits();
    await expect.element(heading('You have no coming visits')).toHaveFocus();
    await expect.element(link('Book a visit')).toHaveAttribute('href', '/book');
    await bothNumbers();
    await expect.element(link('WhatsApp')).toBeVisible();
    await tap('Find another visit');
    await expect.element(number).toHaveValue('');
  });

  test('a number with too few digits is told so before anything is sent', async () => {
    clinic.channels = ['email'];
    await myBookingPage();
    await userEvent.fill(number, '98390');
    await tap('Send a code to my email');
    await reads('Enter a 10-digit mobile number.');
    await tap('Send a code to my email');
    await expect.element(number).toHaveFocus();
    await expect.element(number).toHaveAccessibleErrorMessage('Enter a 10-digit mobile number.');
    expect(clinic.sent('/api/booking/lookup/start')).toHaveLength(0);
    await userEvent.fill(number, '+91 98390-10047');
    await soon(seen).not.toContain('Enter a 10-digit mobile number.');
    await userEvent.tab();
    await expect.element(number).toHaveValue('98390 10047');
  });

  test('pressed twice, one code is sent', async () => {
    clinic.channels = ['email'];
    await myBookingPage();
    await userEvent.fill(number, '98390 10047');
    const slow = held();
    clinic.next('/api/booking/lookup/start', slow.reply);
    await tap('Send a code to my email');
    await tap('Send a code to my email');
    slow.go();
    await expect.element(code).toBeVisible();
    expect(clinic.sent('/api/booking/lookup/start')).toHaveLength(1);
  });

  test('where the clinic sends texts, the words say so', async () => {
    clinic.channels = ['sms'];
    await myBookingPage();
    await userEvent.fill(number, '98390 10047');
    await tap('Send me a code');
    await reads('If +91 98390 10047 has a visit, we have sent it a code.');
    expect(seen()).not.toContain('No code?');
  });
});

describe('the code', () => {
  test('did not come: the page says why that can be, and how else to find the visit', async () => {
    await toCode();
    await reads('No code? Perhaps you booked without an email. Dr. Sanjay 94150 49410 Dr. Parul 98386 55095 WhatsApp');
    /* the number it went to is named, and can be put right without typing it all again */
    await tap('Change the number');
    await expect.element(number).toHaveValue('98390 10047');
  });

  test('is wrong, then too old; a new one can be had after half a minute', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
    await toCode();
    clockInHand();
    await userEvent.fill(code, '000000');
    await reads('Check the code and try again (4 tries left).');
    clinic.next('/api/booking/lookup/check', refuse('code_expired', 410));
    await userEvent.fill(code, '482913');
    await reads('That code has expired. Send a new code.');
    await hurry(31_000);
    clinic.next('/api/booking/lookup/resend', refuse('code_sends_used', 429));
    await tap('Send a new code');
    await reads('We have sent three codes. Call or WhatsApp us to finish.');
    await tap('Send a new code');
    await reads('Send a new code in ');
    await userEvent.fill(code, '482913');
    await reads('Your next visit');
  });

  test.each([
    ['code_wait', 429, 'Too many tries. Please wait a few minutes, or call us.'],
    ['code_limit_reached', 429, 'Too many tries. Please wait a few minutes, or call us.'],
    ['turnstile_unavailable', 503, 'Something went wrong on our side. Please try again, or call us.'],
  ])('cannot be sent (%s): said, with the phone; the number stays', async (what, status, line) => {
    clinic.channels = ['email'];
    await myBookingPage();
    await userEvent.fill(number, '98390 10047');
    clinic.next('/api/booking/lookup/start', refuse(what, status));
    await tap('Send a code to my email');
    await soon(announced).toContain(line);
    await bothNumbers();
    await expect.element(number).toHaveValue('98390 10047');
    await tap('Send a code to my email');
    await expect.element(code).toBeVisible();
    /* a new pass for the new try */
    expect(robot.renewed).toBe(1);
  });

  test('cannot be sent again just now, or not at all any more: said beside the field, with the phone', async () => {
    for (const [refusal, line] of [['code_limit_reached', 'We could not send a code. Call or WhatsApp us.'], ['please_wait', 'Too many tries. Please wait a few minutes, or call us.']] as const) {
      await toCode();
      clockInHand();
      await hurry(31_000);
      clinic.next('/api/booking/lookup/resend', refuse(refusal, 429));
      await tap('Send a new code');
      await reads(line);
      await bothNumbers();
      leavePage();
    }
  });

  test('is asked for twice in one press: one is sent', async () => {
    await toCode();
    clockInHand();
    await hurry(31_000);
    const slow = held();
    clinic.next('/api/booking/lookup/resend', slow.reply);
    const again = button('Send a new code');
    await userEvent.dblClick(again);
    slow.go();
    await reads('Send a new code in ');
    expect(clinic.sent('/api/booking/lookup/resend')).toHaveLength(1);
  });

  test('cannot be sent at all any more: call or WhatsApp', async () => {
    clinic.channels = ['email'];
    await myBookingPage();
    await userEvent.fill(number, '98390 10047');
    clinic.next('/api/booking/lookup/start', refuse('lookup_unavailable', 503));
    await tap('Send a code to my email');
    await reads('Call or WhatsApp us to find, change or cancel a visit.');
    await bothNumbers();
  });

  test('without a connection: said, and nothing is lost', async () => {
    clinic.channels = ['email'];
    await myBookingPage();
    await userEvent.fill(number, '98390 10047');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    clinic.next('/api/checkout-context', lostBefore);
    await tap('Send a code to my email');
    await reads('You are offline. Your details are kept.');
    await expect.element(number).toHaveValue('98390 10047');
  });

  test('was right, but the visits did not come: “Try again” brings them, without a new code', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
    await toCode();
    clinic.next('/api/booking/lookup/list', refuse('temporarily_unavailable', 503));
    await userEvent.fill(code, '482913');
    await reads('We cannot show your booking just now. Nothing has been changed.');
    await bothNumbers();
    await tap('Try again');
    await reads('Your next visit');
    expect(clinic.sent('/api/booking/lookup/check')).toHaveLength(1);
  });

  test('was right, but the half hour is over: back to the number, with a word', async () => {
    await toCode();
    clinic.next('/api/booking/lookup/list', refuse('lookup_expired', 410));
    await userEvent.fill(code, '482913');
    await reads('This took a while. Please enter your number again.');
    await expect.element(number).toBeVisible();
  });
});

describe('when no code can be sent', () => {
  test.each([
    ['no message can be sent yet', () => { clinic.channels = []; }],
    ['the practice asks for the name instead of a code', () => { clinic.channels = ['email']; clinic.lookup = undefined; }],
    ['online booking is closed', () => { clinic.always('/api/booking-policy', refuse('page_unavailable', 404)); }],
  ])('%s: the page says to call or WhatsApp, and asks for nothing', async (_name, set) => {
    set();
    await myBookingPage();
    await reads('Call or WhatsApp us to find, change or cancel a visit.');
    await bothNumbers();
    expect(page.getByRole('textbox').elements()).toHaveLength(0);
    expect(robot.scripts).toBe(0);
  });

  test('the booking system does not answer: try again', async () => {
    clinic.channels = ['email'];
    clinic.next('/api/booking-policy', notThere);
    await myBookingPage();
    await reads('We cannot show your booking just now. Nothing has been changed.');
    await reads('Or call, and give your name and mobile number.');
    await bothNumbers();
    await tap('Try again');
    await expect.element(number).toBeVisible();
  });
});

describe('by the private link', () => {
  test('opens its visit at once; the key leaves the address and the browser’s history', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), secret: TOKEN });
    const before = history.length;
    await myBookingPage(`#k=${TOKEN}`);
    expect(location.hash).toBe('');
    expect(history.length).toBe(before);
    await expect.element(heading('Your next visit')).toBeVisible();
    await reads('Wednesday 23 December 10:20 am');
    await expect.element(link('Change the time')).toBeVisible();
    await expect.element(link('Cancel the visit')).toBeVisible();
    expect(button('Find another visit').elements()).toHaveLength(0);
    expect(clinic.calls.map((c) => c.path)).toEqual(['/api/booking/link']);
  });

  test('of a cancelled visit: stamped “Cancelled”, nothing to take along', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), secret: TOKEN, state: 'cancelled' });
    await myBookingPage(`#k=${TOKEN}`);
    await reads('Cancelled');
    expect(link('Add to calendar').elements()).toHaveLength(0);
    expect(seen()).not.toContain('Pay at the clinic');
  });

  test('of a video visit: the way into the call, once there is one', async () => {
    clinic.book({ service: 'physician-video', starts: at('2026-12-23', '10:20'), secret: TOKEN, meet: 'https://meet.google.com/abc-defg-hij' });
    await myBookingPage(`#k=${TOKEN}`, { change: VIDEO });
    await expect.element(link('Open the video visit')).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
    await reads('Pay by UPI, before the call');
    expect(link('Directions').elements()).toHaveLength(0);
  });

  test('of a visit that is over: the slip, and nothing for the calendar', async () => {
    clinic.book({ starts: at('2026-12-21', '10:20'), secret: TOKEN });
    await myBookingPage(`#k=${TOKEN}`);
    await reads('Monday 21 December');
    expect(link('Add to calendar').elements()).toHaveLength(0);
  });

  test('no longer works: said, with the number form ready; a number without visits still offers another', async () => {
    clinic.channels = ['email'];
    await myBookingPage(`#k=${TOKEN}`);
    await soon(announced).toContain('This link no longer works.');
    await userEvent.fill(number, '98390 10047');
    await tap('Send a code to my email');
    await userEvent.fill(code, '482913');
    await reads('You have no coming visits');
    await tap('Find another visit');
    await expect.element(number).toBeVisible();
  });

  test('no longer works, and no code can be sent: both are said', async () => {
    await myBookingPage(`#k=${TOKEN}`);
    await reads('This link no longer works. Call or WhatsApp us to find, change or cancel a visit.');
  });

  test('cannot be asked just now: “Try again” opens it', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), secret: TOKEN });
    clinic.next('/api/booking/link', refuse('temporarily_unavailable', 503));
    await myBookingPage(`#k=${TOKEN}`);
    await reads('We cannot show your booking just now. Nothing has been changed.');
    await tap('Try again');
    await reads('Wednesday 23 December');
  });
});

test('the slip carries no name, and a screen reader hears the visit in order', async () => {
  clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
  await toVisits();
  await reads('Your next visit');
  expect(await spoken('heading')).toContain('Your next visit');
  expect(seen()).not.toContain('Patient');
});

test('once the code is on its way the check has gone from the page', async () => {
  await toCode();
  await soon(() => robot.removed).toBe(1);
});

test('on a phone, the next view starts at its top', async () => {
  await page.viewport(390, 700);
  clinic.channels = ['email'];
  await myBookingPage();
  document.body.insertAdjacentHTML('beforeend', '<div style="height: 1600px"></div>');
  await userEvent.fill(number, '98390 10047');
  const top = (): number => Math.round(document.querySelector('[data-my-booking]')!.getBoundingClientRect().top);
  scrollTo({ top: 400, behavior: 'instant' });
  expect(top()).toBeLessThan(0);
  (button('Send a code to my email').element() as HTMLElement).click();
  await expect.element(code).toBeVisible();
  await soon(top).toBeGreaterThanOrEqual(0);
});

test('found on a laptop: the slip lies large at the left, once, and the page’s own title says what it is', async () => {
  clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
  await toVisits();
  await soon(() => document.querySelectorAll('.sl').length).toBe(1);
  const slip = document.querySelector<HTMLElement>('[data-my-slip] .sl--paper')!;
  expect(slip.innerText.replace(/[\s\u00A0]+/g, ' ')).toContain('Dr. Sanjay Gupta At the clinic · ₹1,000');
  expect(slip.querySelector('.sl-stamp')).not.toBeNull();
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('Your next visit');
  await tap('Find another visit');
  await expect.element(page.getByRole('heading', { level: 1 })).toHaveTextContent('My booking');
  await expect.element(number).toHaveValue('');
  await soon(() => document.querySelectorAll('.sl').length).toBe(0);
});

test('found on a phone: the slim slip above, and the way to change or cancel within the first screen', async () => {
  await page.viewport(393, 660);
  clinic.book({ starts: at('2026-12-23', '10:20'), phone: MINE });
  await toVisits();
  expect(document.querySelectorAll('[data-my-slip] .sl')).toHaveLength(0);
  expect(document.querySelectorAll('.my-visit .sl')).toHaveLength(1);
  for (const name of ['Change the time', 'Cancel the visit']) expect(link(name).element().getBoundingClientRect().bottom, name).toBeLessThan(660);
  /* the window made wider: the same visit, once */
  await page.viewport(1210, 880);
  await soon(() => document.querySelectorAll('[data-my-slip] .sl--paper').length).toBe(1);
  expect(document.querySelectorAll('.sl')).toHaveLength(1);
});
