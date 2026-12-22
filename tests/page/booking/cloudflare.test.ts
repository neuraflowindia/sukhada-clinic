/* Cloudflare's check when its script is kept from the page, by an advertisement blocker or an office network. In a file of its own:
   a script that has arrived once stays for the whole visit. */
import { expect, test } from 'vitest';
import { atDetails, clinic, fillIn, link, reads, robot, seen, soon, tap } from './helpers.ts';

test.each(['emptied', 'stopped'] as const)('its script is %s: said in words, with the phone, and nothing is sent; let through, the same press books', async (how) => {
  delete window.turnstile;
  robot.blocked = how;
  await atDetails();
  await fillIn();
  await soon(() => robot.scripts).toBe(1);
  /* nobody is told before it matters */
  expect(seen()).not.toContain('Something went wrong');
  await tap('Confirm my visit');
  await reads('Something went wrong on our side. Please try again, or call us.');
  await expect.element(link('Call 0522 470 1928')).toHaveAttribute('href', 'tel:+915224701928');
  expect(clinic.sent('/api/checkout')).toHaveLength(0);
  if (how === 'emptied') return;
  robot.blocked = false;
  await tap('Confirm my visit');
  await reads('Your visit is booked');
  expect(robot.drawn).toHaveLength(1);
});

/* the panel and the booking pages each carry their own copy of the check */
const copy = async (n: number): Promise<typeof import('../../../src/lib/booking/turnstile.ts')> => import(/* @vite-ignore */ `../../../src/lib/booking/turnstile.ts?visit=${n}`) as never;
const wanted = { place: document.body, siteKey: 'key', action: 'direct_booking' as const, language: 'en' };

test('a script another part of the page has fetched is used, not fetched again', async () => {
  const { createCheck } = await copy(1001);
  delete window.turnstile;
  const first = createCheck(wanted);
  expect(await first.token()).toBe('pass-1');
  const { createCheck: other } = await copy(1002);
  expect(await other(wanted).token()).toBe('pass-2');
  expect(robot.scripts).toBe(1);
});

test('the visitor has left before the script arrives: no check is drawn any more', async () => {
  const { createCheck } = await copy(1003);
  delete window.turnstile;
  const check = createCheck(wanted);
  check.remove();
  check.spent();
  await soon(() => !!window.turnstile).toBe(true);
  await new Promise((done) => { setTimeout(done, 20); });
  expect(robot.drawn).toHaveLength(0);
  expect(robot.removed).toBe(0);
});
