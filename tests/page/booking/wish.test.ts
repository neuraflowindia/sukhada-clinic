/* What a link asks for besides the doctor: a video visit (?visit=video), and the day whose bar was pressed in the week's calendar
   (?day=…, data-book-day). It opens there, and ends with the first choice the visitor makes. */
import { beforeEach, expect, test } from 'vitest';
import { bookPage, button, clinic, heading, link, page, reads, seen, sitePage, soon, tap, times, userEvent, VIDEO } from './helpers.ts';

const day = () => page.getByRole('button', { pressed: true, name: /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/ });
const kind = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
/** A page with one more Book link on it, pressed. */
async function pressed(href: string, data: Record<string, string> = {}): Promise<void> {
  await sitePage({ change: VIDEO });
  const a = Object.assign(document.createElement('a'), { href, textContent: 'This one' });
  Object.assign(a.dataset, data);
  document.querySelector('main')!.append(a);
  await userEvent.click(link('This one'));
}
const asked = (): string[] => clinic.sent('/api/availability').map((c) => c.query.get('service_id')!);

beforeEach(() => { Object.assign(clinic, { channels: ['email'], video: true }); });

test.each([
  ['the panel, from the address', () => pressed('/book?doctor=physician&visit=video')],
  ['the panel, from the mark on the link', () => pressed('/book?doctor=physician', { bookVisit: 'video' })],
  ['the booking page', () => bookPage('?doctor=physician&visit=video', { change: VIDEO })],
])('a video visit asked for: %s opens on it, and back to the clinic is one press', async (_, open) => {
  await open();
  await expect.element(kind('Video visit')).toHaveAttribute('aria-pressed', 'true');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(asked()).toContain('physician-video');
  await userEvent.click(kind('At the clinic'));
  await expect.element(kind('At the clinic')).toHaveAttribute('aria-pressed', 'true');
  await tap('6:20 pm');
  await expect.element(heading('Your details')).toBeVisible();
  expect(seen()).toContain('₹1,000');
});

test('no doctor named: both show the fee of a video visit, and the one chosen opens on it', async () => {
  await bookPage('?visit=video', { change: VIDEO });
  await expect.element(heading('Which doctor?')).toBeVisible();
  await reads('₹600');
  expect(seen()).toContain('₹500');
  expect(seen()).not.toContain('₹1,000');
  await times('Dr. Parul');
  await expect.element(kind('Video visit')).toHaveAttribute('aria-pressed', 'true');
});

test('a choice of the visitor ends the wish: another doctor afterwards opens at the clinic', async () => {
  await bookPage('?doctor=physician&visit=video', { change: VIDEO });
  await expect.element(kind('Video visit')).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(kind('At the clinic'));
  await userEvent.click(page.getByRole('button', { name: /^Change/ }).first());
  await times('Dr. Parul');
  await expect.element(heading('Choose a time')).toBeVisible();
  await expect.element(kind('At the clinic')).toHaveAttribute('aria-pressed', 'true');
});

test('while video cannot be booked, the link opens on the clinic and says nothing about video', async () => {
  clinic.video = false;
  await pressed('/book?doctor=physician&visit=video');
  await expect.element(button('6:20 pm')).toBeVisible();
  expect(asked()).not.toContain('physician-video');
  await tap('6:20 pm');
  await reads('₹1,000');
});

test.each([
  ['the panel, from the address', () => pressed('/book?doctor=physician&day=2026-12-24')],
  ['the panel, from the mark on the link', () => pressed('/book?doctor=physician', { bookDay: '2026-12-24' })],
  ['the booking page', () => bookPage('?doctor=physician&day=2026-12-24')],
])('a day asked for: %s opens on it', async (_, open) => {
  await open();
  await expect.element(day()).toHaveAccessibleName(/^Thursday 24 December/);
  await expect.element(button('10:20 am')).toBeVisible();
});

test('the day waits while the doctor is still being chosen, and also holds for the other one', async () => {
  await pressed('/book?day=2026-12-24');
  await times('Dr. Parul');
  await expect.element(day()).toHaveAccessibleName(/^Thursday 24 December/);
  await userEvent.click(page.getByRole('button', { name: /^Change/ }).first());
  await times('Dr. Sanjay');
  await soon(() => seen()).toContain('Evening 6:00');
  await expect.element(day()).toHaveAccessibleName(/^Thursday 24 December/);
});

test('a day without a free time is said, and the first free day is open; a day nobody can book is passed over', async () => {
  clinic.full.add('2026-12-24');
  await bookPage('?doctor=physician&day=2026-12-24');
  await reads('No free times on Thursday 24 December.');
  await expect.element(day()).toHaveAccessibleName(/^Tuesday 22 December/);
  await userEvent.click(page.getByRole('button', { name: /^Friday 25 December/ }));
  await soon(() => seen()).not.toContain('No free times');
});
test.each(['2027-03-01', 'soon', ''])('the day "%s" is passed over in silence', async (wished) => {
  await bookPage(`?doctor=physician&day=${wished}`);
  await expect.element(day()).toHaveAccessibleName(/^Tuesday 22 December/);
  expect(seen()).not.toContain('No free times');
});

test('a chosen day ends the wish', async () => {
  await bookPage('?doctor=physician&day=2026-12-24');
  await expect.element(day()).toHaveAccessibleName(/^Thursday 24 December/);
  await userEvent.click(page.getByRole('button', { name: /^Friday 25 December/ }));
  await userEvent.click(page.getByRole('button', { name: /^Change/ }).first());
  await times('Dr. Parul');
  await expect.element(day()).toHaveAccessibleName(/^Tuesday 22 December/);
});

test('the next Book button without a wish opens as always', async () => {
  await pressed('/book?doctor=physician&visit=video&day=2026-12-24');
  await expect.element(day()).toHaveAccessibleName(/^Thursday 24 December/);
  await userEvent.keyboard('{Escape}');
  await soon(() => document.querySelector<HTMLDialogElement>('.bk-dialog')!.open).toBe(false);
  await userEvent.click(link('Book Sanjay'));
  await expect.element(day()).toHaveAccessibleName(/^Tuesday 22 December/);
  await expect.element(kind('At the clinic')).toHaveAttribute('aria-pressed', 'true');
});
