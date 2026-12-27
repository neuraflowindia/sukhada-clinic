/* Visit us: the button for a video visit, the ways to get in touch, and the driver's card in the page's own language. */
import { describe, expect, test } from 'vitest';
import en from '../../../src/content/pages/visit/en.yaml?raw';
import hi from '../../../src/content/pages/visit/hi.yaml?raw';
import hinglish from '../../../src/content/pages/visit/hinglish.yaml?raw';
import meta from '../../../src/assets/entrance/entrance-meta.json';
import { contactWays } from '../../../src/components/visit/contact-ways.ts';
import { videoRoles, videoWay } from '../../../src/components/visit/video-way.ts';
import { off, read, siteWith } from '../helpers.ts';

const LANGS = ['en', 'hinglish', 'hi'] as const;

describe('booking a video visit', () => {
  test.each(LANGS)('%s: the button says so, and video is already chosen', async (lang) => {
    const site = await siteWith({}, lang), way = videoWay(site)!;
    expect(way.kind).toBe('book');
    expect(way.label).toBe(site.t('visit:video.book'));
    expect(way.label).not.toBe(site.t('actions.book'));
    expect(new URL(way.href, 'http://localhost').searchParams.get('visit')).toBe('video');
  });
  test('with one doctor on video it is booked with that doctor', async () => {
    const site = await siteWith(off('video.physician')), way = videoWay(site)!, to = new URL(way.href, 'http://localhost');
    expect(videoRoles(site)).toEqual(['gynaecologist']);
    expect([way.doctor, to.searchParams.get('doctor'), to.searchParams.get('visit')]).toEqual(['gynaecologist', 'gynaecologist', 'video']);
  });
  test('without online booking it is a call, and never promises a video booking', async () => {
    const site = await siteWith(off('booking')), way = videoWay(site)!;
    expect(way.kind).toBe('call');
    expect(way.href).toMatch(/^tel:/);
    expect(way.label).not.toBe(site.t('visit:video.book'));
  });
  test('of two on video, only the one who takes bookings is offered', async () => {
    expect(videoWay(await siteWith(off('booking.gynaecologist')))!.doctor).toBe('physician');
  });
});

describe('getting in touch', () => {
  const ids = (x: { id: string }[]): string[] => x.map((w) => w.id);
  test.each(LANGS)('%s: one WhatsApp card with the number and three begun messages; the others beside it', async (lang) => {
    const site = await siteWith({}, lang), { card, tiles, lines } = contactWays(site);
    expect([card!.id, ids(tiles)]).toEqual(['whatsapp', ['call', 'email']]);
    expect(card!.value).toBe(site.practice.clinic.whatsapp.display);
    expect(lines).toHaveLength(3);
    for (const l of lines) {
      expect(l.href.startsWith(card!.href.split('?')[0]!)).toBe(true);
      expect(read(new URL(l.href).searchParams.get('text')).length).toBeGreaterThan(10);
    }
    expect(new Set(lines.map((l) => l.href)).size).toBe(3);
  });
  test('without WhatsApp the card is the email’s, and nothing leads to WhatsApp', async () => {
    const { card, tiles, lines } = contactWays(await siteWith(off('whatsapp')));
    expect([card!.id, ids(tiles)]).toEqual(['email', ['call']]);
    for (const l of lines) expect(l.href).toMatch(/^mailto:.+subject=.+body=/);
  });
  test('without the begun messages every way is a tile; a way that is off is not named', async () => {
    const all = contactWays(await siteWith(off('enquiry')));
    expect([all.card, ids(all.tiles), all.lines]).toEqual([undefined, ['whatsapp', 'call', 'email'], []]);
    expect(ids(contactWays(await siteWith(off('call'))).tiles)).toEqual(['email']);
    expect(contactWays(await siteWith(off('whatsapp', 'email'))).card).toBeUndefined();
  });
});

describe('the way', () => {
  const own = (words: string): string[] => [1, 2, 3].map((n) => new RegExp(`^  own${n}: "(.+)"$`, 'm').exec(words)![1]!);
  test('the driver’s steps are told in English on the English page, in Roman letters on the Hinglish one', () => {
    expect(own(en).join(' ')).toMatch(/\bturn right\b/);
    expect(own(en).join(' ')).not.toMatch(/baayein|daayein|gali/);
    expect(own(hinglish).join(' ')).toMatch(/daayein/);
    expect(own(hi)).toHaveLength(3);
  });
  test('the gate stands in front of the house, and the auto stops between its pillars', () => {
    const { auto } = meta.pieces, [left, right] = meta.gate.x as [number, number];
    expect(left).toBeLessThan(auto.x);
    expect(right).toBeGreaterThan(auto.x + auto.w / 2);
    expect(right).toBeLessThan(meta.wall.x);
  });
});

/* What to bring and the follow-up rule are written on several pages; a patient who reads two of them must read one thing. */
describe('one wording on every page', () => {
  const same = (x: string): string => read(x).toLowerCase().replace(/[.।]$/, '');
  test.each(LANGS)('%s: what to bring is said alike on Visit us, on the booking slip and in the questions', async (lang) => {
    const site = await siteWith({}, lang), said = (key: string): string => site.t(key);
    for (const what of ['reports', 'medicines', 'diary']) {
      expect(said(`booking:bring.${what}`)).toBe(said(`visit:bring.${what}`));
      expect(same(said('questions:bring.parts.list'))).toContain(same(said(`visit:bring.${what}`)));
    }
    expect(said('booking:booked.eat')).toBe(said('visit:bring.eat'));
    expect(same(said('booking:bring.scans'))).toContain(same(said('visit:bring.pregnancy')));
  });
  test.each([['en', 'no fee for a follow-up within 7 days'], ['hinglish', '7 din ke andar dobara dikhane ki koi fees nahi'], ['hi', '7 दिन के अंदर दोबारा दिखाने की कोई फ़ीस नहीं']] as const)('%s: the follow-up rule is said alike on Home and Check-ups', async (lang, rule) => {
    const site = await siteWith({}, lang);
    expect(same(site.t('home:doctors.feeLine', { fee: '₹700' }))).toContain(rule);
    expect(same(site.t('checkups:sheet.steps.explained.d', { doctor: 'Dr. A' }))).toContain(rule);
  });
});
