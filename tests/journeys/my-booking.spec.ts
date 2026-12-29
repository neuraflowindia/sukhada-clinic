/* My booking: a visit is found again, also after the clinic has moved or cancelled it, and by its private link. */
import { Booker } from './booking-system/booker.ts';
import { expect, test, type Clinic } from './booking-system/index.ts';
import type { Page } from '@playwright/test';
import { at, practice, word } from './site.ts';
import { open, press } from './visitor.ts';

test.describe.configure({ mode: 'default' });

const MOBILE = '9839010091';
const said = (key: string, values: Record<string, string | number> = {}): string => word(`booking:${key}`, 'en', values);

async function book(page: Page, name = 'Nida Ansari', day = 2): Promise<{ number: string; time: string }> {
  await open(page, `${at('book')}?doctor=gynaecologist`);
  const she = new Booker(page);
  const time = await she.time(await she.day(day));
  await she.details(name, 33, MOBILE);
  if (await page.locator('#bk-email').count()) await she.type('email', 'nida@example.com');
  await she.confirm();
  return { number: await she.booked(), time };
}
async function ask(page: Page, mobile = MOBILE): Promise<void> {
  await open(page, at('myBooking'));
  await page.locator('#my-mobile').fill(mobile);
  await press(page.locator('[data-my-booking] .bk-main'));
}
async function find(page: Page, clinic: Clinic): Promise<void> {
  await ask(page);
  await expect(page.locator('#bk-code')).toBeVisible();
  await page.locator('#bk-code').fill(await clinic.code());
  await expect(page.locator('[data-my-booking] .my-another')).toBeVisible();
}
/** the found visit's slip: large at the left on a laptop, on the card on a phone */
const slip = (page: Page) => page.locator('main .sl').first();
const number = (page: Page): Promise<string> => slip(page).locator('.sl-stub-n').innerText().then((t) => t.replace(/\D/g, ''));

test('a visit is found with the mobile number and the code', async ({ page, clinic, watched }) => {
  watched.expect(/\/api\/booking\/lookup\/check/);
  await clinic.begin({ email: true });
  const visit = await book(page);

  await ask(page, '98390');
  await expect(page.locator('#my-mobile-msg')).toHaveText(said('errors.mobile'));
  await page.locator('#my-mobile').fill(MOBILE);
  await press(page.locator('[data-my-booking] .bk-main'));
  await expect(page.locator('.bk-code')).toContainText(said('my.emailed', { toPhone: '+91 98390 10091' }));
  const code = await clinic.code();
  await page.locator('#bk-code').fill(code === '111111' ? '222222' : '111111');
  await expect(page.locator('#bk-code-msg')).toHaveText(/\d/);
  await page.locator('#bk-code').fill(code);
  await expect(page.locator('h1')).toHaveText(said('my.next'));
  expect(await number(page)).toBe(visit.number);
  const her = practice.doctors.find((d) => d.role === 'gynaecologist')!.name.full.en;
  await expect(slip(page)).toContainText(her);
  await test.step('stamped, once on the page; changed or cancelled with the number written out', async () => {
    await expect(slip(page).locator('.sl-stamp')).toContainText(said('slip.booked'));
    await expect(page.locator('main .sl')).toHaveCount(1);
    for (const key of ['time.changeTime', 'my.cancel']) {
      const href = await page.locator('.my-do .va-btn', { hasText: said(key) }).getAttribute('href');
      expect(new URL(href!).pathname, 'the visit’s own doctor').toBe(`/${practice.doctors.find((d) => d.role === 'gynaecologist')!.whatsapp.number}`);
      expect(new URL(href!).searchParams.get('text')!.replace(/\D/g, ''), key).toBe(visit.number);
    }
  });
});

test('an old code is refused', async ({ page, clinic, watched }) => {
  watched.expect(/\/api\/booking\/lookup\/check/);
  await clinic.begin({ email: true });
  await book(page);
  await ask(page);
  await expect(page.locator('#bk-code')).toBeVisible();
  const code = await clinic.code();
  await clinic.later(3600);
  await page.locator('#bk-code').fill(code);
  await expect(page.locator('#bk-code-msg')).toHaveText(said('code.expired'));
  await expect(page.locator('.my-visit')).toHaveCount(0);
});

test('a number without a visit gets the same answer, so nobody learns who is a patient', async ({ page, clinic }) => {
  await clinic.begin({ email: true });
  await ask(page, '9839010099');
  await expect(page.locator('.bk-code')).toContainText(said('my.emailed', { toPhone: '+91 98390 10099' }));
  await expect(page.locator('[data-my-booking]')).toContainText(said('my.noCode'));
});

test('a visit the clinic moved shows its new time, and a cancelled one says so', async ({ page, clinic }) => {
  await clinic.begin({ email: true });
  const visit = await book(page);
  await expect(page.locator('.bk-after .bk-link')).toHaveText(said('booked.mine'));
  await expect(page.locator('.bk-after .bk-link')).toHaveAttribute('href', at('myBooking'));
  await open(page, `${at('book')}?doctor=gynaecologist`);
  const other = await new Booker(page).day(4);
  await clinic.move(visit.number, other);
  await find(page, clinic);
  expect(await number(page)).toBe(visit.number);
  const shown = slip(page).locator('.sl-when');
  const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(other));
  await expect(shown).toContainText(day);

  await clinic.cancel(visit.number);
  await find(page, clinic);
  await expect(page.locator('.my-visit')).toHaveCount(0);
  await expect(page.locator('.my-row')).toContainText(said('slip.cancelled'));
  await expect(page.locator('h1')).toHaveText(said('my.none'));
  await expect(page.locator('[data-my-booking] .bk-main')).toHaveAttribute('href', at('book'));
});

test('the private link opens the visit without a code', async ({ page, clinic, watched }) => {
  watched.expect(/\/api\/booking\/link/);
  await clinic.begin({ email: true });
  const visit = await book(page);
  const key = await clinic.linkKey(visit.number);
  await page.goto('about:blank');
  await open(page, `${at('myBooking')}#k=${key}`);
  await expect(page.locator('.my-visit')).toBeVisible();
  expect(await number(page)).toBe(visit.number);
  expect(page.url(), 'the key has left the address').not.toContain(key);

  await test.step('it shows a cancelled visit as cancelled', async () => {
    await clinic.cancel(visit.number);
    await page.goto('about:blank');
    await open(page, `${at('myBooking')}#k=${key}`);
    await expect(slip(page)).toHaveClass(/is-cancelled/);
  });
  await test.step('a link that is not one of ours any more says so and offers the number', async () => {
    const letters = key.split('');
    letters[letters.length - 2] = letters.at(-2) === '0' ? '1' : '0';
    await page.goto('about:blank');
    await open(page, `${at('myBooking')}#k=${letters.join('')}`);
    await expect(page.locator('[data-my-booking]')).toContainText(said('my.linkGone'));
    await expect(page.locator('#my-mobile')).toBeVisible();
    await expect(page.locator('.my-visit')).toHaveCount(0);
  });
});

test('while the clinic sends no messages, My booking says to call or WhatsApp', async ({ page, clinic }) => {
  await clinic.begin();
  await open(page, at('myBooking'));
  await expect(page.locator('[data-my-booking] .bk-state-t')).toHaveText(said('my.cannot', { contactUs: word('contactUs.both') }));
  for (const { phone } of practice.doctors) await expect(page.locator(`[data-my-booking] a[href="tel:${phone.tel}"]`)).toBeVisible();
});
