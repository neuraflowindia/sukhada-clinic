/* The small sums and lists behind the doctors', the clinic's, the check-ups' and the emergency page. */
import { describe, expect, test } from 'vitest';
import emergencyWords from '../../../src/content/pages/emergency/en.yaml?raw';
import { castStyle } from '../../../src/components/checkups/cast.ts';
import { asSaidBy } from '../../../src/components/doctor/doctor-words.ts';
import { BANDS, bits, hospitalHref, nightNumber, SHEET_ACTS, SIGNS } from '../../../src/components/emergency/signs.ts';
import { MODEL, ROOMS } from '../../../src/components/practice/clinic-rooms.ts';
import { photograph } from '../../../src/components/practice/photos.ts';
import { weekLine } from '../../../src/components/practice/week-line.ts';
import { pictureSet, srcset } from '../../../src/components/art/plates.ts';
import { siteAt } from './site-words.ts';

const plain = (s: string): string => s.replace(/\u2060/g, '').replace(/\s+/g, ' ');
const LANGS = ['/', '/hinglish', '/hi'];

describe('a doctor’s week in one line', () => {
  test('days that share their times are said once', async () => {
    const site = await siteAt('/');
    expect(weekLine(site, 'physician').map(plain)).toEqual(['Mon to Sat, 9:30 am to 1:30 pm and 6 to 9 pm']);
    expect(weekLine(site, 'gynaecologist').map(plain)).toEqual(['Mon to Sat, 11 am to 2 pm', 'Mon, Wed, Fri, 5:30 to 8 pm'].map((x) => expect.stringContaining(x.split(',')[0]!)));
  });
  test.each(LANGS)('%s: every sitting is in it', async (path) => {
    const site = await siteAt(path), line = plain(weekLine(site, 'gynaecologist').join(' ; '));
    for (const n of ['11', '2', '5:30', '8']) expect(line).toContain(n);
    expect(line).not.toMatch(/–|[{}]/);
  });
  test('the order in which the days are written makes no difference', async () => {
    const site = await siteAt('/'), turned = { ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d) => ({ ...d, sessions: d.sessions.map((s) => ({ ...s, days: [...s.days].reverse() })) })) } };
    expect(weekLine(turned, 'gynaecologist')).toEqual(weekLine(site, 'gynaecologist'));
  });
});

describe('a problem’s words on the doctor’s own page', () => {
  test('"the doctor" is named, on every card, in all three languages', async () => {
    for (const path of LANGS) {
      const site = await siteAt(path), his = asSaidBy(site, 'physician'), key = 'problems:physician.sugar.about', name = site.practice.doctors.find((d) => d.role === 'physician')!.name.short[site.lang];
      for (const problem of ['sugar', 'heart', 'fever', 'lungs']) for (const part of ['about', 'when']) {
        const said = his.t(`problems:physician.${problem}.${part}`);
        expect(said.replaceAll(name, ''), `${path} ${problem}.${part}`).not.toMatch(site.lang === 'hi' ? /डॉक्टर(?![\u0900-\u097F])/ : /\bthe doctor\b|\bDoctor (?!ko)/);
      }
      expect(his.t(key).length).toBeGreaterThan(10);
    }
  });
  test('the medical name stands only where it tells more than the everyday one', async () => {
    const his = asSaidBy(await siteAt('/'), 'physician');
    expect(his.t('problems:physician.thyroid.medical')).toBeTruthy();
    expect(his.t('problems:physician.sugar.medical')).toBe('');
  });
  test('all other words of the page stay as they are', async () => {
    const site = await siteAt('/');
    expect(asSaidBy(site, 'gynaecologist').t('actions.book')).toBe(site.t('actions.book'));
  });
});

describe('the clinic’s rooms', () => {
  const points = (o: string): Array<[number, number]> => o.split(' ').map((p) => p.split(',').map(Number) as [number, number]);
  const inside = ([x, y]: [number, number], poly: Array<[number, number]>): boolean => {
    let odd = false;
    poly.forEach(([ax, ay], i) => { const [bx, by] = poly[(i + 1) % poly.length]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd; });
    return odd;
  };
  test('stand in the order of a visit, and each has its words in every language', async () => {
    expect(ROOMS.map((r) => r.id)).toEqual(['reception', 'waiting', 'physician', 'tests', 'gynaecologist']);
    for (const path of LANGS) { const site = await siteAt(path); for (const r of ROOMS) for (const k of ['name', 'promise', 'happens']) expect(site.t(`practice:rooms.${r.id}.${k}`)).toBeTruthy(); }
  });
  test('a press on the middle of a room, or on its lamp, belongs to that room alone', () => {
    for (const room of ROOMS) {
      expect(points(room.outline).every(([x, y]) => x >= 0 && x <= MODEL.w && y >= 0 && y <= MODEL.h), room.id).toBe(true);
      expect(ROOMS.filter((r) => inside([room.middle.x, room.middle.y], points(r.outline))).map((r) => r.id)).toEqual([room.id]);
      expect(ROOMS.filter((r) => inside([room.lamp.x, room.lamp.y], points(r.outline))).map((r) => r.id)).toEqual([room.id]);
      expect(room.sign.x > 0 && room.sign.x < MODEL.w).toBe(true);
    }
  });
  test('a photograph that is not there is not drawn', () => {
    expect(photograph('rooms', 'no-such-room')).toBeNull();
    for (const [folder, key] of [['portraits', 'physician-room'], ['rooms', 'reception']] as const) { const p = photograph(folder, key); if (p) expect(p.w).toBeGreaterThan(0); }
  });
});

test('every thing on the tray has its own shadow, cut from the sheet at a place inside it', async () => {
  const site = await siteAt('/check-ups'), names = [...new Set(site.checkups!.checkups.flatMap((c) => c.rows.map((r) => r.thing)))];
  const at = names.map((n) => {
    const style = castStyle(n, pictureSet('checkup', n)), place = /background-position:(-?[\d.]+)% (-?[\d.]+)%/.exec(style)!.slice(1).map(Number);
    expect(place.every((p) => p >= 0 && p <= 100), `${n}: ${place.join(' ')}`).toBe(true);
    expect(style).toMatch(/--sh-webp:url\([^)]+\)/);
    expect(style).not.toMatch(/NaN|undefined/);
    return place.join(' ');
  });
  expect(new Set(at).size).toBe(names.length);
});

describe('the emergency signs', () => {
  test('every sign has one place of its own and its words in all three languages', async () => {
    expect(new Set(SIGNS.map((s) => s.id)).size).toBe(SIGNS.length);
    expect(BANDS.map((b) => b.ground)).toEqual(['blush', 'sky', 'sage']);
    for (const path of LANGS) {
      const site = await siteAt(path);
      for (const b of BANDS) expect(plain(site.t(`emergency:groups.${b.ground}`)), `${path} ${b.ground}`).toBeTruthy();
      for (const s of SIGNS) {
        const keys = [...(s.call === 'own' ? ['call'] : []), ...(s.none ? ['none'] : []), 'name', ...(s.see === false ? [] : ['sign']), ...(s.picture ? ['picture'] : []), ...(s.check ? [s.check] : []), ...(s.cases ?? []).flatMap((c) => [...(c.steps ? [...c.steps, ...(c.notes ?? [])].map((l) => l.key) : [c.key]), `${c.key}Case`, `${c.key}Picture`]), ...[...(s.steps ?? []), ...(s.dos ?? []), ...(s.also ?? []), ...(s.notes ?? [])].map((l) => l.key), ...(s.nots ?? [])];
        for (const k of keys) expect(plain(site.t(`emergency:signs.${s.key}.${k}`)), `${path} ${s.key}.${k}`).toBeTruthy();
      }
      for (const k of SHEET_ACTS) expect(plain(site.t(`emergency:sheet.${k}`)), `${path} sheet.${k}`).toBeTruthy();
    }
  });

  test('every sign is found by a figure in the list, and its card shows what to do; a card sends nobody to a card that is not there', () => {
    const stamps = [...SIGNS.map((s) => s.small), ...SHEET_ACTS];
    for (const k of stamps) expect(srcset(pictureSet('aid-small', k), 'avif'), k).toContain('192w');
    expect(new Set(SIGNS.map((s) => s.small)).size).toBe(SIGNS.length);
    for (const s of SIGNS) expect(s.picture ?? s.cases?.length, s.key).toBeTruthy();
    for (const s of SIGNS.filter((x) => x.none)) expect(SIGNS.map((x) => x.id)).toContain(s.none);
    expect(SIGNS[0]!.cases?.[0]?.picture, 'the first card opens with the chest pushes: "Stops breathing?" leads there').toBe('push');
  });

  /* depths and hands: the American Heart Association 2025 and the NHS (0006-qa/2026-12-27-second-round/notes/emergency.md) */
  test('chest pushes: how to tell comes first, then numbered steps; an adult, a child and a baby each have their own depth', async () => {
    const first = SIGNS[0]!, pushes = first.cases![0]!;
    expect(pushes.steps!.map((l) => l.key)).toEqual(['floor', 'hands', 'push', 'keep']);
    for (const path of LANGS) {
      const site = await siteAt(path), say = (k: string): string => plain(site.t(`emergency:signs.notWaking.${k}`)).replace(/\u00A0/g, ' ');
      expect(say(first.check!), path).toMatch(/\b10 /);
      expect(say('push'), path).toMatch(/5 (to|se|से) 6 /);
      expect(say('child'), path).toMatch(/ 5 (cm|सेमी)/);
      expect(say('baby'), path).toMatch(/ 4 (cm|सेमी)/);
    }
  });

  test('the line beside the two call buttons names no number a second time, and every sign but a bite has the buttons', async () => {
    expect(SIGNS.filter((s) => !s.call).map((s) => s.key)).toEqual(['bite']);
    for (const path of LANGS) {
      const site = await siteAt(path);
      for (const s of SIGNS.filter((x) => x.call)) expect(bits(site, s.call === 'own' ? `signs.${s.key}.call` : s.call!).filter((b) => 'number' in b), `${path} ${s.key}`).toEqual([]);
    }
  });

  test('a sentence keeps its words around its numbers; "112 or 108" never parts at a line’s end', async () => {
    const site = await siteAt('/'), said = bits(site, 'other.go');
    expect(said.find((b) => 'number' in b)).toMatchObject({ number: '112', tel: '112', label: expect.stringContaining('112') });
    for (const key of ['other.go', 'other.closed', 'despair.now', 'signs.choking.limp', 'signs.sugarLow.again']) {
      const b = bits(site, key);
      expect(b.filter((x) => 'number' in x).map((x) => ('number' in x ? x.tel : '')), key).toEqual(['112', '108']);
      b.forEach((x, i) => { if ('text' in x && i > 0 && i < b.length - 1 && x.text.length < 6) expect(x.text).not.toContain(' '); });
    }
    expect(bits(site, 'signs.poison.line').find((b) => 'number' in b)).toMatchObject({ number: '1800 116 117', tel: '1800116117' });
  });

  test('the words name no sign that has no card', () => {
    const named = [...emergencyWords.matchAll(/^ {2}(\w+):$/gm)].map((m) => m[1]!), signs = named.filter((n) => SIGNS.some((s) => s.key === n));
    expect(new Set(signs).size).toBe(SIGNS.length);
  });

  test('the night number is promised only while she sees pregnant women and has one', async () => {
    expect(nightNumber(await siteAt('/emergency'))).toBe(true);
    for (const key of ['show.gynaecologist', 'care.pregnancy']) expect(nightNumber(await siteAt('/emergency', { switches: { [key]: false } })), key).toBe(false);
    const site = await siteAt('/emergency');
    expect(nightNumber({ ...site, settings: { ...site.settings, afterHours: undefined } } as never)).toBe(false);
  });

  test('the map is asked for hospitals around whoever presses it, with no place of ours in the address', async () => {
    for (const path of ['/emergency', '/hi/emergency']) {
      const url = new URL(hospitalHref(await siteAt(path)));
      expect(url.searchParams.get('query')).toBeTruthy();
      expect(url.search).not.toMatch(/Gomti|Lucknow|26\.85/);
    }
  });
});
