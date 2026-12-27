/* Real bookings, from the panel and from /book, on a private copy of the booking system (booking-system/). */
import { Booker, moment } from './booking-system/booker.ts';
import { expect, test } from './booking-system/index.ts';
import { at, practice } from './site.ts';
import { noSidewaysScroll, open } from './visitor.ts';

/* one booking system serves this whole file */
test.describe.configure({ mode: 'default' });

const doctor = (role: string) => practice.doctors.find((d) => d.role === role)!;
const PHONE = `a[href="tel:${practice.clinic.phone.tel}"]`;

test('a clinic visit from a doctor’s own Book button takes 3 taps and 3 fields', async ({ page, clinic }) => {
  await open(page, at('doctor:physician'));
  const her = new Booker(page);
  await her.tap(page.locator('main a.dh-book'));
  await expect(page.locator('.bk-dialog[open]')).toBeVisible();
  const time = await her.time();
  await her.details('Farah Khan', 45, '98390 10071');
  await her.confirm();
  const number = await her.booked();
  expect({ taps: her.taps, fields: her.fields }).toEqual({ taps: 3, fields: 3 });

  await expect(her.slip.locator('.sl-name')).toHaveText(doctor('physician').name.full.en);
  await expect(her.slip).toContainText('Farah Khan');
  const kept = (await clinic.visit(number))!;
  expect(kept).toMatchObject({ full_name: 'Farah Khan', booker_name: null, age_years: 45, phone: '+919839010071', language: 'en', state: 'confirmed', resource_id: 'physician' });
  expect(moment(kept.starts_at)).toBe(moment(time));

  await test.step('the page behind remembers it', async () => {
    await page.goBack();
    await expect(page.locator('.bk-dialog[open]')).toHaveCount(0);
    await her.tap(page.locator('main a.dh-book'));
    await her.tap(page.locator('.bk-have .bk-text'));
    expect(await her.booked()).toBe(number);
  });
});

test('a visit from a general Book button takes 4 taps and 3 fields', async ({ page, clinic }) => {
  await open(page, at('home'));
  const her = new Booker(page);
  await her.tap(page.locator(`a[data-book=""][href="${at('book')}"]`).locator('visible=true').first());
  await her.tap(page.locator('button.bk-doc', { hasText: doctor('gynaecologist').name.full.en }));
  await her.time();
  await her.details('Nida Ansari', 33, '9839010091');
  await her.confirm();
  expect((await clinic.visit(await her.booked()))!).toMatchObject({ resource_id: 'gynaecologist', full_name: 'Nida Ansari' });
  expect({ taps: her.taps, fields: her.fields }).toEqual({ taps: 4, fields: 3 });
});

test('a visit for someone else, from the booking page', async ({ page, clinic }) => {
  await open(page, `${at('book', 'hinglish')}?doctor=physician`);
  const her = new Booker(page, 'hinglish');
  const time = await her.time(await her.day(2));
  await her.type('name', 'Aarti Kumar');
  await her.tap(page.locator('.bk-who .va-seg-i').nth(1));
  await test.step('the name she had typed becomes her own', async () => {
    await expect(page.locator('#bk-you')).toHaveValue('Aarti Kumar');
    await expect(page.locator('#bk-name')).toHaveValue('');
  });
  await test.step('what is missing is marked, and the first of it is ready to type in', async () => {
    await her.confirm();
    await expect(page.locator('.bk-msg.is-on')).toHaveCount(4);
    await expect(page.locator('#bk-name')).toBeFocused();
    expect(await clinic.visits()).toBe(0);
  });
  await her.details('Ramesh Kumar', 64, '098390 10048');
  await her.type('note', 'BP 150 ke aas paas rehta hai.');
  await page.locator('.va-check').click();
  await her.confirm();
  const number = await her.booked();
  await expect(page).toHaveURL(at('bookConfirmed', 'hinglish'));
  const kept = (await clinic.visit(number))!;
  expect(kept).toMatchObject({ full_name: 'Ramesh Kumar', booker_name: 'Aarti Kumar', age_years: 64, phone: '+919839010048' });
  expect(moment(kept.starts_at)).toBe(moment(time));
  expect(JSON.stringify(kept)).toContain('BP 150 ke aas paas');

  await page.reload();
  expect(await her.booked(), 'the slip is there after a reload').toBe(number);
});

test('a child is booked by a parent, and only from the age the doctor sees', async ({ page, clinic }) => {
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await she.time(await she.day(1));
  await she.details('Imran Khan', 15, '9839010072');
  await she.tap(page.locator('.bk-ageline .va-btn'));
  await expect(page.locator('#bk-name')).toHaveValue('Imran Khan');
  await expect(page.locator('.va-check')).toContainText(she.say('details.guardian'));
  await she.type('you', 'Farah Khan');
  await page.locator('.va-check').click();

  await test.step('too young for this doctor', async () => {
    await she.type('age', '0');
    await expect(page.locator('.bk-ageline')).toContainText('paediatrician');
    await she.confirm();
    await expect(page.locator('.bk-booked')).toHaveCount(0);
    expect(await clinic.visits()).toBe(0);
  });
  await she.type('age', '15');
  await she.confirm();
  expect((await clinic.visit(await she.booked()))!).toMatchObject({ full_name: 'Imran Khan', booker_name: 'Farah Khan', age_years: 15 });
});

test('a video visit, with the email it needs', async ({ page, clinic }) => {
  await clinic.begin({ email: true, video: true });
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await expect(she.times.first()).toBeVisible();
  await she.tap(page.locator('.bk-kind .va-seg-i').nth(1));
  await expect(page.locator('.sl-place')).toContainText(she.say('time.video'));
  await she.time(await she.day(3));
  await she.details('Zoya Ali', 28, '9839010033');
  await she.confirm();
  await expect(page.locator('#bk-email-msg')).toHaveText(she.say('errors.emailVideo'));
  await she.type('email', 'zoya@');
  await page.locator('#bk-email').blur();
  await expect(page.locator('#bk-email-msg')).toHaveText(she.say('errors.email'));
  expect(await clinic.visits()).toBe(0);
  await she.type('email', 'zoya.ali@example.com');
  await she.confirm();
  const kept = (await clinic.visit(await she.booked()))!;
  expect(kept).toMatchObject({ resource_id: 'physician', full_name: 'Zoya Ali', email: 'zoya.ali@example.com', service_id: 'physician-video' });
  await expect(she.slip).toContainText(she.say('slip.payVideo'));
  await expect(page.locator('.bk-after')).toContainText('zoya.ali@example.com');
});

test('a time that somebody else took meanwhile', async ({ page, context, clinic, watched }) => {
  watched.expect(/\/api\/checkout$/);
  const first = new Booker(page), second = new Booker(await context.newPage());
  let time = '';
  for (const b of [first, second]) {
    await open(b.page, `${at('book')}?doctor=physician`);
    time = await b.time(await b.day(3));
    await b.details(b === first ? 'Sunita Verma' : 'Kavita Rao', 41, '9839010050');
  }
  await second.confirm();
  await second.booked();
  await page.bringToFront();
  await first.confirm();
  await expect(first.notice).toHaveText(first.say('time.taken'));
  await expect(first.at(time)).toHaveCount(0);
  const near = page.locator('.bk-time.is-near');
  await expect(near.first()).toBeVisible();
  const next = await first.time((await near.first().getAttribute('data-at'))!);
  await expect(page.locator('#bk-name')).toHaveValue('Sunita Verma');
  await expect(page.locator('#bk-age')).toHaveValue('41');
  await first.confirm();
  expect(moment((await clinic.visit(await first.booked()))!.starts_at)).toBe(moment(next));
  expect(await clinic.visits()).toBe(2);
});

for (const later of ['answers', 'does not answer'] as const) {
  test(`the answer is lost while sending, and the clinic ${later} afterwards`, async ({ page, context, clinic, watched }) => {
    watched.expect(/\/api\/(checkout|booking)/);
    await open(page, `${at('book')}?doctor=gynaecologist`);
    const she = new Booker(page);
    await she.time(await she.day(4));
    await she.details('Kavita Rao', 30, '9839010061');
    /* the booking arrives, its answer does not */
    let sent = false;
    await context.route(/\/api\/(checkout|booking)/, async (r) => {
      if (!sent && r.request().method() === 'POST' && r.request().url().endsWith('/api/checkout')) { await r.fetch(); sent = true; await r.abort(); return; }
      if (sent && later === 'does not answer') { await r.abort(); return; }
      await r.continue();
    });
    await she.confirm();
    if (later === 'does not answer') {
      await expect(page.locator('.bk-state[role="alert"]')).toContainText(she.say('state.unknown'), { timeout: 30_000 });
      await expect(page.locator('.bk-state[role="alert"]')).toContainText(she.say('state.unknownText'));
      await context.unroute(/\/api\/(checkout|booking)/);
      await she.tap(page.locator('.bk-state .va-btn').first());
    }
    expect((await clinic.visit(await she.booked()))!).toMatchObject({ full_name: 'Kavita Rao' });
    expect(await clinic.visits(), 'booked once').toBe(1);
  });
}

test('no network at all: the details are kept and it books once it is back', async ({ page, context, clinic, watched }) => {
  watched.expect(/\/api\//, /\/sprite\.[\w-]+\.svg$/);   // Safari's engine asks for the icons again, and there is no network
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await she.time(await she.day(1));
  await she.details('Meher Bano', 52, '9839010022');
  await context.setOffline(true);
  await she.confirm();
  await expect(she.notice).toHaveText(she.say('errors.offline'));
  await context.setOffline(false);
  await expect(page.locator('#bk-name')).toHaveValue('Meher Bano');
  await she.confirm();
  await she.booked();
  expect(await clinic.visits()).toBe(1);
});

test('a code to the phone: a wrong one and an old one are refused', async ({ page, clinic, watched }) => {
  watched.expect(/\/api\/phone-code\/check$/);
  await clinic.begin({ phoneCode: true });
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await she.time(await she.day(1));
  await she.details('Asha Devi', 60, '9839010081');
  await she.confirm();
  const box = page.locator('#bk-code'), said = page.locator('#bk-code-msg');
  await expect(box).toBeVisible();
  const code = await clinic.code();
  await box.fill(code === '111111' ? '222222' : '111111');
  await expect(said).toHaveText(/\d/);
  await expect(box).toHaveValue('');
  await clinic.later(3600);
  await box.fill(code);
  await expect(said).toHaveText(she.say('code.expired'));
  expect(await clinic.visits()).toBe(0);

  await expect(page.locator('.bk-code-more .bk-text')).toHaveCount(2, { timeout: 45_000 });
  await she.tap(page.locator('.bk-code-more .bk-text').first());
  await expect.poll(() => clinic.code()).not.toBe(code);
  await box.fill(await clinic.code());
  expect((await clinic.visit(await she.booked()))!).toMatchObject({ full_name: 'Asha Devi', phone: '+919839010081' });
});

test('booking is closed: the panel and the page say so and how to reach us', async ({ page, clinic, watched }) => {
  watched.expect(/\/api\/(booking-policy$|availability\?)/);
  await clinic.open(false);
  await open(page, at('home'));
  const she = new Booker(page);
  await she.tap(page.locator(`a[data-book=""][href="${at('book')}"]`).locator('visible=true').first());
  await expect(page.locator('.bk-dialog .bk-state-t')).toHaveText(she.say('state.closed'));
  await expect(page.locator(`.bk-dialog ${PHONE}`)).toBeVisible();
  await open(page, `${at('book')}?doctor=physician`);
  await expect(page.locator('main .bk-state-t')).toHaveText(she.say('state.closed'));
  await expect(page.locator(`main .bk-state ${PHONE}`)).toBeVisible();
  await expect(she.times).toHaveCount(0);
});

test('a doctor on leave: those days hold no times and the reason is said', async ({ page, clinic }) => {
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await expect(she.times.first()).toBeVisible();
  const before = await page.locator('.bk-day.is-free').count();
  await clinic.leave('physician', 1, 4);
  await page.reload();
  await expect(page.locator('.bk-away')).toContainText(doctor('physician').name.short.en);
  const days = page.locator('.bk-day');
  for (let i = 1; i <= 4; i += 1) await expect(days.nth(i)).toHaveClass(/is-none/);
  expect(await page.locator('.bk-day.is-free').count()).toBeLessThan(before);
  await she.tap(days.nth(2));
  await expect(page.locator('.bk-dayline')).toContainText(doctor('physician').name.short.en);
  await expect(days.nth(2)).toHaveAttribute('aria-pressed', 'false');

  await open(page, `${at('book')}?doctor=gynaecologist`);
  await expect(she.times.first()).toBeVisible();
  await expect(page.locator('.bk-away')).toHaveCount(0);
});

test('leaving half-way asks once, and Back goes one step', async ({ page, clinic }) => {
  await open(page, at('doctor:physician'));
  const she = new Booker(page);
  await she.tap(page.locator('main a.dh-book'));
  await she.time();
  await she.type('name', 'Asha');
  await page.goBack();
  await expect(she.times.first()).toBeVisible();
  await she.time();
  await expect(page.locator('#bk-name')).toHaveValue('Asha');
  await page.keyboard.press('Escape');
  await she.tap(page.locator('.bk-ask .va-btn').first());
  await expect(page.locator('.bk-ask')).toHaveCount(0);
  await expect(page.locator('#bk-name')).toHaveValue('Asha');
  await page.keyboard.press('Escape');
  await she.tap(page.locator('.bk-ask .va-btn').last());
  await expect(page.locator('.bk-dialog[open]')).toHaveCount(0);
  await expect(page).toHaveURL(at('doctor:physician'));
  expect(await clinic.visits()).toBe(0);
});

test.describe('on a small phone in Hindi', () => {
  // (Playwright's Firefox can't imitate a phone's page scaling)
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: async ({ browserName }, use) => use(browserName !== 'firefox') });
  test('a whole booking for a mother', async ({ page, clinic }) => {
    await open(page, at('doctor:gynaecologist', 'hi'));
    const she = new Booker(page, 'hi');
    await she.tap(page.locator('main a.dh-book'));
    await expect(page.locator('.bk-title')).toHaveText(she.say('time.title'));
    await she.time(await she.day(2));
    await expect(page.locator('.bk-title')).toHaveText(she.say('details.title'));
    await she.tap(page.locator('.bk-who .va-seg-i').nth(1));
    await she.details('श्रीमती शकुंतला देवी', 71, '98390 10077');
    await she.type('you', 'अनन्या मिश्रा');
    await page.locator('.va-check').click();
    await noSidewaysScroll(page, 'the details');
    await she.confirm();
    const number = await she.booked();
    await expect(page.locator('.bk-title')).toHaveText(she.say('booked.title'));
    await noSidewaysScroll(page, 'the slip');
    await expect(she.slip).toContainText('श्रीमती शकुंतला देवी');
    expect((await clinic.visit(number))!).toMatchObject({ full_name: 'श्रीमती शकुंतला देवी', booker_name: 'अनन्या मिश्रा', age_years: 71, language: 'hi', resource_id: 'gynaecologist' });
  });
});
