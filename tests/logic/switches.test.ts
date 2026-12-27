/* The control room's switches: what each control, link and sentence becomes when one of them, or two together, are turned.
   The pages themselves with a switch turned: tests/logic/pages/. */
import { beforeAll, describe, expect, test } from 'vitest';
import {
  actionBar, bookControl, channelsPhrase, checkUpsTitle, contactUsPhrase, deriveSwitches, directionsHref, doctorFeeLine, doctorName, evalCondition, feeLine, feeListVars, guardWarnings, homeKeys,
  mailHref, messageChannelsPhrase, reviewsMode, shareHref, shownRoles, telHref, videoTagShown, whatsappHref, whatsappWith,
} from '../../src/lib/switches.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { LANGS, off, read, siteWith } from './helpers.ts';

const kinds = (site: SiteState) => actionBar(site).map((c) => c.kind).join(' ');
const PHONE = 'tel:+915224701928';

describe('the Book button', () => {
  test('opens the booking, for the doctor it names, in the page’s language', async () => {
    for (const [lang, prefix, label] of [['en', '', 'Book with Dr. Arjun'], ['hinglish', '/hinglish', 'Dr. Arjun'], ['hi', '/hi', 'डॉ. अर्जुन']] as const) {
      const c = bookControl(await siteWith({}, lang), 'physician')!;
      expect(c).toMatchObject({ kind: 'book', href: `${prefix}/book?doctor=physician`, doctor: 'physician' });
      expect(read(c.label)).toContain(label);
    }
    expect(bookControl(await siteWith({}))).toMatchObject({ kind: 'book', label: 'Book a visit', href: '/book', doctor: undefined });
  });

  /* booking off for everybody × the two other ways: [switched off, "Book a visit" becomes, "Book with Dr. Meera" becomes] */
  test.each([
    [['booking'], 'Call to book', 'Call to book with Dr. Meera'],
    [['booking', 'whatsapp'], 'Call to book', 'Call to book with Dr. Meera'],
    [['booking', 'call'], 'WhatsApp to book', 'WhatsApp to book with Dr. Meera'],
    [['booking', 'call', 'whatsapp'], null, null],
    [['booking.gynaecologist'], 'Book a visit', 'Call to book with Dr. Meera'],
    [['booking.gynaecologist', 'call'], 'Book a visit', 'WhatsApp to book with Dr. Meera'],
    [['booking.gynaecologist', 'call', 'whatsapp'], 'Book a visit', null],
    [['call', 'whatsapp'], 'Book a visit', 'Book with Dr. Meera'],
    [['booking.physician'], 'Book a visit', 'Book with Dr. Meera'],
    [['show.gynaecologist'], 'Book a visit', null],
  ])('without %j', async (keys, any, hers) => {
    const site = await siteWith(off(...keys));
    const [a, h] = [bookControl(site), bookControl(site, 'gynaecologist')];
    expect(a && read(a.label)).toBe(any);
    expect(h && read(h.label)).toBe(hers);
    for (const c of [a, h]) {
      if (c?.kind === 'call') expect(c.href).toBe(PHONE);
      if (c?.kind === 'whatsapp') expect(c.href).toMatch(/^https:\/\/wa\.me\/919415041736\?text=/);
    }
  });
  test('a WhatsApp message to book names the doctor', async () =>
    expect(decodeURIComponent(bookControl(await siteWith(off('booking', 'call')), 'gynaecologist')!.href)).toContain('text=Hello, I would like to book a visit with Dr.\u00a0Meera.'));
});

describe('the phone’s bar', () => {
  test.each([
    [[], 'call whatsapp book'], [['whatsapp'], 'call book'], [['call'], 'whatsapp book'], [['call', 'whatsapp'], 'book'],
    [['booking'], 'call whatsapp directions'], [['booking', 'whatsapp'], 'call directions'], [['booking', 'call'], 'whatsapp directions'], [['booking', 'call', 'whatsapp'], 'directions'],
  ])('without %j: %s', async (keys, buttons) => expect(kinds(await siteWith(off(...keys)))).toBe(buttons));
});

describe('sentences that name the ways to reach the clinic', () => {
  test.each([
    [[], 'on WhatsApp or by phone', 'Call or WhatsApp us'], [['call'], 'on WhatsApp', 'WhatsApp us'], [['whatsapp'], 'by phone', 'Call us'], [['call', 'whatsapp'], 'at the clinic', 'Write to us'],
  ])('without %j', async (keys, channels, contact) => {
    const site = await siteWith(off(...keys));
    expect([channelsPhrase(site), contactUsPhrase(site)]).toEqual([channels, contact]);
    /* and every sentence of the word files says the same */
    expect([site.words.values.channels, site.words.values.contactUs]).toEqual([channels, contact]);
  });
  test.each([
    [{}, 'by email'], [{ 'msg.whatsapp': true }, 'on WhatsApp'], [{ 'msg.sms': true }, 'by SMS or by email'], [{ 'msg.sms': true, 'msg.email': false }, 'by SMS'], [{ 'msg.email': false }, ''], [{ 'reports.sent': false }, ''],
  ])('a report with %j: "%s"', async (turned, says) => expect(messageChannelsPhrase(await siteWith(turned as Record<string, boolean>))).toBe(says));
});

describe('fees', () => {
  const FEES = '₹700 with Dr. Arjun, ₹900 with Dr. Meera. No fee for a follow-up within 7 days.';
  test.each([
    [{}, `${FEES} Pay after you are seen: cash, UPI or card.`],
    [{ payment: true }, `${FEES} Pay by UPI, card or cash.`],
    [{ booking: false }, `${FEES} Pay by UPI, card or cash.`],
    [{ fees: false }, 'Your fee is shown when you book, and you can ask us on WhatsApp or by phone.'],
    [{ fees: false, call: false }, 'Your fee is shown when you book, and you can ask us on WhatsApp.'],
    [{ fees: false, booking: false }, 'Please ask us about fees on WhatsApp or by phone.'],
    [{ 'show.gynaecologist': false }, '₹700 with Dr. Arjun. No fee for a follow-up within 7 days. Pay after you are seen: cash, UPI or card.'],
  ])('%j', async (turned, line) => expect(read(feeLine(await siteWith(turned as Record<string, boolean>)))).toBe(line));
  test('in Hindi the list ends with a danda', async () => expect(read(feeLine(await siteWith({}, 'hi')))).toMatch(/^डॉ\. अर्जुन के यहाँ ₹700, डॉ\. मीरा के यहाँ ₹900। 7 दिन/));
  test('a doctor’s card', async () => {
    expect(read(doctorFeeLine(await siteWith({}), 'gynaecologist'))).toBe('₹900 a visit · no fee for a follow-up within 7 days');
    expect(doctorFeeLine(await siteWith(off('fees')), 'gynaecologist')).toBeNull();
  });
  test.each([
    [[], '₹700 with Dr. Arjun and ₹900 with Dr. Meera', '₹500 with Dr. Arjun and ₹600 with Dr. Meera'],
    [['video.physician'], '₹700 with Dr. Arjun and ₹900 with Dr. Meera', '₹600 with Dr. Meera'],
    [['video'], '₹700 with Dr. Arjun and ₹900 with Dr. Meera', ''],
    [['show.physician'], '₹900 with Dr. Meera', '₹600 with Dr. Meera'],
  ])('the two lists without %j', async (keys, fees, video) => {
    const { feeList, videoFeeList } = feeListVars(await siteWith(off(...keys)));
    expect([read(feeList), read(videoFeeList)]).toEqual([fees, video]);
  });
});

describe('one doctor, and what follows from it', () => {
  let site: SiteState;
  beforeAll(async () => { site = await siteWith({}); });
  test('a hidden doctor is on no list and has no video tag', async () => {
    const site = await siteWith(off('show.physician'));
    expect(shownRoles(site)).toEqual(['gynaecologist']);
    expect([videoTagShown(site, 'physician'), videoTagShown(site, 'gynaecologist')]).toEqual([false, true]);
    expect(site.clockPayload.input.doctors.map((d) => d.role)).toEqual(['gynaecologist']);
  });
  test('Home’s words', async () => {
    expect(homeKeys(await siteWith({}))).toEqual({ heroHeadline: 'home:hero.headline', doctorsTitle: 'home:doctors.title', showLibraryLine: true, reviews: 'full' });
    expect(homeKeys(await siteWith(off('show.physician', 'library')))).toMatchObject({ heroHeadline: 'home:hero.headlineGynaecologist', doctorsTitle: 'home:doctors.titleOne', showLibraryLine: false });
    expect(homeKeys(await siteWith(off('show.gynaecologist')))).toMatchObject({ heroHeadline: 'home:hero.headlinePhysician' });
    for (const lang of LANGS) for (const keys of [[], ['show.physician'], ['show.gynaecologist']]) {
      const site = await siteWith(off(...keys), lang), k = homeKeys(site);
      expect(site.t(k.heroHeadline) && site.t(k.doctorsTitle)).toBeTruthy();
    }
  });
  test('a doctor who does not exist is a fault of the build', () => expect(() => doctorName({ ...site, practice: { ...site.practice, doctors: [] } }, 'physician')).toThrow('No doctor'));
  test('the three forms of a name', () => expect((['short', 'full', 'first'] as const).map((f) => read(doctorName(site, 'gynaecologist', f)))).toEqual(['Dr. Meera', 'Dr. Meera Mehta', 'Meera']));
});

describe('sections', () => {
  test.each([
    [[], 'Check-ups, tests and vaccines'], [['packages'], 'Tests and vaccines'], [['vaccines'], 'Check-ups and tests'], [['packages', 'vaccines'], 'Tests'],
    [['packages', 'vaccines', 'homeCollection'], null], [['homeCollection'], 'Check-ups, tests and vaccines'],
  ])('the check-ups page without %j is called "%s"', async (keys, title) => {
    const got = checkUpsTitle(await siteWith(off(...keys)));
    expect(got && read(got)).toBe(title);
  });
  test.each([[[], 'full'], [['reviews.quotes'], 'rating'], [['reviews'], 'off'], [['reviews', 'reviews.quotes'], 'off']])('reviews without %j: %s', async (keys, mode) => expect(reviewsMode(await siteWith(off(...keys)))).toBe(mode));
});

describe('switches made from switches', () => {
  /* every state of the four that decide a video visit or a booking */
  test.each(['video', 'booking'])('%s with a doctor needs the switch, the doctor’s own and the doctor', (what) => {
    for (const a of [true, false]) for (const b of [true, false]) for (const c of [true, false]) {
      const s = deriveSwitches({ [what]: a, [`${what}.physician`]: b, 'show.physician': c });
      expect(s[`${what}For.physician`], `${a} ${b} ${c}`).toBe(a && b && c);
    }
  });
  test('video at all, and both doctors', () => {
    expect(deriveSwitches({ 'video.physician': false })).toMatchObject({ videoAny: true, bothDoctors: true });
    expect(deriveSwitches({ 'video.physician': false, 'show.gynaecologist': false })).toMatchObject({ videoAny: false, bothDoctors: false });
  });
  test('the switches as they were given are left alone', () => {
    const given = { booking: false };
    deriveSwitches(given);
    expect(given).toEqual({ booking: false });
  });
});

describe('conditions in the word files', () => {
  const s = { fees: true, booking: false };
  test.each([[undefined, true], ['', true], ['fees', true], ['!fees', false], ['fees & booking', false], ['fees & !booking', true], [' ! booking & fees ', true]])('"%s": %s', (cond, holds) => expect(evalCondition(cond, s)).toBe(holds));
  test('a misspelt switch stops the page instead of hiding a line', () => expect(() => evalCondition('fees & bookings', s)).toThrow('"bookings" is not a switch'));
});

describe('the control room’s warnings', () => {
  test.each([
    [{}, []],
    [off('call', 'whatsapp', 'email', 'booking'), ['No way to reach', 'Calls, WhatsApp and booking are all off']],
    [off('call', 'whatsapp', 'booking'), ['Calls, WhatsApp and booking are all off']],
    [off('payment.atClinic'), ['both ways to pay are off']],
    [{ payment: true, 'payment.atClinic': false }, []],
    [{ booking: false, 'payment.atClinic': false }, []],
  ])('%j', async (turned, says) => {
    const got = guardWarnings((await siteWith(turned as Record<string, boolean>)).switches);
    expect(got).toHaveLength(says.length);
    says.forEach((x, i) => expect(got[i]).toContain(x));
  });
});

describe('links', () => {
  let site: SiteState;
  beforeAll(async () => { site = await siteWith({}); });
  test('phone, WhatsApp, email and the way', () => {
    expect(telHref(site)).toBe(PHONE);
    expect(telHref(site, '112')).toBe('tel:112');
    expect(new URL(whatsappHref(site)).searchParams.get('text')).toBe('Hello, I have a question.');
    expect(new URL(whatsappHref(site, 'physician')).searchParams.get('text')).toContain('Dr.\u00a0Arjun');
    expect(directionsHref(site)).toBe('https://www.google.com/maps/dir/?api=1&destination=26.8549,81.0035');
  });
  test('a text with every awkward sign arrives as written', () => {
    const text = 'Sugar & BP: 50% + "फीस"?\n#2';
    expect(new URL(whatsappWith(site, text)).searchParams.get('text')).toBe(text);
    expect(new URL(shareHref(text)).searchParams.get('text')).toBe(text);
    const mail = mailHref(site, { subject: text, body: 'a=b&c' });
    expect(mail).toMatch(/^mailto:care@sukhadaclinic\.in\?subject=[^&?]+&body=[^&?]+$/);
    expect(decodeURIComponent(/subject=([^&]+)/.exec(mail)![1]!)).toBe(text);
    expect(mailHref(site)).toBe('mailto:care@sukhadaclinic.in');
    expect(mailHref(site, { body: 'x' })).toBe('mailto:care@sukhadaclinic.in?body=x');
  });
  test('a shared slip carries nobody’s number', () => expect(shareHref('x')).toBe('https://wa.me/?text=x'));
});
