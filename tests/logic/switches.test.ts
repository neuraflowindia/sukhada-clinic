/* The control room's switches: what each control, link and sentence becomes when one of them, or two together, are turned.
   The pages themselves with a switch turned: tests/logic/pages/. */
import { beforeAll, describe, expect, test } from 'vitest';
import {
  actionBar, bookControl, callHref, channelsPhrase, checkUpsTitle, contactUsPhrase, deriveSwitches, directionsHref, doctorFeeLine, doctorName, evalCondition, feeLine, feeListVars, googleRating, guardWarnings, homeKeys,
  mailHref, messageChannelsPhrase, reaches, reviewsMode, sharedFee, shareHref, shownRoles, telHref, videoTagShown, whatsappHref, whatsappLink, whatsappWith, withFacts
} from '../../src/lib/switches.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { LANGS, off, read, siteWith } from './helpers.ts';

const kinds = (site: SiteState) => actionBar(site).map((c) => c.kind).join(' ');
const HIS_PHONE = 'tel:+919415049410', HER_PHONE = 'tel:+919838655095', HIS_WHATSAPP = 'https://wa.me/919415049410', HER_WHATSAPP = 'https://wa.me/919838655095';
/** The clinic with two different fees, and a price for video visits: the real one asks ₹1,000 with either doctor and offers none. */
const apart = (site: SiteState): SiteState => ({ ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d) => ({ ...d, ...(d.role === 'physician' ? { fee: 800, videoFee: 500 } : { fee: 1200, videoFee: 600 }) })) } });
const VIDEO = { video: true, 'video.physician': true, 'video.gynaecologist': true };

describe('the Book button', () => {
  test('opens the booking, for the doctor it names, in the page’s language', async () => {
    for (const [lang, prefix, label] of [['en', '', 'Book with Dr. Sanjay'], ['hinglish', '/hinglish', 'Dr. Sanjay'], ['hi', '/hi', 'डॉ. संजय']] as const) {
      const c = bookControl(await siteWith({}, lang), 'physician')!;
      expect(c).toMatchObject({ kind: 'book', href: `${prefix}/book?doctor=physician`, doctor: 'physician' });
      expect(read(c.label)).toContain(label);
    }
    expect(bookControl(await siteWith({}))).toMatchObject({ kind: 'book', label: 'Book a visit', href: '/book', doctor: undefined });
  });

  /* booking off for everybody × the two other ways: [switched off, "Book a visit" becomes, "Book with Dr. Parul" becomes] */
  test.each([
    [['booking'], 'Call to book', 'Call to book with Dr. Parul'],
    [['booking', 'whatsapp'], 'Call to book', 'Call to book with Dr. Parul'],
    [['booking', 'call'], 'WhatsApp to book', 'WhatsApp to book with Dr. Parul'],
    [['booking', 'call', 'whatsapp'], null, null],
    [['booking.gynaecologist'], 'Book a visit', 'Call to book with Dr. Parul'],
    [['booking.gynaecologist', 'call'], 'Book a visit', 'WhatsApp to book with Dr. Parul'],
    [['booking.gynaecologist', 'call', 'whatsapp'], 'Book a visit', null],
    [['call', 'whatsapp'], 'Book a visit', 'Book with Dr. Parul'],
    [['booking.physician'], 'Book a visit', 'Book with Dr. Parul'],
    [['show.gynaecologist'], 'Book a visit', null],
  ])('without %j', async (keys, any, hers) => {
    const site = await siteWith(off(...keys));
    const [a, h] = [bookControl(site), bookControl(site, 'gynaecologist')];
    expect(a && read(a.label)).toBe(any);
    expect(h && read(h.label)).toBe(hers);
    for (const c of [a, h]) {
      /* the doctor's own number; where no doctor is named, the place where the visitor picks one */
      if (c?.kind === 'call') expect(c.href).toBe(c === h ? HER_PHONE : '/visit#call');
      if (c?.kind === 'whatsapp') expect(c.href).toMatch(c === h ? /^https:\/\/wa\.me\/919838655095\?text=/ : /^\/visit#whatsapp$/);
    }
  });
  test('a WhatsApp message to book names the doctor', async () =>
    expect(decodeURIComponent(bookControl(await siteWith(off('booking', 'call')), 'gynaecologist')!.href)).toContain('text=Hello, I would like to book a visit with Dr.\u00a0Parul.'));
});

describe('the phone’s bar', () => {
  test.each([
    [[], 'call whatsapp book'], [['whatsapp'], 'call book'], [['call'], 'whatsapp book'], [['call', 'whatsapp'], 'book'],
    [['booking'], 'call whatsapp directions'], [['booking', 'whatsapp'], 'call directions'], [['booking', 'call'], 'whatsapp directions'], [['booking', 'call', 'whatsapp'], 'directions'],
  ])('without %j: %s', async (keys, buttons) => expect(kinds(await siteWith(off(...keys)))).toBe(buttons));
  test('on a page of one doctor every part of it is that doctor’s', async () => {
    const [call, whatsapp] = actionBar(await siteWith({}), 'gynaecologist');
    expect([call!.href, whatsapp!.href.split('?')[0]]).toEqual([HER_PHONE, HER_WHATSAPP]);
    expect(actionBar(await siteWith({})).slice(0, 2).map((c) => c.href)).toEqual(['/visit#call', '/visit#whatsapp']);
  });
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
  const FEES = '₹1,000 with either doctor.';
  test.each([
    [{}, `${FEES} Pay at the clinic, by UPI or in cash.`],
    [{ payment: true }, `${FEES} Pay by UPI or in cash.`],
    [{ booking: false }, `${FEES} Pay by UPI or in cash.`],
    [{ fees: false }, 'Your fee is shown when you book, and you can ask us on WhatsApp or by phone.'],
    [{ fees: false, call: false }, 'Your fee is shown when you book, and you can ask us on WhatsApp.'],
    [{ fees: false, booking: false }, 'Please ask us about fees on WhatsApp or by phone.'],
    [{ 'show.gynaecologist': false }, '₹1,000 with Dr. Sanjay. Pay at the clinic, by UPI or in cash.'],
  ])('%j', async (turned, line) => expect(read(feeLine(await siteWith(turned as Record<string, boolean>)))).toBe(line));
  test('two different fees are each said with the doctor’s name', async () => {
    const site = apart(await siteWith({}));
    expect(read(feeLine(site))).toBe('₹800 with Dr. Sanjay, ₹1,200 with Dr. Parul. Pay at the clinic, by UPI or in cash.');
    expect([sharedFee(site), sharedFee(await siteWith({})), sharedFee(await siteWith(off('show.physician')))]).toEqual([null, 1000, null]);
  });
  test('in Hindi the list ends with a danda', async () => {
    expect(read(feeLine(await siteWith({}, 'hi')))).toMatch(/^[^।.]*₹1,000। /);
    expect(read(feeLine(apart(await siteWith({}, 'hi'))))).toMatch(/^डॉ\. संजय के यहाँ ₹800, डॉ\. पारुल के यहाँ ₹1,200। /);
  });
  test('a doctor’s card', async () => {
    expect(read(doctorFeeLine(await siteWith({}), 'gynaecologist'))).toBe('₹1,000 a visit');
    expect(doctorFeeLine(await siteWith(off('fees')), 'gynaecologist')).toBeNull();
  });
  test.each([
    [[], '₹800 with Dr. Sanjay and ₹1,200 with Dr. Parul', '₹500 with Dr. Sanjay and ₹600 with Dr. Parul'],
    [['video.physician'], '₹800 with Dr. Sanjay and ₹1,200 with Dr. Parul', '₹600 with Dr. Parul'],
    [['video'], '₹800 with Dr. Sanjay and ₹1,200 with Dr. Parul', ''],
    [['show.physician'], '₹1,200 with Dr. Parul', '₹600 with Dr. Parul'],
  ])('with different fees and video visits, the two lists without %j', async (keys, fees, video) => {
    const { feeList, videoFeeList } = feeListVars(apart(await siteWith({ ...VIDEO, ...off(...keys) })));
    expect([read(feeList), read(videoFeeList)]).toEqual([fees, video]);
  });
  test('the real lists: one fee with either doctor, and none for video while nobody has given one', async () => {
    for (const turned of [{}, VIDEO]) {
      const { feeList, videoFeeList } = feeListVars(await siteWith(turned));
      expect([read(feeList), videoFeeList]).toEqual(['₹1,000 with either doctor', '']);
    }
  });
});

describe('one doctor, and what follows from it', () => {
  let site: SiteState;
  beforeAll(async () => { site = await siteWith({}); });
  test('a hidden doctor is on no list and has no video tag', async () => {
    const site = await siteWith({ ...VIDEO, ...off('show.physician') });
    expect(shownRoles(site)).toEqual(['gynaecologist']);
    expect([videoTagShown(site, 'physician'), videoTagShown(site, 'gynaecologist')]).toEqual([false, true]);
    expect(videoTagShown(await siteWith({}), 'gynaecologist'), 'no video visits are offered').toBe(false);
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
  test('the three forms of a name', () => expect((['short', 'full', 'first'] as const).map((f) => read(doctorName(site, 'gynaecologist', f)))).toEqual(['Dr. Parul', 'Dr. Parul Gupta', 'Parul']));
});

describe('sections', () => {
  test.each([
    [['packages', 'vaccines', 'homeCollection'], 'Check-ups, tests and vaccines'], [['vaccines', 'homeCollection'], 'Tests and vaccines'], [['packages', 'homeCollection'], 'Check-ups and tests'],
    [['homeCollection'], 'Tests'], [[], null], [['packages', 'vaccines'], 'Check-ups, tests and vaccines'],
  ])('the check-ups page with %j is called "%s"', async (keys, title) => {
    const got = checkUpsTitle(await siteWith({ ...off('packages', 'vaccines', 'homeCollection'), ...Object.fromEntries(keys.map((k) => [k, true])) }));
    expect(got && read(got)).toBe(title);
  });
  test('as the clinic is, the check-ups page is called "Tests and vaccines"', async () => expect(read(checkUpsTitle(await siteWith({})))).toBe('Tests and vaccines'));
  test.each([[['reviews', 'reviews.quotes'], 'full'], [['reviews'], 'rating'], [['reviews.quotes'], 'off'], [[], 'off']])('reviews with %j: %s', async (keys, mode) => {
    const site = await siteWith({});
    expect(reviewsMode({ ...site, switches: { ...site.switches, reviews: false, 'reviews.quotes': false, ...Object.fromEntries(keys.map((k) => [k, true])) } })).toBe(mode);
  });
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
  test('a part whose fact is missing stays off, and comes with its fact', async () => {
    const { practice } = await siteWith({}), all = { ultrasound: true, reviews: true, fees: true }, c = practice.clinic;
    expect(withFacts(all, practice)).toEqual({ ultrasound: false, reviews: false, fees: true });
    const whole = { ...practice, clinic: { ...c, pndtRegistration: 'LKO/1', google: { ...c.google, rating: 4.7, reviewCount: 60 } } };
    expect(withFacts(all, whole)).toEqual(all);
  });
  test('the reviews need one review, or the rating on Google; the quotes need a review', async () => {
    const { practice } = await siteWith({}), c = practice.clinic, on = { reviews: true, 'reviews.quotes': true };
    const none = { ...practice, reviews: [] }, rated = { ...none, clinic: { ...c, google: { ...c.google, rating: 4.7, reviewCount: 60 } } };
    expect(practice.reviews.length).toBeGreaterThan(0);
    expect([practice, none, rated].map((p) => withFacts(on, p))).toMatchObject([on, { reviews: false, 'reviews.quotes': false }, { reviews: true, 'reviews.quotes': false }]);
  });
  test('no stars and no link to Google while the rating is not known', async () => {
    const site = await siteWith({}), c = site.practice.clinic;
    expect(googleRating(site)).toBeNull();
    const rated = { ...site, practice: { ...site.practice, clinic: { ...c, google: { ...c.google, rating: 4.7, reviewCount: 60 } } } };
    expect(googleRating(rated)).toEqual({ rating: '4.7', url: c.google.url });
    expect(googleRating({ ...rated, switches: { ...rated.switches, reviews: false } })).toBeNull();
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
    expect([telHref('112'), telHref('+91 94150 49410')]).toEqual(['tel:112', HIS_PHONE]);
    expect([callHref(site, 'physician'), callHref(site, 'gynaecologist')]).toEqual([HIS_PHONE, HER_PHONE]);
    const url = new URL(whatsappHref(site, 'physician'));
    expect([url.origin + url.pathname, url.searchParams.get('text')]).toEqual([HIS_WHATSAPP, 'Hello, I have a question.']);
    expect(directionsHref(site)).toBe(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('R. K. Medical Centre, 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016')}&destination_place_id=ChIJj_6O2v9XmTkRd0SEwaOMDPY`);
  });
  test('where no doctor is named the visitor picks one, on the page of this language; the message goes along', async () => {
    const hindi = await siteWith({}, 'hi');
    expect([callHref(site), whatsappHref(site), callHref(hindi), whatsappHref(hindi)]).toEqual(['/visit#call', '/visit#whatsapp', '/hi/visit#call', '/hi/visit#whatsapp']);
    expect(whatsappLink(site, 'I am late')).toEqual({ href: '/visit#whatsapp', 'data-say': 'I am late' });
    expect(whatsappLink(site, 'I am late', 'gynaecologist')).toEqual({ href: `${HER_WHATSAPP}?text=I%20am%20late`, target: '_blank', rel: 'noopener' });
    expect([read(reaches(site, 'phone')), reaches(site, 'whatsapp', 'gynaecologist')]).toEqual(['Dr. Sanjay or Dr. Parul', site.practice.doctors[1]!.whatsapp.display]);
  });
  test('while one doctor is shown every link is that doctor’s, also one that asks for the other', async () => {
    const hers = await siteWith(off('show.physician'));
    expect([callHref(hers), callHref(hers, 'physician'), whatsappHref(hers).split('?')[0]]).toEqual([HER_PHONE, HER_PHONE, HER_WHATSAPP]);
    expect(whatsappLink(hers)).not.toHaveProperty('data-say');
  });
  test('a text with every awkward sign arrives as written', () => {
    const text = 'Sugar & BP: 50% + "फीस"?\n#2';
    expect(new URL(whatsappWith(site, text, 'physician')).searchParams.get('text')).toBe(text);
    expect(new URL(shareHref(text)).searchParams.get('text')).toBe(text);
    const mail = mailHref(site, 'gynaecologist', { subject: text, body: 'a=b&c' });
    expect(mail).toMatch(/^mailto:[^?&\s]+@[^?&\s]+\?subject=[^&?]+&body=[^&?]+$/);
    expect(decodeURIComponent(/subject=([^&]+)/.exec(mail)![1]!)).toBe(text);
    for (const d of site.practice.doctors) {
      expect(mailHref(site, d.role)).toBe(`mailto:${d.email}`);
      expect(mailHref(site, d.role, { body: 'x' })).toBe(`mailto:${d.email}?body=x`);
    }
  });
  test('no invisible character reaches a message, an address in it or the words for the dialog', () => {
    const text = 'Read this: https://my-\u2060clinic.example/emergency';
    const clean = text.replace('\u2060', '');
    const said = whatsappLink(site, text);
    for (const href of [shareHref(text), whatsappWith(site, text, 'physician'), mailHref(site, 'physician', { subject: text, body: text })]) {
      expect(decodeURIComponent(href)).toContain(clean);
      expect(href).not.toContain('%E2%81%A0');
    }
    expect(said['data-say']).toBe(clean);
  });
  test('a shared slip carries nobody’s number', () => expect(shareHref('x')).toBe('https://wa.me/?text=x'));
});
