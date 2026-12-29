/* A visit booked the way patients book it: for oneself, for a parent, for a child; and by video or for a check-up, where a practice offers those. */
import { expect, test, vi } from 'vitest';
import { announced, asked, at, atDetails, bookPage, button, CHECKUPS, clinic, clockInHand, countTaps, field, fillIn, firstTime, heading, hurry, link, note, page, press, reads, robot, seen, sitePage, soon, tap, times, userEvent, VIDEO } from './helpers.ts';

const required = (): number => page.getByRole('textbox').elements().filter((e) => (e as HTMLInputElement).required).length;

test('a visit at the clinic takes three taps and three fields from a doctor’s own button', async () => {
  await sitePage();
  const taps = countTaps();
  await press('Book Sanjay');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('1 of 2');
  await tap('6:20 pm');
  await expect.element(heading('Your details')).toBeVisible();
  await reads('2 of 2');
  await reads('Tuesday 22 December'.replace('Tuesday ', 'Today, '));
  expect(required()).toBe(3);
  await fillIn();
  await tap('Confirm my visit');
  await expect.element(heading('Your visit is booked')).toBeVisible();
  expect(taps()).toBe(3);

  const slip = seen();
  for (const line of ['Dr. Sanjay Gupta', 'At the clinic · ₹1,000', 'Tuesday 22 December', '6:20 pm', 'R. K. Medical Centre', 'Ramesh Verma', 'Pay at the clinic, by UPI or in cash', 'Booking number 4821 0573', 'We will not send an SMS. Save this slip.', 'To change or cancel: Call 94150 49410 WhatsApp']) expect(slip).toContain(line);
  expect(asked()).toMatchObject({ full_name: 'Ramesh Verma', phone: '+919839010047', email: null, service_id: 'physician-clinic', starts_at: at('2026-12-22', '18:20'), booking_for: 'self', age_years: 58, language: 'en', turnstile_token: 'pass-1' });
  expect(asked()).not.toHaveProperty('notes');
  expect(asked()).not.toHaveProperty('declaration');
});

test('from a general Book button it is three taps: a doctor’s next free time leads straight to the details', async () => {
  await sitePage();
  const taps = countTaps();
  await press('Book');
  await expect.element(heading('Which doctor?')).toBeVisible();
  await reads('Today, 11:20 am');
  await soon(() => seen().split('₹1,000').length - 1).toBe(2);
  await reads('1 of 3');
  await firstTime('Dr. Parul');
  await expect.element(heading('Your details')).toBeVisible();
  await reads('3 of 3');
  await reads('Today, 22 December 11:20 am Change');
  expect(required()).toBe(3);
  await fillIn({ name: 'Sunita Rao', age: '34' });
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(taps()).toBe(3);
  expect(asked()).toMatchObject({ service_id: 'gynaecologist-clinic', starts_at: at('2026-12-22', '11:20') });
});

test('the next free time can be changed: her days stand there, everything typed is kept, and Back leads to the doctors', async () => {
  await sitePage();
  await press('Book');
  await firstTime('Dr. Parul');
  await fillIn({ name: 'Sunita Rao', age: '34' });
  await tap('Change the time');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('Dr. Parul Gupta');
  await tap('11:40 am');
  await expect.element(field(/^Name/)).toHaveValue('Sunita Rao');
  await reads('11:40 am');
  /* one step back at a time */
  await tap('Back');
  await expect.element(heading('Choose a time')).toBeVisible();
  await tap('Back');
  await expect.element(heading('Which doctor?')).toBeVisible();
  await firstTime('Dr. Sanjay');
  await expect.element(field(/^Name/)).toHaveValue('Sunita Rao');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ service_id: 'physician-clinic', starts_at: at('2026-12-22', '11:20'), full_name: 'Sunita Rao' });
});

test('the next free time was taken while the details were typed: the times stand there, with what was typed kept', async () => {
  await sitePage();
  await press('Book');
  await firstTime('Dr. Parul');
  await fillIn({ name: 'Sunita Rao', age: '34' });
  clinic.taken.add(at('2026-12-22', '11:20'));
  await tap('Confirm my visit');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('That time has just been taken. Please choose another.');
  await tap('11:40 am');
  await expect.element(field(/^Name/)).toHaveValue('Sunita Rao');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ starts_at: at('2026-12-22', '11:40') });
});

test('the booking number is copied with one press, said, and the button is itself again', async () => {
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, 'writeText').mockImplementation((text) => { copied.push(text); return Promise.resolve(); });
  await atDetails();
  await fillIn();
  await tap('Confirm my visit');
  await reads('Booking number 4821 0573 Copy');
  clockInHand();
  await tap(/^Copy: Booking number/);
  expect(copied).toEqual(['48210573']);
  await reads('Copied');
  await soon(announced).toContain('Copied');
  await hurry(3000);
  await soon(seen).not.toContain('Copied');
});

test('“Not sure?” answers an everyday word with its doctor, and with the danger line where there is one', async () => {
  await sitePage();
  await press('Book');
  const help = button('Not sure? Help me choose');
  await expect.element(help).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(help);
  await expect.element(help).toHaveAttribute('aria-expanded', 'true');
  await tap('Chest discomfort');
  await soon(announced).toContain('Chest pain or trouble breathing now, even mild? Call 112.');
  await expect.element(link('Call 112')).toHaveAttribute('href', 'tel:112');
  await tap('Fever');
  await soon(announced).toContain('Go to hospital now if there is bleeding');
  await tap('Fever');
  await soon(announced).not.toContain('Go to hospital');
  await tap('PCOS (PCOD)');
  await tap('Book with Dr. Parul');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('Dr. Parul Gupta');
});

test('the doctor can be changed from the times, and the new one’s times stand there', async () => {
  await sitePage();
  await press('Book Parul');
  await reads('Dr. Parul Gupta');
  await tap('Change the doctor');
  await expect.element(heading('Which doctor?')).toBeVisible();
  await reads('Today, 11:20 am');
  await times('Dr. Sanjay');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('₹1,000');
  await expect.element(button('8:30 pm')).toBeVisible();
  /* back where the visitor was, not a step further in: nothing is left to go back to */
  expect(button('Back').elements()).toHaveLength(0);
});

test('the time can be changed after typing; everything typed is still there', async () => {
  await atDetails();
  await fillIn();
  await note('Dizzy in the mornings');
  await tap('Change the time');
  await tap('Wednesday 23 December, free times');
  await tap('10:20 am');
  await reads('Tomorrow, 23 December');
  await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
  await expect.element(field(/^Mobile number/)).toHaveValue('98390 10047');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ starts_at: at('2026-12-23', '10:20'), notes: 'Dizzy in the mornings', full_name: 'Ramesh Verma' });
});

/* ---------- for someone else ---------- */
test('for a parent: the patient and the person booking are asked apart, and the parent’s agreement', async () => {
  await sitePage();
  const taps = countTaps();
  await press('Book for your parent');
  await tap('6:40 pm');
  await expect.element(button('For someone else')).toHaveAttribute('aria-pressed', 'true');
  const names = field(/^Name/);
  await userEvent.fill(names.nth(0), 'Kamla Devi');
  await userEvent.fill(field(/^Age/), '71');
  await userEvent.fill(names.nth(1), 'Neha Verma');
  await userEvent.fill(field(/^Mobile number/), '+91 98390-10047');
  await userEvent.click(page.getByRole('checkbox', { name: /^The patient knows about this visit and agrees\./ }));
  await tap('Confirm the visit');
  await reads('Your visit is booked');
  expect(taps()).toBe(4);
  await reads('Kamla Devi');
  expect(asked()).toMatchObject({ full_name: 'Kamla Devi', booker_name: 'Neha Verma', age_years: 71, phone: '+919839010047', booking_for: 'other', declaration: true });
  expect(asked()).not.toHaveProperty('guardian');
});

test('switching between “For me” and “For someone else” keeps the name with the person holding the phone', async () => {
  await atDetails();
  await fillIn({ name: 'Neha Verma', age: '34' });
  await tap('For someone else');
  await expect.element(field(/^Name/).nth(0)).toHaveValue('');
  await expect.element(field(/^Age/)).toHaveValue('');
  await expect.element(field(/^Name/).nth(1)).toHaveValue('Neha Verma');
  await expect.element(field(/^Mobile number/)).toHaveValue('98390 10047');
  await tap('For someone else');
  await tap('For me');
  await expect.element(field(/^Name/)).toHaveValue('Neha Verma');
});

test('without the parent’s agreement nothing is sent, and the tick says what is missing', async () => {
  await sitePage();
  await press('Book for your parent');
  await tap('6:40 pm');
  await userEvent.fill(field(/^Name/).nth(0), 'Kamla Devi');
  await userEvent.fill(field(/^Age/), '71');
  await userEvent.fill(field(/^Name/).nth(1), 'Neha Verma');
  await userEvent.fill(field(/^Mobile number/), '9839010047');
  await tap('Confirm the visit');
  await reads('Tick to agree.');
  const tick = page.getByRole('checkbox');
  await expect.element(tick).toHaveFocus();
  await expect.element(tick).toHaveAccessibleErrorMessage('Tick to agree.');
  expect(clinic.sent('/api/checkout')).toHaveLength(0);
  await userEvent.click(tick);
  await soon(seen).not.toContain('Tick to agree.');
});

test('where the practice books only for the person holding the phone, it is not asked', async () => {
  await atDetails({ change: { switches: { 'booking.forOther': false } } });
  await reads('Your details');
  expect(seen()).not.toContain('For someone else');
  await userEvent.fill(field(/^Age/), '15');
  await reads('A parent or guardian books for a patient under 18.');
  expect(seen()).not.toContain('Book as their parent or guardian');
});

/* ---------- children ---------- */
test('a patient of 15 is booked by a parent, with one press and nothing typed twice', async () => {
  await atDetails();
  await fillIn({ name: 'Aarav Verma', age: '15' });
  await soon(announced).toContain('A parent or guardian books for a patient under 18.');
  await tap('Confirm my visit');
  await expect.element(field(/^Age/)).toHaveFocus();
  expect(clinic.sent('/api/checkout')).toHaveLength(0);
  await tap('Book as their parent or guardian');
  await expect.element(field(/^Name/).nth(0)).toHaveValue('Aarav Verma');
  await expect.element(field(/^Age/)).toHaveValue('15');
  await userEvent.fill(field(/^Name/).nth(1), 'Neha Verma');
  await userEvent.click(page.getByRole('checkbox', { name: /^I am their parent or guardian, and I agree to this visit\./ }));
  await tap('Confirm the visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ full_name: 'Aarav Verma', booker_name: 'Neha Verma', age_years: 15, guardian: true, declaration: true });
});

test('either doctor’s visit for a patient under 18 is booked by a parent or guardian; no youngest age is named', async () => {
  await sitePage();
  for (const [name, time] of [['Book Parul', '11:20 am'], ['Book Sanjay', '6:20 pm']] as const) {
    await press(name);
    await tap(time);
    await userEvent.fill(field(/^Age/), '4');
    await reads('A parent or guardian books for a patient under 18.');
    expect(seen()).not.toMatch(/sees (children|adults)|paediatrician/);
    await userEvent.fill(field(/^Age/), '18');
    await soon(seen).not.toContain('A parent or guardian');
    await tap('Close');
    await tap('Leave');
  }
});

/* ---------- email and video ---------- */
test('while the clinic sends email, an address may be given: the slip says where the confirmation goes and how to find the visit', async () => {
  clinic.channels = ['email'];
  await atDetails();
  await fillIn();
  await reads('For your slip by email, and to find your visit later.');
  await userEvent.fill(field(/^Email/), 'ramesh@example.com');
  await tap('Confirm my visit');
  await reads('We are sending this to ramesh@example.com. Change or cancel in My booking');
  await expect.element(link('Change or cancel in My booking')).toHaveAttribute('href', '/my-booking');
  expect(asked()).toMatchObject({ email: 'ramesh@example.com' });
  expect(seen()).not.toContain('We will not send an SMS');
});

test('a video visit is offered only when one can be booked; it needs an email and says how it is paid', async () => {
  clinic.channels = ['email'];
  clinic.video = true;
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await userEvent.click(page.getByRole('button', { name: /^Video visit/ }));
  await reads('If you need to be examined, choose a clinic visit.');
  /* place and price are said once: on the switch itself */
  await reads('Dr. Sanjay Gupta Change At the clinic ₹1,000 Video visit ₹500');
  await expect.element(button(/^Video visit/)).toHaveAttribute('aria-pressed', 'true');
  await tap('6:20 pm');
  await reads('We send the video link here.');
  await reads('Pay by UPI, before the call. We send you the details when you book.');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Add an email for the video link.');
  await expect.element(field(/^Email/)).toHaveFocus();
  expect(clinic.sent('/api/checkout')).toHaveLength(0);
  await userEvent.fill(field(/^Email/), 'ramesh@example');
  await tap('Confirm my visit');
  await reads('Check the email address.');
  await userEvent.fill(field(/^Email/), 'ramesh@example.com');
  await soon(seen).not.toContain('Check the email address.');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  const slip = seen();
  expect(slip).toContain('Pay by UPI, before the call');
  expect(slip).toContain('We will send you the UPI details and the video link.');
  expect(slip).not.toContain('R. K. Medical Centre 18/469/1');
  expect(slip).not.toContain('Directions');
  expect(asked()).toMatchObject({ service_id: 'physician-video', email: 'ramesh@example.com' });
});

test('back to “At the clinic” from video: the clinic’s fee and an email nobody must give', async () => {
  clinic.channels = ['email'];
  clinic.video = true;
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await userEvent.click(page.getByRole('button', { name: /^Video visit/ }));
  await expect.element(button(/^Video visit/)).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(page.getByRole('button', { name: /^At the clinic/ }));
  await expect.element(button(/^At the clinic/)).toHaveAttribute('aria-pressed', 'true');
  await expect.element(button(/^Video visit/)).toHaveAttribute('aria-pressed', 'false');
  await tap('6:20 pm');
  await reads('At the clinic · ₹1,000');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ service_id: 'physician-clinic', email: null });
});

test('a doctor who only has video visits open is booked by video from the start', async () => {
  clinic.channels = ['email'];
  clinic.video = true;
  clinic.clinicOff = true;
  await sitePage({ change: VIDEO });
  await press('Book');
  await reads('₹600');
  await reads('Today, 11:20 am');
  await times('Dr. Parul');
  await reads('Video visit · ₹600');
  expect(page.getByRole('button', { name: /^At the clinic/ }).elements()).toHaveLength(0);
});

test('from that doctor’s own button too, the video visit’s times stand there', async () => {
  Object.assign(clinic, { channels: ['email'], video: true, clinicOff: true });
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await reads('Video visit · ₹500');
  await tap('6:20 pm');
  await reads('We send the video link here.');
});

test('while no email can be sent, nothing about video is offered; the way to ask is named', async () => {
  clinic.video = true;
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(page.getByRole('button', { name: /^Video visit/ }).elements()).toHaveLength(0);
  await expect.element(link('Help, or a video visit? WhatsApp us')).toBeVisible();
});

test('the practice has no video visits: even where the booking system offers one, no step, word or link names it', async () => {
  Object.assign(clinic, { channels: ['email'], video: true });
  await sitePage();
  const never = (): void => { expect(document.body.innerText).not.toMatch(/video/i); };
  await press('Book');
  await reads('Today, 11:20 am');
  never();
  await times('Dr. Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  never();
  await tap('6:20 pm');
  await fillIn();
  never();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  never();
  expect(clinic.sent('/api/availability').map((c) => c.query.get('service_id'))).not.toContain('physician-video');
  expect(asked()).toMatchObject({ service_id: 'physician-clinic' });
});

/* ---------- a check-up ---------- */
test('from a check-up, its name and price stand ready in the note; the visitor’s own words stay', async () => {
  await sitePage({ change: CHECKUPS });
  await press('Book the check-up');
  await tap('6:20 pm');
  await expect.element(field(/^Anything Dr. Sanjay should know/)).toHaveValue('Diabetes check-up (₹2,850)');
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(asked()).toMatchObject({ notes: 'Diabetes check-up (₹2,850)' });
  await tap('Close');
  await press('Book Sanjay');
  await tap('6:40 pm');
  await expect.element(button('Add a note for Dr. Sanjay')).toBeVisible();
  expect(field(/^Anything Dr. Sanjay should know/).elements()).toHaveLength(0);
});

test('the check-up’s note belongs to its own doctor: with the other one it is empty', async () => {
  await sitePage({ change: CHECKUPS });
  await press('Book the check-up');
  await tap('Change the doctor');
  await times('Dr. Parul');
  await tap('11:20 am');
  await tap('Add a note for Dr. Parul');
  await expect.element(field(/^Anything Dr. Parul should know/)).toHaveValue('');
});

test('where the practice takes no note, none is asked and no check-up is named', async () => {
  await atDetails({ change: { switches: { ...CHECKUPS.switches, 'booking.note': false } } });
  expect(page.getByRole('textbox', { name: /should know/ }).elements()).toHaveLength(0);
  expect(button(/^Add a note/).elements()).toHaveLength(0);
});

/* ---------- the form itself ---------- */
test('nothing is marked wrong before a field is left; then each says in a few words what it needs', async () => {
  await atDetails();
  await userEvent.click(field(/^Name/));
  await userEvent.keyboard('R');
  expect(seen()).not.toContain('Enter your name.');
  await userEvent.keyboard('{Enter}');
  await expect.element(field(/^Age/)).toHaveFocus();
  await reads('Enter your name.');
  await expect.element(field(/^Name/)).toHaveAccessibleErrorMessage('Enter your name.');
  await userEvent.keyboard('{Enter}');
  await expect.element(field(/^Mobile number/)).toHaveFocus();
  expect(seen()).not.toContain('Enter your age.');
  await userEvent.keyboard('12345{Tab}');
  await reads('Enter a 10-digit mobile number.');
  await userEvent.fill(field(/^Age/), '130');
  await tap('Confirm my visit');
  await reads('Enter your age.');
  await expect.element(field(/^Name/)).toHaveFocus();
  await userEvent.fill(field(/^Name/), 'Ra');
  await soon(seen).not.toContain('Enter your name.');
  expect(clinic.sent('/api/checkout')).toHaveLength(0);
});

test('the age takes figures only; a number pasted with +91 or 0 is cleaned, not refused', async () => {
  await atDetails();
  await userEvent.click(field(/^Age/));
  await userEvent.keyboard('5a8');
  await expect.element(field(/^Age/)).toHaveValue('58');
  for (const typed of ['+91 98390 10047', '098390-10047', '919839010047']) {
    await userEvent.fill(field(/^Mobile number/), typed);
    await userEvent.tab();
    await expect.element(field(/^Mobile number/)).toHaveValue('98390 10047');
  }
  expect(seen()).not.toContain('Enter a 10-digit mobile number.');
});

/* ---------- days and times ---------- */
test('the first day with a free time is open; a taken time stays in its place and cannot be pressed', async () => {
  clinic.taken.add(at('2026-12-22', '18:20'));
  await sitePage();
  await press('Book Sanjay');
  await expect.element(heading('Today, 22 December')).toBeVisible();
  await expect.element(button('6:40 pm')).toBeVisible();
  expect(button('6:20 pm').elements()).toHaveLength(0);
  const keys = [...document.querySelectorAll('.bk-session')].map((s) => [...s.querySelectorAll('.bk-time')].map((k) => k.textContent));
  expect(keys[2]!.slice(0, 4)).toEqual(['6:00', '6:20', '6:40', '7:00']);
  /* what can no longer be booked this morning has left, row by row; the clinic wants an hour's notice */
  expect(keys[0]![0]).toBe('11:20');
});

test('a day without times keeps the choice and says why', async () => {
  clinic.full.add('2026-12-24');
  clinic.off.add('2026-12-27');
  await sitePage();
  await press('Book Sanjay');
  await tap('Sunday 27 December, no free times');
  await soon(announced).toContain('Dr. Sanjay is not at the clinic on Sunday 27 December.');
  await tap('Thursday 24 December, no free times');
  await soon(announced).toContain('No free times on Thursday 24 December.');
  await expect.element(button('Tuesday 22 December, free times')).toHaveAttribute('aria-pressed', 'true');
  await expect.element(heading('Today, 22 December')).toBeVisible();
  await tap('Friday 1 January, free times');
  await soon(announced).not.toContain('No free times on');
  await expect.element(heading('Friday 1 January')).toBeVisible();
});

test('a morning that is full says so; the evening’s times stand under it', async () => {
  for (const h of ['10', '11', '12', '13']) for (const m of ['00', '20', '40']) clinic.taken.add(at('2026-12-23', `${h}:${m}`));
  await sitePage();
  await press('Book Sanjay');
  await tap('Wednesday 23 December, free times');
  await reads('Tomorrow, 23 December Morning No free times Afternoon No free times Evening 6:00 6:20');
  await expect.element(button('6:00 pm')).toBeVisible();
});

test('a doctor’s days away stand under the calendar', async () => {
  clinic.away.gynaecologist = [
    { starts_at: at('2026-12-24', '00:00'), ends_at: at('2026-12-27', '00:00') },
    { starts_at: at('2026-12-30', '00:00'), ends_at: at('2026-12-31', '00:00') },
    { starts_at: at('2026-12-31', '00:00'), ends_at: at('2027-01-03', '00:00') },
    { starts_at: at('2027-02-01', '00:00'), ends_at: at('2027-02-05', '00:00') },
  ];
  await sitePage();
  await press('Book Parul');
  await reads('Dr. Parul is away from Thursday 24 to Saturday 26 December.');
  await reads('Dr. Parul is away on Wednesday 30 December.');
  await reads('Dr. Parul is away from Thursday 31 December to Saturday 2 January.');
  expect(seen()).not.toContain('February');
});

test('the address of the booking page chooses doctor, person and check-up', async () => {
  await bookPage('?doctor=physician&for=other&checkup=older-parent', { change: CHECKUPS });
  await tap('6:20 pm');
  await expect.element(button('For someone else')).toHaveAttribute('aria-pressed', 'true');
  await expect.element(field(/^Anything Dr. Sanjay should know/)).toHaveValue('Check-up after 60 (₹2,200)');
  expect(robot.scripts).toBeLessThanOrEqual(1);
});
