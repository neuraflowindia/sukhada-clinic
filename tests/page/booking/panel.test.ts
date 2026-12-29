/* The panel as a thing on the page: how it opens and closes, where the focus goes, what a screen reader hears, what is kept. */
import { expect, test, vi } from 'vitest';
import { refuse } from './clinic.ts';
import { at, atDetails, button, clinic, field, fillIn, heading, leavePage, left, link, NOTE, page, press, reads, seen, sitePage, soon, spoken, styles, tap, times, userEvent, wordsAnswer } from './helpers.ts';

const dialog = page.getByRole('dialog', { includeHidden: true });
const open = (): boolean => !!document.querySelector<HTMLDialogElement>('.bk-dialog')?.open;
const goBack = async (): Promise<void> => { const went = new Promise((done) => addEventListener('popstate', done, { once: true })); history.back(); await went; };
const inside = (): boolean => !!document.activeElement?.closest('.bk-dialog');

/* ---------- opening ---------- */
test('nothing of the booking is loaded or asked for before a Book button is touched', async () => {
  await sitePage();
  await userEvent.click(button('Menu'));
  await userEvent.click(link('Visit us'));
  expect(clinic.calls).toHaveLength(0);
  expect(document.querySelector('.bk-host')).toBeNull();
});

test('the keyboard’s focus on a Book button is enough to have the times ready', async () => {
  await sitePage();
  (link('Book Sanjay').element() as HTMLElement).focus();
  await soon(() => clinic.sent('/api/availability').length).toBe(1);
  expect(clinic.sent('/api/availability')[0]!.query.get('service_id')).toBe('physician-clinic');
  expect(open()).toBe(false);
  await userEvent.keyboard('{Enter}');
  await soon(open).toBe(true);
  await expect.element(button('6:20 pm')).toBeVisible();
  /* what was asked for early is used, not asked for again */
  expect(clinic.sent('/api/availability')).toHaveLength(1);
  expect(clinic.sent('/api/booking-policy')).toHaveLength(1);
});

test('Ctrl, Shift, Alt or ⌘ with the press opens the page’s own link, not the panel', async () => {
  await sitePage();
  const a = link('Book Sanjay').element();
  a.addEventListener('click', (e) => { setTimeout(() => {}); void e; });
  for (const key of ['ctrlKey', 'shiftKey', 'altKey', 'metaKey']) {
    const e = new MouseEvent('click', { bubbles: true, cancelable: true, [key]: true });
    let taken = false;
    addEventListener('click', (x) => { taken = x.defaultPrevented; x.preventDefault(); }, { once: true });
    a.dispatchEvent(e);
    expect(taken).toBe(false);
  }
  expect(open()).toBe(false);
});

test('the words cannot be loaded: the button leads to the booking page, as a plain link does', async () => {
  await sitePage();
  wordsAnswer(() => new Response(null, { status: 503 }));
  await userEvent.click(link('Book Parul'));
  await soon(() => left).toEqual(['/book?doctor=gynaecologist']);
  expect(open()).toBe(false);
});

test('its styles cannot be loaded: the same; and the next press tries again', async () => {
  await sitePage();
  styles.broken = true;
  await userEvent.click(link('Book Parul'));
  await soon(() => left).toEqual(['/book?doctor=gynaecologist']);
  expect(open()).toBe(false);
  styles.broken = false;
  await press('Book Parul');
  await expect.element(button('11:20 am')).toBeVisible();
});

test('links that are no Book buttons are left alone, a broken one too', async () => {
  await sitePage();
  for (const [name, href] of [['Call', 'tel:+919415049410'], ['Broken', 'http://['], ['Our doctors', '/doctors?doctor=physician']]) {
    const a = Object.assign(document.createElement('a'), { textContent: name, href });
    document.body.append(a);
    let taken = true;
    addEventListener('click', (e) => { taken = e.defaultPrevented; e.preventDefault(); }, { once: true });
    a.click();
    expect(taken, name).toBe(false);
  }
  expect(clinic.calls).toHaveLength(0);
});

test('an open menu gives way to the booking', async () => {
  await sitePage();
  const menu = Object.assign(document.createElement('dialog'), { innerHTML: '<a href="/book?doctor=physician">Book here</a>' });
  document.body.append(menu);
  menu.showModal();
  await userEvent.click(page.getByRole('link', { name: 'Book here' }));
  await soon(open).toBe(true);
  expect(menu.open).toBe(false);
});

/* ---------- focus and a screen reader ---------- */
test('the focus goes to the step’s title, stays inside the panel, and comes back to the button that opened it', async () => {
  await sitePage();
  await press('Book Parul');
  await expect.element(heading('Choose a time')).toHaveFocus();
  await expect.element(button('11:20 am')).toBeVisible();
  for (let i = 0; i < 60; i += 1) await userEvent.keyboard('{Tab}');
  expect(inside() || document.activeElement === document.body).toBe(true);
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
  expect(inside() || document.activeElement === document.body).toBe(true);
  await tap('11:20 am');
  await expect.element(heading('Your details')).toHaveFocus();
  await tap('Back');
  await expect.element(heading('Choose a time')).toHaveFocus();
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  await expect.element(link('Book Parul')).toHaveFocus();
});

test('a visit can be booked with the keyboard alone', async () => {
  await sitePage();
  (link('Book Sanjay').element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(button('11:20 am')).toBeVisible();
  for (let i = 0; i < 40 && document.activeElement?.getAttribute('data-at') !== at('2026-12-22', '11:20'); i += 1) await userEvent.keyboard('{Tab}');
  await userEvent.keyboard('{Enter}');
  await expect.element(heading('Your details')).toHaveFocus();
  for (let i = 0; i < 12 && document.activeElement?.id !== 'bk-name'; i += 1) await userEvent.keyboard('{Tab}');
  /* the keyboard's "Next" goes from field to field; after the last one it confirms */
  await userEvent.keyboard('Ramesh Verma{Enter}58{Enter}9839010047');
  await userEvent.keyboard('{Tab}{Tab}{Enter}');
  await reads('Your visit is booked');
  await expect.element(heading('Your visit is booked')).toHaveFocus();
});

test('a screen reader hears the panel by its step, the step by its number, each day in words and each time with its half of the day', async () => {
  await sitePage({ change: NOTE });
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(await spoken('dialog')).toEqual(['Choose a time']);
  const buttons = await spoken('button');
  for (const name of ['Close', 'Change the doctor', 'Tuesday 22 December, free times', 'Sunday 27 December, free times', '11:20 am', '6:20 pm']) expect(buttons).toContain(name);
  expect(await spoken('StaticText')).toContain('Step 1 of 2');
  expect((await spoken('StaticText')).join(' ')).not.toContain('1 of 2 Step');
  await tap('6:20 pm');
  await expect.element(heading('Your details')).toBeVisible();
  expect(await spoken('textbox')).toEqual(['Name', 'Age', 'Mobile number']);
  /* the note stands behind its button; pressed, its field is there and has the focus */
  await tap('Add a note for Dr. Sanjay');
  expect(await spoken('textbox')).toEqual(['Name', 'Age', 'Mobile number', 'Anything Dr. Sanjay should know']);
  await expect.element(field(/^Anything Dr. Sanjay should know/)).toHaveFocus();
  /* a button's label is said once, though it is drawn twice */
  expect(await spoken('button')).toContain('Confirm my visit');
  for (const f of ['Name', 'Age', 'Mobile number']) await expect.element(field(f)).toBeRequired();
  expect(await spoken('region')).toContain('Booking slip');
});

/* ---------- closing ---------- */
test('with nothing chosen, Escape, Close, a press outside and Back each close it at once', async () => {
  await sitePage();
  const before = history.length;
  const ways: Array<() => Promise<unknown>> = [
    () => userEvent.keyboard('{Escape}'),
    () => tap('Close'),
    () => userEvent.click(dialog, { position: { x: -200, y: 300 }, force: true }),
    () => goBack(),
  ];
  for (const way of ways) {
    await press('Book Sanjay');
    await expect.element(button('6:20 pm')).toBeVisible();
    await way();
    await soon(open).toBe(false);
    await expect.element(link('Book Sanjay')).toHaveFocus();
    expect(location.pathname).toBe('/');
    await soon(() => (history.state as { bk?: number } | null)?.bk).toBeUndefined();
  }
  /* closing takes its own steps out of the browser's history: they do not pile up */
  expect(history.length).toBeLessThanOrEqual(before + 1);
});

test('a browser that does not close dialogs by itself: a press outside still closes', async () => {
  const own = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'closedBy')!;
  delete (HTMLDialogElement.prototype as unknown as { closedBy?: string }).closedBy;
  try {
    await sitePage();
    await press('Book Sanjay');
    const d = document.querySelector<HTMLDialogElement>('.bk-dialog')!;
    d.removeAttribute('closedby');
    await userEvent.click(heading('Choose a time'));
    expect(open()).toBe(true);
    d.click();
    await soon(open).toBe(false);
  } finally { Object.defineProperty(HTMLDialogElement.prototype, 'closedBy', own); }
});

test('with the panel closed the browser’s Back belongs to the page again', async () => {
  await sitePage();
  history.pushState(null, '', '#visit');
  await press('Book Sanjay');
  await tap('Close');
  await soon(open).toBe(false);
  await soon(() => (history.state as { bk?: number } | null)?.bk).toBeUndefined();
  await new Promise((done) => { setTimeout(done, 450); });
  await goBack();
  expect(open()).toBe(false);
  expect(location.hash).toBe('');
});

test('with a time chosen it asks once, and says what it asks; “Stay” keeps everything', async () => {
  await atDetails();
  await fillIn();
  await userEvent.keyboard('{Escape}');
  const question = page.getByRole('alertdialog', { name: 'Leave without booking?' });
  await expect.element(question).toBeVisible();
  await expect.element(button('Stay')).toHaveFocus();
  /* the form behind the question cannot be reached meanwhile */
  expect(document.querySelector('.bk-body')?.hasAttribute('inert')).toBe(true);
  await tap('Stay');
  expect(question.elements()).toHaveLength(0);
  await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
  await userEvent.keyboard('{Escape}');
  await expect.element(question).toBeVisible();
  await userEvent.keyboard('{Escape}');
  await soon(() => question.elements().length).toBe(0);
  expect(open()).toBe(true);
});

/** Each way out of a half-filled booking, once the question stands there. */
const LEAVING: Array<[string, () => Promise<unknown>]> = [
  ['“Leave”', () => tap('Leave')],
  ['Close, pressed again', () => tap('Close')],
];
test.each(LEAVING)('leaving a half-filled booking (%s): it closes and what was typed is gone', async (_name, leave) => {
  await atDetails();
  await fillIn();
  await tap('Close');
  await leave();
  await soon(open).toBe(false);
  await expect.element(link('Book Sanjay')).toHaveFocus();
  expect(document.body.innerHTML).not.toContain('Ramesh');
  await press('Book Sanjay');
  await tap('6:20 pm');
  await expect.element(field(/^Name/)).toHaveValue('');
  await expect.element(field(/^Mobile number/)).toHaveValue('');
});

test('the browser’s Back from the first step asks too; pressed again it leaves, and nothing typed stays on a shared phone', async () => {
  await atDetails();
  await fillIn();
  await goBack();
  await expect.element(heading('Choose a time')).toBeVisible();
  await goBack();
  await expect.element(page.getByRole('alertdialog')).toBeVisible();
  await goBack();
  await soon(open).toBe(false);
  await press('Book Sanjay');
  await tap('6:20 pm');
  await expect.element(field(/^Name/)).toHaveValue('');
});

test('the browser’s Back goes one step back at a time, keeping what was typed', async () => {
  await sitePage();
  await press('Book');
  await times('Dr. Sanjay');
  await tap('6:20 pm');
  await fillIn();
  await goBack();
  await expect.element(heading('Choose a time')).toBeVisible();
  await goBack();
  await expect.element(heading('Which doctor?')).toBeVisible();
  await times('Dr. Parul');
  await tap('11:20 am');
  await expect.element(field(/^Name/)).toHaveValue('Ramesh Verma');
});

/* ---------- after the booking ---------- */
const booked = async (): Promise<void> => { await atDetails(); await fillIn(); await tap('Confirm my visit'); await reads('Your visit is booked'); };

test('the browser’s Forward after a Back changes nothing: the time is chosen anew', async () => {
  await atDetails();
  await goBack();
  await expect.element(heading('Choose a time')).toBeVisible();
  const went = new Promise((done) => addEventListener('popstate', done, { once: true }));
  history.forward();
  await went;
  await expect.element(heading('Choose a time')).toBeVisible();
  await tap('6:40 pm');
  await reads('6:40 pm');
  await expect.element(heading('Your details')).toBeVisible();
});

test('Back from the slip closes the panel and never shows the filled form again', async () => {
  await booked();
  await goBack();
  await soon(open).toBe(false);
  await press('Book Sanjay');
  await expect.element(heading('Choose a time')).toBeVisible();
  await tap('6:40 pm');
  await expect.element(field(/^Name/)).toHaveValue('');
});

test('for half an hour the visit can be seen again in this tab, without the name; then it is gone', async () => {
  await booked();
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  await press('Book Parul');
  await reads('You have a visit booked.');
  await tap('See it');
  await reads('Your visit is booked');
  await reads('Booking number 4821 0573');
  expect(seen()).not.toContain('Ramesh');
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  vi.setSystemTime(Date.now() + 29 * 60_000);
  await press('Book Parul');
  await reads('You have a visit booked.');
  await tap('Close');
  await soon(open).toBe(false);
  vi.setSystemTime(Date.now() + 2 * 60_000);
  await press('Book Parul');
  await expect.element(heading('Choose a time')).toBeVisible();
  expect(seen()).not.toContain('You have a visit booked.');
  expect(sessionStorage).toHaveLength(0);
});

test('“See it” after half an hour has just passed: the line leaves, booking goes on', async () => {
  await booked();
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  await press('Book Sanjay');
  await reads('You have a visit booked.');
  vi.setSystemTime(Date.now() + 31 * 60_000);
  await tap('See it');
  await soon(seen).not.toContain('You have a visit booked.');
  await expect.element(heading('Choose a time')).toBeVisible();
});

test('“See it” when the clinic no longer knows the visit, or does not answer: back to the times', async () => {
  await booked();
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  await press('Book Sanjay');
  clinic.next('/api/checkout/status', refuse('temporarily_unavailable', 503));
  await tap('See it');
  await expect.element(heading('Choose a time')).toBeVisible();
  await reads('Something went wrong on our side. Please try again, or call us.');
  clinic.bookings.clear();
  await tap('See it');
  await soon(seen).not.toContain('You have a visit booked.');
  expect(sessionStorage).toHaveLength(0);
});

test('“See it” without a connection says so, and the times stay', async () => {
  await booked();
  await goBack();
  await press('Book Sanjay');
  await reads('You have a visit booked.');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  clinic.always('/api/checkout/status', () => { throw new TypeError('Failed to fetch'); });
  await tap('See it');
  await reads('You are offline.');
  await expect.element(heading('Choose a time')).toBeVisible();
});

test('a visit cancelled meanwhile is seen as cancelled', async () => {
  await booked();
  await userEvent.keyboard('{Escape}');
  await soon(open).toBe(false);
  const one = [...clinic.bookings.values()][0]!;
  Object.assign(one.receipt, { appointment_state: 'cancelled', amount_due_paise: 0, cancelled_at: at('2026-12-22', '10:05') });
  await press('Book Sanjay');
  await tap('See it');
  await reads('Cancelled');
  expect(seen()).not.toContain('Your visit is booked');
  expect(seen()).not.toContain('Pay at the clinic');
  for (const over of ['Save slip', 'Send to me or family on WhatsApp', 'Add to calendar']) expect([...button(over).elements(), ...link(over).elements()], over).toHaveLength(0);
});

test('a page left with a half-filled form keeps nothing of it', async () => {
  await atDetails();
  await fillIn();
  leavePage();
  await sitePage();
  await press('Book Sanjay');
  await tap('6:20 pm');
  await expect.element(field(/^Name/)).toHaveValue('');
});

/* ---------- movement ---------- */
test('a tapped time fills before the screen moves on; with less motion the next step stands there at once', async () => {
  await sitePage();
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  (button('6:20 pm').element() as HTMLElement).click();
  await soon(() => document.querySelector('.bk-time.is-tapped')?.textContent).toBe('6:20');
  await expect.element(heading('Your details')).toBeVisible();
  leavePage();
  document.documentElement.dataset.motion = 'reduce';
  await atDetails();
  await fillIn();
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(document.querySelector('.sl')?.classList.contains('is-fresh')).toBe(false);
});

test('the times are asked for again after a minute, and not before', async () => {
  await sitePage();
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  await tap('Close');
  await soon(open).toBe(false);
  await press('Book Sanjay');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(clinic.sent('/api/availability')).toHaveLength(1);
  await tap('Close');
  await soon(open).toBe(false);
  clinic.taken.add(at('2026-12-22', '18:20'));
  vi.setSystemTime(Date.now() + 61_000);
  await press('Book Sanjay');
  await soon(() => button('6:20 pm').elements().length).toBe(0);
});
