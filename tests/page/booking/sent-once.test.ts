/* One press, one booking: whatever the finger or the network does, the clinic's book holds the visit once, and the visitor
   is told only what the clinic itself has said. */
import { expect, test } from 'vitest';
import { held, lostAfter, lostBefore, refuse } from './clinic.ts';
import { asked, at, atDetails, button, clinic, clockInHand, fillIn, heading, hurry, leavePage, link, press, reads, seen, sitePage, soon, tap, userEvent } from './helpers.ts';

const tries = (): unknown[] => clinic.sent('/api/checkout').map((c) => [c.body.request_id, c.key]);

test('pressed twice, and once more with Enter while it is on its way: one request, one booking', async () => {
  await atDetails();
  await fillIn();
  const slow = held();
  clinic.next('/api/checkout', slow.reply);
  const confirm = button('Confirm my visit').element() as HTMLButtonElement;
  confirm.click();
  confirm.click();
  await expect.element(button('Confirming…')).toHaveAttribute('aria-busy', 'true');
  await tap('Confirming…');
  await userEvent.keyboard('{Enter}');
  slow.go();
  await reads('Your visit is booked');
  expect(tries()).toHaveLength(1);
  expect(clinic.bookings.size).toBe(1);
});

test('the time is pressed twice: one step forward, and one Back returns', async () => {
  await sitePage();
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  const key = button('6:20 pm').element() as HTMLButtonElement;
  key.click();
  key.click();
  await expect.element(heading('Your details')).toBeVisible();
  await tap('Back');
  await expect.element(heading('Choose a time')).toBeVisible();
});

test('the answer is lost on its way back: the same request is sent again and finds the first booking', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', lostAfter);
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(tries()).toHaveLength(2);
  expect(tries()[1]).toEqual(tries()[0]);
  expect(clinic.sent('/api/checkout')[1]!.body).toEqual(clinic.sent('/api/checkout')[0]!.body);
  expect(clinic.bookings.size).toBe(1);
});

test('lost twice: the visitor reads that it is being checked, then the truth: booked', async () => {
  await atDetails();
  await fillIn();
  const slow = held();
  clinic.next('/api/checkout', lostAfter, lostAfter);
  clinic.next('/api/checkout/status', slow.reply);
  await tap('Confirm my visit');
  await reads('Checking whether your visit was booked…');
  expect(seen()).not.toContain('nothing was booked');
  slow.go();
  await reads('Your visit is booked');
  await reads('Ramesh Verma');
  expect(clinic.bookings.size).toBe(1);
});

test('never arrived: only after the clinic said so twice does it read “not booked”; the next press is a new try', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', lostBefore, lostBefore);
  await tap('Confirm my visit');
  await reads('It was not booked. Please confirm again.');
  await expect.element(heading('Your details')).toBeVisible();
  expect(clinic.sent('/api/checkout/status')).toHaveLength(2);
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  const [first, second, third] = clinic.sent('/api/checkout').map((c) => c.body.request_id);
  expect(second).toBe(first);
  expect(third).not.toBe(first);
  expect(clinic.bookings.size).toBe(1);
});

test('an answer that makes no sense is looked up, not believed', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', (made) => { made(); return new Response('{"receipt":{}}', { headers: { 'Content-Type': 'application/json' } }); });
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(clinic.sent('/api/checkout/status')).toHaveLength(1);
});

test('the clinic took it and dropped it again: said as not booked', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', (made) => { made(); throw new TypeError('Failed to fetch'); }, lostBefore);
  clinic.next('/api/checkout/status', () => {
    const { receipt } = [...clinic.bookings.values()][0]!;
    return new Response(JSON.stringify({ ...receipt, appointment_state: 'cancelled', amount_due_paise: 0, customer_message_code: 'cancelled', next_actions: [] }), { headers: { 'Content-Type': 'application/json' } });
  });
  await tap('Confirm my visit');
  await reads('It was not booked. Please confirm again.');
});

/** The clinic has the booking, but no answer comes through. */
async function unknown(): Promise<void> {
  await atDetails();
  await fillIn();
  clockInHand();
  clinic.next('/api/checkout', lostAfter, lostAfter);
  clinic.always('/api/checkout/status', refuse('temporarily_unavailable', 503));
  await tap('Confirm my visit');
  await reads('Checking whether your visit was booked…');
  await hurry(8000);
  await reads('We cannot tell yet if your visit was booked. Please do not book again.');
}

test('no answer at all: “we cannot tell yet, do not book again”, with a way to ask again and to call', async () => {
  await unknown();
  await expect.element(link('Call 94150 49410')).toHaveAttribute('href', 'tel:+919415049410');
  await expect.element(link('WhatsApp')).toBeVisible();
  expect(seen()).not.toContain('nothing was booked');
  expect(button('Confirm my visit').elements()).toHaveLength(0);
  clinic.clear('/api/checkout/status');
  await tap('Check again');
  await reads('Your visit is booked');
  expect(clinic.bookings.size).toBe(1);
});

test('the page is opened anew while the outcome is open: it is looked up before anything can be booked', async () => {
  await unknown();
  leavePage();
  clinic.clear('/api/checkout/status');
  const slow = held();
  clinic.next('/api/checkout/status', slow.reply);
  await sitePage();
  await press('Book Parul');
  await reads('Checking whether your visit was booked…');
  expect(button('11:20 am').elements()).toHaveLength(0);
  slow.go();
  await reads('Your visit is booked');
  await reads('Dr. Sanjay Gupta');
  /* the name was never kept, so it is not on the slip; whether an email was given is not known either */
  expect(seen()).not.toContain('Ramesh');
});

test('opened anew, and it was never booked: the times stand there, with no key of the old try left', async () => {
  await atDetails();
  await fillIn();
  clockInHand();
  clinic.next('/api/checkout', lostBefore, lostBefore);
  clinic.always('/api/checkout/status', refuse('temporarily_unavailable', 503));
  await tap('Confirm my visit');
  await hurry(8000);
  await reads('We cannot tell yet');
  leavePage();
  clinic.clear('/api/checkout/status');
  await sitePage();
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(Object.keys(sessionStorage).filter((k) => k.startsWith('appointment:'))).toHaveLength(0);
});

test('the clinic answers nothing for a minute: the look-up begins, not a second booking', async () => {
  await atDetails();
  await fillIn();
  clockInHand();
  const never = held();
  clinic.next('/api/checkout', async (made) => { made(); return never.reply(made); }, never.reply);
  await tap('Confirm my visit');
  await soon(() => tries().length).toBe(1);
  await hurry(30_500);
  await soon(() => tries().length).toBe(2);
  await hurry(30_500);
  await reads('Your visit is booked');
  expect(tries()[1]).toEqual(tries()[0]);
  expect(clinic.bookings.size).toBe(1);
});

test('a refusal that is certain ends the try: the next one has a new key', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', refuse('invalid_details', 422));
  await tap('Confirm my visit');
  await reads('Please check your details.');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  const [first, second] = clinic.sent('/api/checkout').map((c) => c.body.request_id);
  expect(second).not.toBe(first);
});

test('while it is being sent, neither Escape nor Close nor Back leaves', async () => {
  await atDetails();
  await fillIn();
  const slow = held();
  clinic.next('/api/checkout', slow.reply);
  await tap('Confirm my visit');
  await expect.element(button('Confirming…')).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await tap('Close');
  const went = new Promise((done) => addEventListener('popstate', done, { once: true }));
  history.back();
  await went;
  await expect.element(button('Confirming…')).toBeVisible();
  slow.go();
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ starts_at: at('2026-12-22', '18:20') });
});

test('two windows at once: the second one’s time is gone, and it is told so', async () => {
  await atDetails();
  await fillIn();
  clinic.book({ starts: at('2026-12-22', '18:20'), phone: '+919839010099' });
  await tap('Confirm my visit');
  await reads('That time has just been taken. Please choose another.');
  expect([...clinic.bookings.values()].filter((b) => b.phone === '+919839010047')).toHaveLength(0);
});

test('the clinic knows the visit but has not settled it: “we cannot tell yet”, never “booked”', async () => {
  await atDetails();
  await fillIn();
  clinic.next('/api/checkout', lostAfter);
  clinic.next('/api/checkout', lostAfter);
  clinic.next('/api/checkout/status', () => {
    const { receipt } = [...clinic.bookings.values()][0]!;
    const { direct_note: _none, ...rest } = receipt;
    return new Response(JSON.stringify({ ...rest, payment_method: 'online', order_state: 'ready', payment_state: 'needs_attention', hold_expires_at: at('2026-12-22', '10:20'), appointment_state: 'payment_review', customer_message_code: 'payment_review', next_actions: ['contact_support'] }), { headers: { 'Content-Type': 'application/json' } });
  });
  await tap('Confirm my visit');
  await reads('We cannot tell yet if your visit was booked.');
  expect(seen()).not.toContain('Your visit is booked');
  await tap('Check again');
  await reads('Your visit is booked');
});
