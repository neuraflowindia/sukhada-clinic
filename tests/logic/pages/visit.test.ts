/* Visit us: the way as the driver's card, the map and the photographs tell it, how the clinic is reached, and the button for a video
   visit (kept for the day the clinic switches it on). */
import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import en from '../../../src/content/pages/visit/en.yaml?raw';
import hi from '../../../src/content/pages/visit/hi.yaml?raw';
import hinglish from '../../../src/content/pages/visit/hinglish.yaml?raw';
import { chartGeometry } from '../../../src/components/art/chart-map.ts';
import { videoRoles, videoWay } from '../../../src/components/visit/video-way.ts';
import { directionsHref } from '../../../src/lib/switches.ts';
import { off, read, siteWith } from '../helpers.ts';

const LANGS = ['en', 'hinglish', 'hi'] as const;
const VIDEO = { video: true, 'video.physician': true, 'video.gynaecologist': true };

describe('booking a video visit', () => {
  test.each(LANGS)('%s: the button says so, and video is already chosen', async (lang) => {
    const site = await siteWith(VIDEO, lang), way = videoWay(site)!;
    expect(way.kind).toBe('book');
    expect(way.label).toBe(site.t('visit:video.book'));
    expect(way.label).not.toBe(site.t('actions.book'));
    expect(new URL(way.href, 'http://localhost').searchParams.get('visit')).toBe('video');
  });
  test('with one doctor on video it is booked with that doctor', async () => {
    const site = await siteWith({ ...VIDEO, ...off('video.physician') }), way = videoWay(site)!, to = new URL(way.href, 'http://localhost');
    expect(videoRoles(site)).toEqual(['gynaecologist']);
    expect([way.doctor, to.searchParams.get('doctor'), to.searchParams.get('visit')]).toEqual(['gynaecologist', 'gynaecologist', 'video']);
  });
  test('without online booking it is a call, and never promises a video booking', async () => {
    const site = await siteWith({ ...VIDEO, ...off('booking') }), way = videoWay(site)!;
    expect(way.kind).toBe('call');
    expect(way.href).toBe('/visit#call');                    // each doctor has a number of their own: the page asks which
    expect(way.label).not.toBe(site.t('visit:video.book'));
    const hers = await siteWith({ ...VIDEO, ...off('booking', 'video.physician') });
    expect(videoWay(hers)!.href).toBe(`tel:${hers.practice.doctors.find((d) => d.role === 'gynaecologist')!.phone.tel}`);
  });
  test('of two on video, only the one who takes bookings is offered', async () => {
    expect(videoWay(await siteWith({ ...VIDEO, ...off('booking.gynaecologist') }))!.doctor).toBe('physician');
  });
});

describe('the way', () => {
  type Words = { driver: Record<string, string>; map: Record<string, string>; way: Record<string, { name: string; picture: string } | string> };
  const words = { en: parse(en), hinglish: parse(hinglish), hi: parse(hi) } as Record<(typeof LANGS)[number], Words>;
  const own = (lang: (typeof LANGS)[number]): string => [1, 2].map((n) => words[lang].driver[`own${n}`]!).join(' ');
  test('the driver’s steps are the same Hindi ones everywhere, and told in English on the English page, in Roman letters on the Hinglish one', () => {
    for (const n of [1, 2]) expect(new Set(LANGS.map((l) => words[l].driver[`step${n}`])).size).toBe(1);
    expect(words.en.driver.step1).toMatch(/^[\u0900-\u097F ,।:]+$/);
    expect(own('en')).toMatch(/\bon the left\b/);
    expect(own('en')).not.toMatch(/baayein|daayein|chaurah/);
    expect(own('hinglish')).toMatch(/baayein/);
  });
  test('card, map and photographs tell one way: from Munshi Pulia crossing towards Tedhi Pulia, to the green wall and the blue board', () => {
    const w = words.en;
    for (const text of [own('en'), w.map.alt!]) { expect(text).toContain('Munshi Pulia crossing'); expect(text).toContain('towards Tedhi Pulia'); }
    expect(w.map.crossing).toBe('Munshi Pulia crossing');
    expect(w.map.road).toContain('Tedhi Pulia');
    for (const text of [own('en'), (w.way.gate as { text?: string }).text!]) { expect(text).toContain('green wall'); expect(text).toContain('blue board'); }
  });
  test('the distances are the map’s own: about 1 km from the crossing, 1.4 km from the metro', async () => {
    const { practice } = await siteWith({}), { wide } = chartGeometry(practice.clinic.pin)!;
    const far = (a: { dx: number; dy: number }, b: { dx: number; dy: number }): number => Math.hypot(a.dx - b.dx, a.dy - b.dy) / 1000;
    const crossing = far(wide.start, wide.door);
    expect(crossing).toBeGreaterThan(0.95);
    expect(crossing).toBeLessThan(1.1);
    expect((crossing + far(wide.metro!, wide.start)).toFixed(1)).toBe('1.4');      // down the main road to the crossing, then along
    for (const l of LANGS) { expect(words[l].map.gate).toMatch(/\b1 (km|किमी)/); expect(parse({ en, hinglish, hi }[l]).head.metro).toContain('1.4 '); }
  });
  test.each(LANGS)('%s: the message with the way holds the address and each doctor’s own number', async (lang) => {
    const site = await siteWith({}, lang), text = read(site.t('visit:driver.message'));
    expect(text).toContain('18/469/1');
    for (const d of site.practice.doctors) expect(text).toContain(d.phone.display);
  });
  test('Directions opens the clinic’s own entry on Google Maps, and names its address', async () => {
    const site = await siteWith({}), to = new URL(directionsHref(site));
    expect(to.origin + to.pathname).toBe('https://www.google.com/maps/dir/');
    expect(to.searchParams.get('api')).toBe('1');
    expect(to.searchParams.get('destination')).toBe('R. K. Medical Centre, 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016');
    expect(to.searchParams.get('destination_place_id')).toMatch(/^ChIJ[\w-]{23}$/);
  });
  test('each place on the way in has its photograph, and words for someone who cannot see it', () => {
    for (const path of ['outside/gate.jpg', 'rooms/waiting.jpg', 'outside/glass-doors.jpg', 'outside/street.jpg']) expect(existsSync(new URL(`../../../src/assets/${path}`, import.meta.url)), path).toBe(true);
    for (const l of LANGS) for (const id of ['gate', 'waiting', 'doors']) expect((words[l].way[id] as { picture: string }).picture.length, `${l} ${id}`).toBeGreaterThan(40);
  });
});

/* What the clinic does not have is not spoken of, not even to say so (chunk 19 plan §2). The `video` words stand by for the day it is
   switched on; nothing of them shows while it is off. */
describe('only what the clinic really has', () => {
  test.each([['en', en], ['hinglish', hinglish], ['hi', hi]] as const)('%s', (_, raw) => {
    const { video: _video, ...said } = parse(raw) as Record<string, unknown>;
    delete (said.fees as Record<string, string>).payVideo; delete (said.fees as Record<string, string>).byVideo;
    expect(JSON.stringify(said)).not.toMatch(/video|वीडियो|\blift\b|लिफ़्ट|first floor|pehli manzil|पहली मंज़िल|follow-up|dobara|दोबारा|insur|इंश्योरेंस|\bcard se\b|by card|कार्ड से|package|पैकेज|wheelchair|व्हीलचेयर|home visit|Cardiolog|medal/i);
  });
});

/* What to bring is written on several pages; a patient who reads two of them must read one thing. */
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
});
