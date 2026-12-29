/* Real bookings, from the panel and from /book, on a private copy of the booking system (booking-system/). */
import AxeBuilder from '@axe-core/playwright';
import { Booker, moment } from './booking-system/booker.ts';
import { expect, test } from './booking-system/index.ts';
import { at, practice, word } from './site.ts';
import { noSidewaysScroll, open } from './visitor.ts';

/* one booking system serves this whole file */
test.describe.configure({ mode: 'default' });

const doctor = (role: string) => practice.doctors.find((d) => d.role === role)!;
const phone = (role: string): string => `a[href="tel:${doctor(role).phone.tel}"]`;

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

  await test.step('the stamped slip goes to her own WhatsApp first; one tap keeps it as a picture', async () => {
    await expect(her.slip.locator('.sl-stamp')).toContainText(her.say('slip.booked'));
    await expect(page.locator('.bk-keep .va-btn').first()).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/);
    const kept = page.waitForEvent('download');
    await her.tap(page.locator('.bk-save'));
    expect((await kept).suggestedFilename()).toBe('clinic-visit.png');
  });
  await test.step('the page behind remembers it', async () => {
    await page.goBack();
    await expect(page.locator('.bk-dialog[open]')).toHaveCount(0);
    await her.tap(page.locator('main a.dh-book'));
    await her.tap(page.locator('.bk-have .bk-text'));
    expect(await her.booked()).toBe(number);
  });
});

test('a visit from a general Book button takes 3 taps and 3 fields: the next free time leads straight to the details', async ({ page, clinic }) => {
  await open(page, at('home'));
  const her = new Booker(page);
  await her.tap(page.locator(`a[data-book=""][href="${at('book')}"]`).locator('visible=true').first());
  await her.tap(her.first('gynaecologist'));
  await her.details('Nida Ansari', 33, '9839010091');
  await her.confirm();
  expect((await clinic.visit(await her.booked()))!).toMatchObject({ resource_id: 'gynaecologist', full_name: 'Nida Ansari' });
  expect({ taps: her.taps, fields: her.fields }).toEqual({ taps: 3, fields: 3 });
});

test('on the booking page it is 2 taps and 3 fields, and the time can still be changed', async ({ page, clinic }) => {
  await open(page, at('book'));
  const her = new Booker(page);
  await her.tap(her.first('physician'));
  await her.details('Farah Khan', 45, '9839010071');
  await her.confirm();
  await her.booked();
  expect({ taps: her.taps, fields: her.fields }).toEqual({ taps: 2, fields: 3 });

  await open(page, at('book'));
  await her.tap(her.first('gynaecologist'));
  await her.details('Nida Ansari', 33, '9839010091');
  await her.tap(page.locator('.sl .bk-text'));
  const time = await her.time(await her.day(1));
  await expect(page.locator('#bk-name')).toHaveValue('Nida Ansari');
  await her.confirm();
  const kept = (await clinic.visit(await her.booked()))!;
  expect(kept).toMatchObject({ resource_id: 'gynaecologist', full_name: 'Nida Ansari' });
  expect(moment(kept.starts_at)).toBe(moment(time));
});

/** The main button stands in view and nothing is typed under it: whichever field has the focus shows whole above it. */
test('in the panel "Confirm my visit" is always in view and never covers the field being typed in', async ({ page, clinic }) => {
  await clinic.begin();
  await page.setViewportSize({ width: 393, height: 660 });
  await open(page, at('doctor:physician'));
  const her = new Booker(page);
  await her.tap(page.locator('main a.dh-book'));
  await her.time();
  await her.tap(page.locator('.bk-who .va-seg-i').nth(1));
  const button = page.locator('.bk-dialog .bk-main');
  await expect(button).toBeInViewport({ ratio: 0.99 });
  for (const id of ['bk-name', 'bk-age', 'bk-you', 'bk-mobile']) {
    await page.locator(`#${id}`).focus();
    await expect(button).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => page.evaluate((x) => { const f = document.getElementById(x)!.getBoundingClientRect(), b = document.querySelector('.bk-dialog .bk-main')!.getBoundingClientRect(); return f.bottom <= b.top + 1 || f.top >= b.bottom; }, id), id).toBe(true);
  }
});

test('on the booking page the large slip comes in with the doctor, fills itself in, and the stamp lands on it', async ({ page, clinic }) => {
  await clinic.begin();
  await page.setViewportSize({ width: 1210, height: 880 });
  await open(page, at('book'));
  const her = new Booker(page);
  const slip = page.locator('[data-book-slip] .sl');
  /* nothing is chosen: both doctors over the whole width, and no blank form beside them */
  await expect(her.first('physician')).toBeInViewport({ ratio: 0.99 });
  await expect(her.first('gynaecologist')).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('.sl')).toHaveCount(0);
  await her.tap(her.others('physician'));
  await expect(slip).toBeInViewport({ ratio: 0.99 });
  await expect(slip.locator('.sl-name')).toHaveText(doctor('physician').name.full.en);
  await test.step('a whole day stands on one screen', async () => {
    await expect(her.times.first()).toBeVisible();
    await expect(her.times.last()).toBeInViewport({ ratio: 0.99 });
  });
  await her.time(await her.day(1));
  await expect(slip.locator('.sl-time')).toHaveText(/\d/);
  await her.details('Sunita Verma', 58, '9839010064');
  await expect(slip.locator('.sp-name')).toHaveText('Sunita Verma');
  await expect(slip.locator('.sl-stamp')).toHaveCount(0);
  await her.confirm();
  await her.booked();
  await expect(slip.locator('.sl-stamp')).toBeVisible();
  await test.step('the clinic\'s name goes all the way round its stamp', async () => {
    /* from the last letter back to the first, in the stamp's own 140 units: Firefox and Safari each read the ring's length elsewhere */
    const gap = await slip.locator('.sl-ringtext').evaluate((e) => {
      const ring = e as SVGTextElement, from = ring.getStartPositionOfChar(0), to = ring.getEndPositionOfChar(ring.getNumberOfChars() - 1);
      return Math.hypot(from.x - to.x, from.y - to.y);
    });
    expect(gap).toBeLessThan(12);
  });
  await expect(page.locator('h1')).toHaveText(her.say('booked.title'));
  await expect(page.locator('.sl')).toHaveCount(1);
  await expect(slip).toBeInViewport({ ratio: 0.99 });
});

test('a new step never starts behind the header', async ({ page, clinic }) => {
  await clinic.begin();
  await open(page, at('book'));
  const doctor = page.locator('.bk-doc .va-btn--quiet').first();
  await doctor.waitFor();
  /* scrolled just so far that the header stands over the card's first line */
  const y = await page.evaluate(() => {
    const top = document.querySelector('[data-book-steps]')!.getBoundingClientRect().top + scrollY;
    scrollTo({ top: Math.max(0, top - 30), behavior: 'instant' });
    return scrollY;
  });
  expect(y).toBeGreaterThan(0);
  await doctor.evaluate((b: HTMLElement) => b.click());
  await expect(page.locator('.bk-day').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const back = document.querySelector('.bp-card .bk-back')!.getBoundingClientRect();
    return document.elementFromPoint(back.left + back.width / 2, back.top + 4)?.closest('.bk-back') !== null;
  })).toBe(true);
});

for (const theme of ['day', 'night'] as const) {
  test(`by ${theme} every step can be used by everybody (WCAG 2.2, A and AA)`, async ({ page, clinic }) => {
    await clinic.begin({ email: true });
    await page.addInitScript((t) => localStorage.setItem('site.theme', t), theme);
    const her = new Booker(page);
    const clean = async (step: string): Promise<void> => {
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));   // what the header stands over is not covered: the page scrolls
      await page.waitForTimeout(700);   // what is still fading in has no colour of its own yet
      const { violations } = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${step} ${v.id}: ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? v.help})`).join(' | ')}`)).toEqual([]);
    };
    await open(page, at('book'));
    await her.tap(page.locator('.bk-help-b'));
    await clean('which doctor');
    await her.tap(her.others('physician'));
    const time = await her.day(1);
    await clean('the times');
    await her.time(time);
    await her.tap(page.locator('.bk-who .va-seg-i').nth(1));
    await her.confirm();
    await clean('the details, marked');
    await her.tap(page.locator('.bk-who .va-seg-i').first());
    await her.details('Leela Joshi', 52, '9839010085');
    await her.confirm();
    await her.booked();
    await clean('the slip');
  });
}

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
  await her.note('BP 150 ke aas paas rehta hai.');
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

test('a patient under 18 is booked by a parent, with the parent’s agreement', async ({ page, clinic }) => {
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await she.time(await she.day(1));
  await she.details('Imran Khan', 15, '9839010072');
  await she.tap(page.locator('.bk-ageline .va-btn'));
  await expect(page.locator('#bk-name')).toHaveValue('Imran Khan');
  await expect(page.locator('.va-check')).toContainText(she.say('details.guardian'));
  await she.type('you', 'Farah Khan');

  await test.step('not without it', async () => {
    await she.confirm();
    await expect(page.locator('.va-check input')).toBeFocused();
    await expect(page.locator('.bk-booked')).toHaveCount(0);
    expect(await clinic.visits()).toBe(0);
  });
  await page.locator('.va-check').click();
  await she.confirm();
  expect((await clinic.visit(await she.booked()))!).toMatchObject({ full_name: 'Imran Khan', booker_name: 'Farah Khan', age_years: 15 });
});

test('an email may be given: it is checked, and the slip says where the confirmation goes', async ({ page, clinic }) => {
  await clinic.begin({ email: true });
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await she.time(await she.day(3));
  await she.details('Zoya Ali', 28, '9839010033');
  await she.type('email', 'zoya@');
  await page.locator('#bk-email').blur();
  await expect(page.locator('#bk-email-msg')).toHaveText(she.say('errors.email'));
  await she.confirm();
  await expect(page.locator('.bk-booked')).toHaveCount(0);
  expect(await clinic.visits()).toBe(0);
  await she.type('email', 'zoya.ali@example.com');
  await she.confirm();
  const kept = (await clinic.visit(await she.booked()))!;
  expect(kept).toMatchObject({ resource_id: 'physician', full_name: 'Zoya Ali', email: 'zoya.ali@example.com', service_id: 'physician-clinic' });
  await expect(she.slip).toContainText(she.say('slip.pay'));
  await expect(page.locator('.bk-after')).toContainText('zoya.ali@example.com');
});

test('every visit is one at the clinic: no step asks which kind, not even from an address that names another', async ({ page, clinic }) => {
  await clinic.begin({ email: true });
  await open(page, `${at('book')}?doctor=gynaecologist&visit=video`);
  const she = new Booker(page);
  await expect(she.times.first()).toBeVisible();
  await expect(page.locator('.bk-kind')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/video/i);
  await she.time();
  await expect(page.locator('main')).not.toContainText(/video/i);
  await she.details('Rukhsar Ali', 31, '9839010035');
  await she.confirm();
  expect((await clinic.visit(await she.booked()))!).toMatchObject({ service_id: 'gynaecologist-clinic' });
  await expect(page.locator('main')).not.toContainText(/video/i);
});

test('the last visit of a morning starts at 1:30 pm and can be booked; on a Sunday the evening is closed', async ({ page, clinic }) => {
  await clinic.begin();
  await open(page, `${at('book')}?doctor=physician`);
  const she = new Booker(page);
  await expect(she.times.first()).toBeVisible();
  /* the first Sunday after today: that whole day is still free */
  const today = new Date(Date.now() + 330 * 60_000), sunday = new Date(today.getTime() + (7 - today.getUTCDay()) * 86_400_000).toISOString().slice(0, 10);
  const day = page.locator('.bk-day', { has: page.locator('.t-num', { hasText: new RegExp(`^${Number(sunday.slice(8))}$`) }) }).first();
  await she.tap(day);
  await expect(day).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => moment((await she.times.last().getAttribute('data-at'))!)).toBe(Date.parse(`${sunday}T13:30:00+05:30`));
  await expect(page.locator('.bk-session').last()).toContainText(word('status.dayClosed'));
  const time = await she.time((await she.times.last().getAttribute('data-at'))!);
  await she.details('Farah Khan', 45, '9839010071');
  await she.confirm();
  const kept = (await clinic.visit(await she.booked()))!;
  expect(moment(kept.starts_at)).toBe(moment(time));
});

test('each doctor can be booked at that doctor’s own hours, from the first start to the last', async ({ page, clinic }) => {
  await clinic.begin();
  /* the first Monday after today: that whole day is still free */
  const today = new Date(Date.now() + 330 * 60_000), monday = new Date(today.getTime() + ((8 - today.getUTCDay()) % 7 || 7) * 86_400_000).toISOString().slice(0, 10);
  for (const [role, morning, evening] of [['physician', ['10:00', '13:30'], ['18:30', '21:00']], ['gynaecologist', ['10:30', '13:00'], ['18:30', '20:30']]] as const) {
    await open(page, `${at('book')}?doctor=${role}`);
    const she = new Booker(page);
    await expect(she.times.first()).toBeVisible();
    await she.tap(page.locator('.bk-day', { has: page.locator('.t-num', { hasText: new RegExp(`^${Number(monday.slice(8))}$`) }) }).first());
    const starts = async (): Promise<string[]> => (await she.times.evaluateAll((all) => all.map((x) => x.getAttribute('data-at')!))).map((x) => new Date(moment(x) + 330 * 60_000).toISOString());
    await expect.poll(async () => (await starts())[0]?.slice(0, 16), { message: role }).toBe(`${monday}T${morning[0]}`);
    const times = (await starts()).map((x) => x.slice(11, 16)), before = times.filter((t) => t < '15:00'), after = times.filter((t) => t >= '15:00');
    expect([before[0], before.at(-1), after[0], after.at(-1)], role).toEqual([...morning, ...evening]);
  }
});

test('a day of the week’s calendar opens the booking on that very day', async ({ page, clinic }, { project }) => {
  await clinic.begin();
  await open(page, at('doctor:physician'));
  const she = new Booker(page);
  /* the third day from now with a sitting: the first free days come before it. On a phone the days with the same hours stand together,
     and the last row opens the booking on its own first day */
  const row = project.name.endsWith('phone') ? page.locator('.wk-group:not(.is-closed)').last() : page.locator('.wk-day:not(.is-today):not(.is-closed)').nth(2);
  const bar = row.locator('.wk-sit--physician.is-link').first();
  const wanted = (await bar.getAttribute('data-book-day'))!;
  await she.tap(bar);
  await expect(page.locator('.bk-day[aria-pressed="true"] .t-num')).toHaveText(String(Number(wanted.slice(8))));
  const time = await she.time();
  expect(new Date(moment(time) + 330 * 60_000).toISOString().slice(0, 10)).toBe(wanted);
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
  await expect(page.locator('.bk-dialog .bk-state-t')).toHaveText(she.say('state.findTime', { contactUs: word('contactUs.both') }));
  await test.step('no doctor is chosen: the number of each', async () => {
    for (const role of ['physician', 'gynaecologist']) await expect(page.locator(`.bk-dialog ${phone(role)}`)).toBeVisible();
  });
  await open(page, `${at('book')}?doctor=physician`);
  await expect(page.locator('main .bk-title')).toHaveText(she.say('state.findTime', { contactUs: word('contactUs.both') }));
  await test.step('both doctors stand there with the hours of their week', async () => {
    await expect(page.locator('main .bk-doc .bk-week')).toHaveCount(2);
    await expect(page.locator('.sl')).toHaveCount(0);
  });
  await expect(page.locator(`main .bk-doc ${phone('physician')}`)).toBeVisible();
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
