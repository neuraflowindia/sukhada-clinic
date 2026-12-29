/* Every refusal of the booking system, and every failure around it, said in words with a way forward (plan §4.7 and §13). */
import { describe, expect, test, vi } from 'vitest';
import { held, lostBefore, notThere, refuse } from './clinic.ts';
import { announced, asked, at, atDetails, button, clinic, clockInHand, field, fillIn, heading, hurry, link, NUMBER, page, press, reads, robot, seen, sitePage, soon, tap, times, userEvent, VIDEO } from './helpers.ts';

/* the two doctors' own numbers */
const CALL = NUMBER.physician, HERS = NUMBER.gynaecologist;
const offline = (): (() => void) => { const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false); return () => spy.mockReturnValue(true); };
/** The details filled in and confirmed. */
async function confirmed(): Promise<void> {
  await atDetails();
  await fillIn();
  await tap('Confirm my visit');
}

describe('closed', () => {
  /** `who`: whose button was pressed; without one, both numbers stand there */
  const calmly = async (who?: 'physician' | 'gynaecologist'): Promise<void> => {
    await reads('Call or WhatsApp us, and we will find you a time.');
    if (!who) {
      /* both doctors stand there: whose number it is belongs to its name */
      for (const [role, name, number] of [['physician', 'Dr. Sanjay', '94150 49410'], ['gynaecologist', 'Dr. Parul', '98386 55095']] as const) {
        await expect.element(link(`${name}. Call ${number}`)).toHaveAttribute('href', NUMBER[role]);
        await expect.element(link(`${name}. WhatsApp`)).toHaveAttribute('href', expect.stringContaining(`https://wa.me/${NUMBER[role].slice(5)}?`));
      }
    } else await expect.element(link(who === 'physician' ? 'Call 94150 49410' : 'Call 98386 55095')).toHaveAttribute('href', NUMBER[who]);
    if (who) await expect.element(link('WhatsApp')).toHaveAttribute('href', expect.stringContaining(`https://wa.me/${NUMBER[who].slice(5)}?`));
    await expect.element(link('Emergency? Call 112')).toHaveAttribute('href', 'tel:112');
  };

  test('it is said before anything is asked, and at once on a second press', async () => {
    clinic.booking = false;
    await sitePage();
    await press('Book Sanjay');
    await calmly('physician');
    expect(page.getByRole('textbox').elements()).toHaveLength(0);
    await tap('Close');
    const slow = held();
    clinic.next('/api/booking-policy', slow.reply);
    await press('Book');
    await calmly();
    slow.go();
  });

  test('opened again meanwhile, the next press leads to the times', async () => {
    clinic.browsing = false;
    await sitePage();
    await press('Book Sanjay');
    await calmly('physician');
    await tap('Close');
    clinic.browsing = true;
    vi.setSystemTime(Date.now() + 6 * 60_000);
    await press('Book Sanjay');
    await expect.element(button('6:20 pm')).toBeVisible();
  });

  test.each([['page_unavailable', 404], ['booking_disabled', 409], ['booking_unavailable', 503], ['intake_closed', 409]])('the booking system says %s', async (code, status) => {
    clinic.always('/api/booking-policy', refuse(code, status));
    await sitePage();
    await press('Book Parul');
    await calmly('gynaecologist');
  });

  test('it closes while the panel is open: at the times, and at the last press', async () => {
    clinic.always('/api/availability', refuse('intake_closed'));
    await sitePage();
    await press('Book Sanjay');
    await calmly('physician');
    await tap('Close');
    clinic.clear('/api/availability');
    await press('Book Sanjay');
    await tap('6:20 pm');
    await fillIn();
    clinic.next('/api/checkout', refuse('intake_closed'));
    await tap('Confirm my visit');
    await calmly('physician');
    expect(clinic.bookings.size).toBe(0);
  });

  test('one doctor’s online booking is off in the control room: the other is booked, she is called', async () => {
    clinic.offered.gynaecologist = false;
    await sitePage();
    await press('Book');
    await expect.element(link('Call to book with Dr. Parul')).toHaveAttribute('href', HERS);
    await expect.element(button(/^Dr\. Sanjay\. Next free/)).toBeVisible();
    expect(button(/^Dr\. Parul/).elements()).toHaveLength(0);
    await tap('Close');
    await press('Book Parul');
    await reads('Online booking with Dr. Parul is closed right now Call or WhatsApp us, and we will find you a time.');
  });

  test('a word that leads to a doctor who cannot be booked online leads to the phone', async () => {
    await sitePage({ change: { switches: { 'booking.gynaecologist': false } } });
    await press('Book');
    await tap('Not sure? Help me choose');
    await tap('Periods');
    await expect.element(link('Call to book with Dr. Parul').nth(1)).toHaveAttribute('href', HERS);
  });

  test('without phone calls, WhatsApp stands on the card and under the everyday word', async () => {
    await sitePage({ change: { switches: { call: false, 'booking.gynaecologist': false } } });
    await press('Book');
    await tap('Not sure? Help me choose');
    await tap('Periods');
    for (const n of [0, 1]) await expect.element(link('WhatsApp to book with Dr. Parul').nth(n)).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\//));
  });

  test('without phone calls, WhatsApp is the way on', async () => {
    clinic.booking = false;
    await sitePage({ change: { switches: { call: false, 'booking.gynaecologist': false } } });
    await press('Book Sanjay');
    await expect.element(link('WhatsApp')).toHaveAttribute('href', expect.stringContaining('https://wa.me/919415049410'));
    expect(seen()).not.toMatch(/94150|98386/);
  });
});

describe('the free times', () => {
  test('do not load: try again, call or WhatsApp; the second try works', async () => {
    clinic.next('/api/availability', refuse('temporarily_unavailable', 503), refuse('temporarily_unavailable', 503));
    await sitePage();
    await press('Book Sanjay');
    await reads('The free times did not load. Try again, or call us.');
    await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
    clinic.clear('/api/availability');
    await tap('Try again');
    await expect.element(button('6:20 pm')).toBeVisible();
    expect(seen()).not.toContain('did not load');
  });

  test('cannot even be asked for, without a connection: the same; once it is back, “Try again” brings them', async () => {
    clinic.always('/api/booking-policy', lostBefore);
    await sitePage();
    await press('Book Sanjay');
    await reads('The free times did not load. Try again, or call us.');
    clinic.clear('/api/booking-policy');
    await tap('Try again');
    await expect.element(button('6:20 pm')).toBeVisible();
  });

  test('no booking system answers at all: the same words, never “closed”', async () => {
    clinic.always('/api/booking-policy', notThere);
    await sitePage();
    await press('Book Sanjay');
    await reads('The free times did not load. Try again, or call us.');
    clinic.clear('/api/booking-policy');
    await tap('Try again');
    await expect.element(button('6:20 pm')).toBeVisible();
  });

  test('do not load for one doctor: the other’s stand', async () => {
    await sitePage();
    clinic.always('/api/availability', refuse('temporarily_unavailable', 503));
    await press('Book');
    await reads('The free times did not load. Try again, or call us.');
    expect(seen()).not.toContain('No free times');
    clinic.clear('/api/availability');
    await tap(/^Dr\. Parul\. Try again/);
    await times('Dr. Parul');
    await expect.element(button('11:20 am')).toBeVisible();
  });

  test('do not load for the other doctor after “Change”: said on that card, and the first one’s stand', async () => {
    await sitePage();
    await press('Book Sanjay');
    await expect.element(button('6:20 pm')).toBeVisible();
    clinic.next('/api/availability', refuse('temporarily_unavailable', 503));
    await tap('Change the doctor');
    await reads('The free times did not load. Try again, or call us.');
    await reads('Today, 11:20 am');
    await tap(/^Dr\. Parul\. Try again/);
    await times('Dr. Parul');
    await expect.element(button('11:20 am')).toBeVisible();
  });

  test('there is none in two weeks: said with the doctor’s name, and how to get one', async () => {
    for (let d = 22; d <= 31; d += 1) clinic.full.add(`2026-12-${d}`);
    for (let d = 1; d <= 9; d += 1) clinic.full.add(`2027-01-0${d}`);
    await sitePage();
    await press('Book');
    /* on the card itself: no step more, only to read there that there is none */
    await reads('No free times in the next two weeks');
    await expect.element(link('Call to book with Dr. Parul')).toHaveAttribute('href', HERS);
    await tap('Close');
    await press('Book Parul');
    await reads('Dr. Parul has no free times in the next two weeks');
    await reads('Call or WhatsApp us, and we will find you a time.');
    await expect.element(link('Call 98386 55095')).toHaveAttribute('href', HERS);
  });

  test('take long: after four seconds it says so and names the phone; nothing can be pressed too early', async () => {
    const slow = held();
    clinic.next('/api/booking-policy', slow.reply);
    await sitePage();
    clockInHand();
    await press('Book Sanjay');
    await expect.element(heading('Choose a time')).toBeVisible();
    expect(seen()).not.toContain('Still loading');
    await expect.element(button('Wednesday 23 December, free times')).toBeDisabled();
    await hurry(4100);
    await reads('Still loading…');
    await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
    slow.go();
    await expect.element(button('6:20 pm')).toBeVisible();
    expect(seen()).not.toContain('Still loading');
  });
});

describe('at the last press', () => {
  test('the time was taken a moment before: the same day again, the nearest times pointed out, everything typed kept', async () => {
    await atDetails();
    await fillIn();
    clinic.taken.add(at('2026-12-22', '18:20'));
    await tap('Confirm my visit');
    await soon(announced).toContain('That time has just been taken. Please choose another.');
    await expect.element(heading('Today, 22 December')).toBeVisible();
    expect(button('6:20 pm').elements()).toHaveLength(0);
    expect([...document.querySelectorAll('.is-near')].map((k) => k.getAttribute('aria-label')?.replace('\u00A0', ' '))).toEqual(['6:00 pm', '6:40 pm']);
    await tap('6:40 pm');
    await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
    await expect.element(field(/^Mobile number/)).toHaveValue('98390 10047');
    await tap('Confirm my visit');
    await reads('Your visit is booked');
    expect(asked()).toMatchObject({ starts_at: at('2026-12-22', '18:40') });
    expect(clinic.bookings.size).toBe(1);
  });

  test('it was the day’s last free time: the next day with one stands open', async () => {
    for (const t of ['11:20', '11:40', '12:00', '12:20', '12:40', '13:00', '13:20', '18:00', '18:40', '19:00', '19:20', '19:40', '20:00', '20:20']) clinic.taken.add(at('2026-12-22', t));
    await atDetails();
    await fillIn();
    clinic.taken.add(at('2026-12-22', '18:20'));
    await tap('Confirm my visit');
    await reads('That time has just been taken. Please choose another.');
    await expect.element(heading('Tomorrow, 23 December')).toBeVisible();
  });

  test('the time has passed while the page stood open', async () => {
    await atDetails();
    await fillIn();
    vi.setSystemTime(Date.parse(at('2026-12-22', '18:30')));
    clinic.next('/api/checkout', refuse('invalid_time', 422));
    await tap('Confirm my visit');
    await reads('That time has passed. Please choose another.');
    expect(button('6:20 pm').elements()).toHaveLength(0);
    await expect.element(button('7:40 pm')).toBeVisible();
  });

  test('the fee has changed: the new one is said and stands on the slip; confirming again books it', async () => {
    await atDetails();
    await fillIn();
    clinic.fees['physician-clinic'] = 125_000;
    await tap('Confirm my visit');
    await reads('The fee is now ₹1,250. Please check and confirm again.');
    await reads('At the clinic · ₹1,250');
    await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
    await tap('Confirm my visit');
    await reads('Your visit is booked');
  });

  test.each(['promise_changed', 'quote_changed', 'phone_code_required'])('other terms have changed (%s): to be checked and confirmed again', async (code) => {
    await atDetails();
    await fillIn();
    clinic.next('/api/checkout', refuse(code));
    await tap('Confirm my visit');
    await reads('The details of this visit have changed. Please check and confirm again.');
    await tap('Confirm my visit');
    await reads('Your visit is booked');
  });

  test('the clinic asks for a code since the page was opened: not booked, confirm again, then the code', async () => {
    await atDetails();
    await fillIn();
    clinic.phoneCode = true;
    clinic.next('/api/checkout', refuse('phone_code_required', 409));
    await tap('Confirm my visit');
    await reads('It was not booked. Please confirm again.');
    await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
    await tap('Confirm my visit');
    await expect.element(heading('Enter the code')).toBeVisible();
  });

  test('video visits stop while one is being booked: back to the times, at the clinic', async () => {
    clinic.channels = ['email'];
    clinic.video = true;
    await sitePage({ change: VIDEO });
    await press('Book Sanjay');
    await userEvent.click(page.getByRole('button', { name: /^Video visit/ }));
    await tap('6:20 pm');
    await fillIn();
    await userEvent.fill(field(/^Email/), 'ramesh@example.com');
    clinic.video = false;
    clinic.next('/api/checkout', refuse('meeting_unavailable'));
    await tap('Confirm my visit');
    await reads('This choice is no longer available online. Please choose again.');
    await reads('At the clinic · ₹1,000');
    await tap('6:20 pm');
    await expect.element(field(/^Email/)).toHaveValue('ramesh@example.com');
  });

  test('the terms change so that video is gone: the same way back', async () => {
    clinic.channels = ['email'];
    clinic.video = true;
    await sitePage({ change: VIDEO });
    await press('Book Sanjay');
    await userEvent.click(page.getByRole('button', { name: /^Video visit/ }));
    await tap('6:20 pm');
    await fillIn();
    await userEvent.fill(field(/^Email/), 'ramesh@example.com');
    clinic.video = false;
    clinic.next('/api/checkout', refuse('promise_changed'));
    await tap('Confirm my visit');
    await reads('This choice is no longer available online. Please choose again.');
  });

  test.each([
    ['invalid_details', 422, 'Please check your details.', false],
    ['guardian_required', 422, 'Please check your details.', false],
    ['preparation_required', 422, 'Please check your details.', false],
    ['rate_limited', 429, 'Too many tries. Please wait a few minutes, or call us.', true],
    ['please_wait', 429, 'Too many tries. Please wait a few minutes, or call us.', true],
    ['turnstile_required', 409, 'Something went wrong on our side. Please try again, or call us.', true],
    ['turnstile_unavailable', 503, 'Something went wrong on our side. Please try again, or call us.', true],
    ['request_rejected', 409, 'We could not finish this booking, and nothing was booked. Please try again, or call us.', true],
  ])('%s: said over the button, everything typed kept; “call us” carries the number', async (code, status, line, call) => {
    await atDetails();
    await fillIn();
    clinic.next('/api/checkout', refuse(code, status));
    await tap('Confirm my visit');
    await soon(announced).toContain(line);
    await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
    if (call) await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
    else expect(link('Call 94150 49410').elements()).toHaveLength(0);
    await tap('Confirm my visit');
    await reads('Your visit is booked');
    /* Cloudflare's pass is good for one try: the second went with a new one */
    expect(clinic.sent('/api/checkout').map((c) => c.body.turnstile_token)).toEqual(['pass-1', 'pass-2']);
  });

  test('the page stood open so long that its session ended: renewed without a word', async () => {
    await atDetails();
    await fillIn();
    clinic.next('/api/checkout', refuse('context_expired', 403));
    await tap('Confirm my visit');
    await reads('Your visit is booked');
    expect(clinic.sent('/api/checkout-context')).toHaveLength(2);
    expect(clinic.bookings.size).toBe(1);
  });

  test('a session that ends again and again is said, not tried for ever', async () => {
    clinic.always('/api/checkout', refuse('context_expired', 403));
    await confirmed();
    await reads('We could not finish this booking, and nothing was booked. Please try again, or call us.');
    expect(clinic.sent('/api/checkout')).toHaveLength(2);
  });

  test('without a connection nothing is sent and nothing typed is lost; with it, the same press books', async () => {
    await atDetails();
    await fillIn();
    const back = offline();
    await tap('Confirm my visit');
    await soon(announced).toContain('You are offline. Your details are kept.');
    expect(clinic.sent('/api/checkout')).toHaveLength(0);
    back();
    await tap('Confirm my visit');
    await reads('Your visit is booked');
  });

  test('the connection breaks before the booking is sent: it is our side, not “nothing was booked”', async () => {
    clinic.always('/api/checkout-context', lostBefore);
    await confirmed();
    await reads('Something went wrong on our side. Please try again, or call us.');
    expect(clinic.sent('/api/checkout')).toHaveLength(0);
  });
});

/* ---------- Cloudflare's check ---------- */
describe('the check that a person is booking', () => {
  test('its script comes only with the form', async () => {
    await sitePage();
    await press('Book Sanjay');
    await expect.element(button('6:20 pm')).toBeVisible();
    expect(robot.drawn).toHaveLength(0);
    await tap('6:20 pm');
    await soon(() => robot.drawn.length).toBe(1);
    expect(robot.drawn[0]).toMatchObject({ action: 'direct_booking', language: 'en', theme: 'light', appearance: 'interaction-only' });
    await tap('Change the time');
    await soon(() => robot.removed).toBe(1);
  });

  test('it fails: said in words, with the phone; it runs again for the next press', async () => {
    robot.mode = 'waits';
    await atDetails();
    await fillIn();
    await soon(() => robot.drawn.length).toBe(1);
    robot.mode = 'fails';
    await tap('Confirm my visit');
    await expect.element(button('Confirming…')).toHaveAttribute('aria-busy', 'true');
    robot.drawn[0]!['error-callback']();
    await soon(announced).toContain('Something went wrong on our side. Please try again, or call us.');
    await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
    expect(clinic.sent('/api/checkout')).toHaveLength(0);
    robot.mode = 'passes';
    await tap('Confirm my visit');
    robot.pass();
    await reads('Your visit is booked');
  });

  test('it never answers: after 25 seconds the visitor is told', async () => {
    robot.mode = 'waits';
    await atDetails();
    await fillIn();
    clockInHand();
    await tap('Confirm my visit');
    await expect.element(button('Confirming…')).toBeVisible();
    await hurry(25_100);
    await reads('Something went wrong on our side. Please try again, or call us.');
  });

  test('a pass that has aged is not used: the next one is waited for', async () => {
    await atDetails();
    await fillIn();
    await soon(() => robot.passes).toBe(1);
    robot.drawn[0]!['expired-callback']();
    await tap('Confirm my visit');
    await expect.element(button('Confirming…')).toBeVisible();
    robot.pass();
    await reads('Your visit is booked');
    expect(asked()).toMatchObject({ turnstile_token: 'pass-2' });
  });
});

/* ---------- the six-digit code, while the clinic asks for one ---------- */
describe('the code', () => {
  const toCode = async (): Promise<void> => { clinic.phoneCode = true; await confirmed(); await expect.element(heading('Enter the code')).toBeVisible(); };
  const digits = field(/^6-digit code/);

  test('is sent to the number, and the sixth right digit books by itself', async () => {
    await toCode();
    await reads('We sent it to +91 98390 10047.');
    await expect.element(digits).toHaveAttribute('autocomplete', 'one-time-code');
    await userEvent.fill(digits, '482 913');
    await reads('Your visit is booked');
    expect(asked()).toHaveProperty('phone_grant');
    expect(asked()).not.toHaveProperty('turnstile_token');
    expect(robot.drawn[0]).toMatchObject({ action: 'phone_code' });
  });

  test('is wrong: how many tries are left; the field is empty again', async () => {
    await toCode();
    await userEvent.fill(digits, '111111');
    await reads('Check the code and try again (4 tries left).');
    await expect.element(digits).toHaveValue('');
    await expect.element(digits).toHaveAccessibleErrorMessage('Check the code and try again (4 tries left).');
    for (const n of ['3', '2']) { await userEvent.fill(digits, '111111'); await reads(`(${n} tries left)`); }
    await userEvent.fill(digits, '111111');
    await reads('Check the code and try once more.');
    await userEvent.fill(digits, '111111');
    await reads('Too many tries. Send a new code.');
    expect(clinic.sent('/api/checkout')).toHaveLength(0);
  });

  test('is too old: a new one is a press away once the half minute has passed', async () => {
    await toCode();
    clockInHand();
    await reads('Send a new code in ');
    expect(button('Send a new code').elements()).toHaveLength(0);
    clinic.next('/api/phone-code/check', refuse('code_expired', 410));
    await userEvent.fill(digits, '482913');
    await reads('That code has expired. Send a new code.');
    await hurry(31_000);
    await tap('Send a new code');
    await soon(() => clinic.sent('/api/phone-code/resend').length).toBe(1);
    await reads('Send a new code in ');
    await userEvent.fill(digits, '482913');
    await reads('Your visit is booked');
  });

  test('has been sent three times: no fourth is offered', async () => {
    await toCode();
    clockInHand();
    for (const n of [1, 2]) {
      await hurry(31_000);
      await tap('Send a new code');
      await soon(() => clinic.sent('/api/phone-code/resend').length).toBe(n);
    }
    await hurry(31_000);
    await soon(() => button('Send a new code').elements().length).toBe(0);
  });

  test.each([
    ['code_sends_used', 429, 'We have sent three codes. Call or WhatsApp us to finish.'],
    ['code_unavailable', 503, 'We could not send a code. Call or WhatsApp us.'],
    ['code_wait', 429, 'Too many tries. Please wait a few minutes, or call us.'],
    ['temporarily_unavailable', 503, 'Something went wrong on our side. Please try again, or call us.'],
  ])('a new one cannot be sent (%s): said, with the phone', async (code, status, line) => {
    await toCode();
    clockInHand();
    await hurry(31_000);
    clinic.next('/api/phone-code/resend', refuse(code, status));
    await tap('Send a new code');
    await reads(line);
    await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
  });

  test.each([
    ['code_unavailable', 503, 'We could not send a code. Call or WhatsApp us.'],
    ['code_limit_reached', 429, 'We could not send a code. Call or WhatsApp us.'],
    ['code_wait', 429, 'Too many tries. Please wait a few minutes, or call us.'],
    ['code_sends_used', 429, 'Too many tries. Please wait a few minutes, or call us.'],
    ['turnstile_required', 409, 'Something went wrong on our side. Please try again, or call us.'],
  ])('the first one cannot be sent (%s): said on the details, with the phone', async (code, status, line) => {
    clinic.phoneCode = true;
    clinic.next('/api/phone-code/start', refuse(code, status));
    await confirmed();
    await reads(line);
    await expect.element(link('Call 94150 49410')).toHaveAttribute('href', CALL);
    await tap('Confirm my visit');
    await expect.element(heading('Enter the code')).toBeVisible();
  });

  test('the number was wrong: back to it, everything else kept, and the code goes to the new one', async () => {
    await toCode();
    await tap('Change the number');
    await expect.element(heading('Your details')).toBeVisible();
    await userEvent.fill(field(/^Mobile number/), '98390 10048');
    await tap('Confirm my visit');
    await reads('We sent it to +91 98390 10048.');
    await expect.element(digits).toHaveFocus();
  });

  test('the time went while the code was typed: the times again, then one confirmation more', async () => {
    await toCode();
    clinic.taken.add(at('2026-12-22', '18:20'));
    await userEvent.fill(digits, '482913');
    await reads('That time has just been taken. Please choose another.');
    await tap('6:40 pm');
    await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
  });

  test('refused after the code: back on the details with the reason, and Back leads to the times at the first press', async () => {
    await toCode();
    clinic.next('/api/checkout', refuse('rate_limited', 429));
    await userEvent.fill(digits, '482913');
    await expect.element(heading('Your details')).toBeVisible();
    await reads('Too many tries. Please wait a few minutes, or call us.');
    await tap('Back');
    await expect.element(heading('Choose a time')).toBeVisible();
  });
});
