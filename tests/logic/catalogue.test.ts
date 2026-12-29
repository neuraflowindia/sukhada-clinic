/* What each doctor looks after: the everyday words, the problems, the two door pages, the questions, and the desks. */
import { beforeAll, describe, expect, test } from 'vitest';
import { chaptersOf, quietOf, roleOfDoor } from '../../src/lib/condition.ts';
import { carePagesFor, careVisible, finderDoors, questions } from '../../src/lib/content.ts';
import { DESKS, place, stand } from '../../src/lib/desks.ts';
import { carePageOf, doorHasPage, ownListOf, problem, problemHref, problemsOf, PROBLEMS } from '../../src/lib/problems.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { ROLES } from '../../src/lib/types.ts';
import { LANGS, off, siteAt, siteWith } from './helpers.ts';

let site: SiteState;
beforeAll(async () => { site = await siteAt('/'); });
const chips = (s: SiteState) => finderDoors(s).flatMap((d) => d.chips);

describe('the everyday words', () => {
  test('stand under their doctor, each leading to its own place', () => {
    expect(finderDoors(site).map((d) => [d.door, d.role])).toEqual([['general', 'physician'], ['women', 'gynaecologist']]);
    for (const c of chips(site)) expect([c.mode, /^\/(internal-medicine|womens-health)(#[a-z0-9-]+)?$/.test(c.href), c.doctors.length > 0], c.id).toEqual(['answer', true, true]);
    expect(chips(site).find((c) => c.id === 'pcos')).toMatchObject({ both: true, href: '/womens-health#pcos', book: { href: '/book' } });
    expect(chips(site).find((c) => c.id === 'thyroid')!.book!.href).toBe('/book?doctor=physician');
  });
  test('a problem that is off leads to its door’s page, a finder that is off to plain links', async () => {
    const s = await siteWith(off('care.pcos'));
    expect(chips(s).find((c) => c.id === 'pcos')).toMatchObject({ mode: 'link', href: '/womens-health' });
    expect(chips(await siteWith(off('finder'))).every((c) => c.mode === 'link')).toBe(true);
  });
  test.each(LANGS)('%s: a hidden doctor is named in none of it, and danger lines stay', async (lang) => {
    for (const [hidden, name] of [['physician', /Sanjay|संजय/], ['gynaecologist', /Parul|पारुल/]] as const) {
      const s = await siteWith(off(`show.${hidden}`), lang), all = chips(s);
      expect(JSON.stringify(all), hidden).not.toMatch(name);
      expect(all.every((c) => !c.doctors.includes(hidden) && !c.both)).toBe(true);
      for (const c of all) if (c.danger !== 'none') expect(c.dangerLine, c.id).toBeTruthy();
    }
  });
  test('a word that is listed but not written, or that leads nowhere, stops the build', () => {
    const broken = (en: object) => ({ ...site, bundles: { ...site.bundles, finder: { en: { ...(site.bundles.finder!.en as object), ...en } } } });
    expect(() => finderDoors(broken({ doors: { general: ['fevr'], women: [] } }))).toThrow('lists "fevr", which has no chip');
    expect(() => finderDoors(broken({ doors: { general: ['x'], women: [] }, chips: { x: { doctors: ['physician'], danger: 'none', care: 'gout', lights: {} } } }))).toThrow('unknown care page "gout"');
    expect(finderDoors(broken({ doors: {} })).map((d) => d.chips)).toEqual([[], []]);
    expect(() => finderDoors({ ...site, bundles: {} })).toThrow();
  });
});

describe('questions', () => {
  const ids = (s: SiteState) => s.questionGroups.groups.flatMap((g) => g.questions.map((q) => q.id));
  test('the next step under an answer is a page of the site, in every language', () => {
    for (const { id, go } of site.questionGroups.groups.flatMap((g) => g.questions)) {
      if (!go || go === 'book' || go === 'directions') continue;
      for (const lang of LANGS) expect(() => site.routes.path(go.split('#')[0]!, lang), `${id}: ${go}`).not.toThrow();
    }
  });
  test.each(LANGS)('%s: whatever is off, a question that stands has an answer', async (lang) => {
    const states = [{}, off('booking'), off('call'), off('whatsapp'), off('booking', 'call'), off('booking', 'call', 'whatsapp'), off('fees'), off('video'), off('children'), off('show.physician'), off('show.gynaecologist'), off('homeCollection', 'packages', 'vaccines'), off('ultrasound', 'pharmacy')];
    for (const s of states) for (const q of questions(await siteWith(s, lang), ids(site))) {
      expect(q.a.trim().length, `${JSON.stringify(s)} ${q.id}`).toBeGreaterThan(3);
      expect(q.q + q.a).not.toMatch(/[{}*]|undefined/);
    }
  });
  test.each([['physician', /Sanjay|संजय/], ['gynaecologist', /Parul|पारुल/]] as const)('%s hidden: no answer names that doctor', async (role, name) => {
    for (const lang of LANGS) {
      const s = await siteWith(off(`show.${role}`), lang);
      expect(questions(s, ids(site)).filter((q) => name.test(q.q + q.a)).map((q) => q.id), lang).toEqual([]);
    }
  });
  test('a question that is not written stops the build', () => expect(() => questions(site, ['why'])).toThrow('no question "why"'));
});

describe('problems', () => {
  test('every one has its section, its switch and its place on its door’s page', () => {
    for (const role of ROLES) for (const p of PROBLEMS[role]) {
      expect(carePageOf(site, p)?.lead, p.key).toBe(role);
      expect(problemHref(site, p), p.key).toMatch(new RegExp(`#${p.care}$`));
      expect(site.has(p.name), p.name).toBe(true);
    }
    expect(problemHref(site, problem('gynaecologist', 'pcos'), 'hi')).toBe('/hi/womens-health#pcos');
    expect(() => problem('physician', 'pcos')).toThrow('no problem "physician.pcos"');
  });
  test('Home and the doctor’s page leave out what stands on the door’s page only', () => {
    const keys = (all: boolean) => problemsOf(site, 'gynaecologist', { all }).map((p) => p.key);
    expect(keys(true).filter((k) => !keys(false).includes(k))).toEqual(['pregnancyNumbers', 'screening']);
  });
  test('a doctor’s own list also names what has no section of its own, each with its words in every language', async () => {
    const keys = (s: SiteState) => ownListOf(s, 'gynaecologist').map((p) => p.key);
    expect(keys(site)).toEqual(['periods', 'pregnancy', 'pcos', 'tryingForBaby', 'menopause', 'leaking', 'discharge', 'breast', 'familyPlanning', 'smear', 'vaccine']);
    expect(ownListOf(site, 'physician')).toEqual(problemsOf(site, 'physician'));
    expect(problemsOf(site, 'gynaecologist', { all: true }).map((p) => p.key).filter((k) => ['leaking', 'breast', 'smear', 'vaccine'].includes(k))).toEqual([]);
    expect([problemHref(site, problem('gynaecologist', 'leaking')), problemHref(site, problem('gynaecologist', 'smear'))]).toEqual([null, '/womens-health#screening']);
    for (const lang of LANGS) {
      const s = await siteWith({}, lang);
      for (const p of ownListOf(s, 'gynaecologist')) for (const key of [p.name, `problems:gynaecologist.${p.key}.about`, `problems:gynaecologist.${p.key}.when`]) expect(s.has(key), `${lang} ${key}`).toBe(true);
    }
  });
  test('what the clinic does not offer leaves that list by its switch, and what stood after it stays', async () => {
    const without = async (...k: string[]) => ownListOf(await siteWith(off(...k)), 'gynaecologist').map((p) => p.key);
    expect(await without('vaccines')).not.toContain('vaccine');
    expect(await without('vaccines')).toContain('smear');
    expect((await without('care.screening')).filter((k) => ['breast', 'smear', 'vaccine', 'leaking'].includes(k))).toEqual(['leaking']);
    expect(await without('care.menopause', 'care.contraception')).toEqual(['periods', 'pregnancy', 'pcos', 'tryingForBaby', 'leaking', 'discharge', 'breast', 'smear', 'vaccine']);
  });
  test('switched off: gone from the lists, the menu and the page, and it has no address', async () => {
    const s = await siteWith(off('care.pcos')), p = problem('gynaecologist', 'pcos');
    expect(problemsOf(s, 'gynaecologist').map((x) => x.key)).not.toContain('pcos');
    expect(problemHref(s, p)).toBeNull();
    expect(carePagesFor(s, 'women').map((x) => x.id)).not.toContain('pcos');
    expect(chaptersOf(s, 'women').flatMap((c) => c.sections.map((x) => x.key))).not.toContain('pcos');
  });
  test('a problem without a page of its own stays, without a link; a door without words has no page', () => {
    const none = { ...problem('physician', 'sugar'), care: null };
    expect([carePageOf(site, none), problemHref(site, none)]).toEqual([null, null]);
    const mute = { ...site, has: () => false } as unknown as SiteState;
    expect([doorHasPage(mute, 'women'), problemHref(mute, problem('gynaecologist', 'pcos'))]).toEqual([false, null]);
    const bare = { ...site, care: { ...site.care, pages: [] } };
    expect(problemsOf(bare, 'physician')).toHaveLength(problemsOf(site, 'physician').length);
  });
  test('the menu never lists the loss of a pregnancy', () => expect(carePagesFor(site, 'women').map((p) => p.id)).not.toContain('pregnancy-loss'));
});

describe('the two door pages', () => {
  test('hold every problem of their doctor once, in three chapters', () => {
    for (const door of ['general', 'women'] as const) {
      const c = chaptersOf(site, door);
      expect(c.map((x) => x.sections.length)).toEqual([3, 3, 3]);
      expect(c.flatMap((x) => x.sections.map((s) => s.key)).sort()).toEqual(PROBLEMS[roleOfDoor(door)].map((p) => p.key).sort());
    }
    expect(chaptersOf(site, 'other' as never)).toEqual([]);
  });
  test('a chapter whose problems are all off goes; the page of a hidden doctor is empty', async () => {
    expect(chaptersOf(await siteWith(off('care.periods', 'care.pcos', 'care.infections-and-discharge')), 'women').map((c) => c.id)).toEqual(['nine', 'years']);
    expect(chaptersOf(await siteWith(off('show.gynaecologist')), 'women')).toEqual([]);
  });
  test('the quiet section stands on her page only, and goes with its switch and with her', async () => {
    expect(quietOf(site, 'women')!.id).toBe('pregnancy-loss');
    expect(quietOf(site, 'women')!.name).not.toMatch(/\*/);
    expect(quietOf(site, 'general')).toBeNull();
    for (const s of ['care.pregnancy-loss', 'show.gynaecologist']) expect(quietOf(await siteWith(off(s)), 'women'), s).toBeNull();
    expect(careVisible(site, site.care.pages[0]!)).toBe(true);
  });
});

describe('the desks', () => {
  test('everything on a desk lies on its picture, and the phone’s cut lies inside it', () => {
    for (const role of ROLES) {
      const d = DESKS[role], { canvas: c } = d;
      const inside = (b: { x: number; y: number; w: number; h: number }) => b.x >= c.x && b.y >= c.y && b.x + b.w <= c.x + c.w && b.y + b.h <= c.y + c.h;
      for (const p of d.pieces) expect(inside(p.box), `${role} ${p.name}`).toBe(true);
      for (const part of ['face', 'light', 'mark', 'glint', 'card', 'disc'] as const) if (d[part]) expect(inside(d[part]!), `${role} ${part}`).toBe(true);
      expect(d.phone.x >= c.x && d.phone.x + d.phone.w <= c.x + c.w, role).toBe(true);
      expect(new Set(d.pieces.map((p) => p.key)).size, role).toBe(d.pieces.length);
      for (const [, px] of d.sizes(1000).matchAll(/ (\d+)px(?:,|$)/g)) expect(Number(px)).toBeLessThanOrEqual(1000);
    }
  });
  test('her desk holds the flower, the sign with its pen, the wheel and the nameplate, and no model of the body', () =>
    expect(DESKS.gynaecologist.pieces.map((p) => p.name).sort()).toEqual(['card', 'plate', 'vase', 'wheel']));
  test('on laptops each thing moves with everything on it; what has no new place stays', () => {
    for (const role of ROLES) {
      const d = DESKS[role];
      for (const [name, to] of Object.entries(d.round)) {
        const box = d.pieces.find((p) => p.name === name)!.box;
        expect(stand(d, name, box)).toBe(`;--dx:${Math.round((to.x - box.x) * 100) / 100};--dy:${Math.round((to.y - box.y) * 100) / 100};--k:${to.k}`);
      }
      expect(stand(d, 'nothing', { x: 0, y: 0, w: 1, h: 1 })).toBe('');
    }
  });
  test('a place is measured from what the thing stands in, in source pixels and never in em', () =>
    expect(place({ x: -100, y: 10 }, { x: 0, y: 30, w: 5, h: 6 })).toBe('left:calc(100 * var(--u));top:calc(20 * var(--u));width:calc(5 * var(--u));height:calc(6 * var(--u))'));
});

