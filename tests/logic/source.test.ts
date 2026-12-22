/* The data files: what each shape refuses (one fault at a time, put into the real file), and what a missing file gives. */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { parse } from 'yaml';
import { DATA_SCHEMAS } from '../../src/lib/source/schemas.ts';
import { leaveFromPractice, toCare, toPractice, toSwitchCatalogue } from '../../src/lib/source/convert.ts';

type Id = keyof typeof DATA_SCHEMAS;
type Raw = any;
const raw = (id: Id): Raw => parse(readFileSync(`src/data/${id}.yaml`, 'utf8'));

/** What the shape says about the real file after one change. */
function said(id: Id, change: (file: Raw) => void): string {
  const file = raw(id);
  change(file);
  const r = DATA_SCHEMAS[id].safeParse(file);
  return r.success ? 'fine' : r.error.issues.map((i) => i.message).join(' | ');
}
const refused = (id: Id, name: string, change: (file: Raw) => void, message: RegExp | string = /./) =>
  test(`${id}: ${name}`, () => { const s = said(id, change); expect(s).not.toBe('fine'); expect(s).toMatch(message); });

describe('refused', () => {
  test('the real files are fine', () => { for (const id of Object.keys(DATA_SCHEMAS) as Id[]) expect(said(id, () => {}), id).toBe('fine'); });

  refused('practice', 'a sitting at 25:00', (f) => { f.doctors.physician.sessions[0].from = '25:00'; }, 'HH:MM');
  refused('practice', 'a sitting on an eighth day', (f) => { f.doctors.physician.sessions[0].days = [7]; });
  refused('practice', 'a doctor without a sitting', (f) => { f.doctors.gynaecologist.sessions = []; });
  refused('practice', 'a fee of nothing', (f) => { f.doctors.gynaecologist.fee = 0; });
  refused('practice', 'a fee with paise', (f) => { f.doctors.gynaecologist.videoFee = 499.5; });
  refused('practice', 'leave without an end', (f) => { f.doctors.physician.leave = [{ from: '2026-12-24' }]; });
  refused('practice', 'a certificate of a course that is not listed', (f) => { f.doctors.physician.certificates.push({ id: 'phd', photo: 'phd' }); }, '"phd" is not one of');
  refused('practice', 'two degrees of one id', (f) => { f.doctors.physician.degrees.push(f.doctors.physician.degrees[0]); }, 'an id is used twice');
  refused('practice', 'a name without its Hindi', (f) => { delete f.doctors.physician.name.short.hi; });
  refused('practice', 'a review about both doctors', (f) => { f.reviews[0].mentions = ['physician', 'gynaecologist']; });
  refused('practice', 'six stars', (f) => { f.reviews[0].stars = 6; });
  refused('practice', 'a WhatsApp number with a plus', (f) => { f.clinic.whatsapp.number = `+${f.clinic.whatsapp.number}`; });
  refused('practice', 'an email address without its @', (f) => { f.clinic.email = 'clinic.example.in'; });

  refused('switches', 'a switch without what goes when it is off', (f) => { delete f.groups[0].switches[0].off; });
  refused('switches', 'a holiday on "25 December"', (f) => { f.settings.holidays = [{ date: '25 December', kind: 'closed' }]; }, 'YYYY-MM-DD');
  refused('switches', 'half a holiday of an unknown kind', (f) => { f.settings.holidays = [{ date: '2026-12-25', kind: 'evening' }]; });
  refused('switches', 'an age below nought', (f) => { f.settings.minChildAge = -1; });
  refused('care', 'a problem of no door', (f) => { f.pages[0].door = 'shared'; });
  refused('care', 'a door that is not an address', (f) => { f.doors[0].path = 'internal-medicine'; });

  refused('articles', 'one address twice', (f) => { f.articles[1].slug = f.articles[0].slug; }, 'a slug stands twice');
  refused('articles', 'an address with a capital', (f) => { f.articles[0].slug = 'Fasting'; });
  refused('articles', 'a fast that ends before it begins', (f) => { f.articles[0].fasts[0].to = '2027-02-07'; }, 'a fast ends before it begins');
  refused('articles', 'a problem of nobody', (f) => { f.articles[0].problems = ['sugar']; });

  refused('checkups', 'a test without a price', (f) => { f.checkups[0].tests.push('mri'); }, 'there is no test "mri"');
  refused('checkups', 'a free test', (f) => { f.tests.ecg.price = 0; });
  refused('checkups', 'one check-up twice', (f) => { f.checkups.push(f.checkups[0]); }, 'a check-up stands twice');
  refused('checkups', 'one row twice', (f) => { f.checkups[0].rows.push(f.checkups[0].rows[0]); }, 'a row stands twice');
  refused('checkups', 'two rows beginning with one thing', (f) => { f.checkups[0].rows.push({ ...f.checkups[0].rows[0], id: 'other' }); }, 'two rows begin with the same thing');
  refused('checkups', 'a thing that is not on the tray', (f) => { const c = f.checkups[0]; delete c.tray[c.rows[0].things[0]]; }, 'does not stand on the tray');
  refused('checkups', 'a thing on the tray of no row', (f) => { const c = f.checkups[0]; const spare = ['tea', 'month', 'cloth', 'fork'].find((t) => !c.tray[t])!; c.tray[spare] = [50, 50, 10]; }, 'belongs to no row');
  refused('checkups', 'a thing beyond the tray', (f) => { const c = f.checkups[0]; c.tray[Object.keys(c.tray)[0]!] = [120, 50, 10]; });
  refused('checkups', 'samples at home till before they begin', (f) => { f.homeSamples.till = f.homeSamples.from; }, '"till" is not after "from"');
  refused('question-groups', 'a question in two groups', (f) => { f.groups[1].questions.push(f.groups[0].questions[0]); }, 'a question stands in two groups: how-to-book');
  refused('question-groups', 'a question nobody can find', (f) => { f.groups[0].questions[0].find = ''; });
});

test('a certificate of a course that is listed, or of the council, is fine', () => expect(said('practice', (f) => { const d = f.doctors.physician; d.certificates = [{ id: d.degrees[0].id, photo: 'degree-1' }, { id: 'registration', photo: 'council' }]; })).toBe('fine'));

describe('from the file to the site', () => {
  test('doctors stand in their order; leave is one list', () => {
    const file = raw('practice');
    file.doctors.physician.order = 9;
    file.doctors.gynaecologist.leave = [{ from: '2026-12-24', to: '2026-12-26' }];
    const p = toPractice(file);
    expect(p.doctors.map((d) => d.role)).toEqual(['gynaecologist', 'physician']);
    expect(leaveFromPractice(p)).toContainEqual({ doctor: 'gynaecologist', from: '2026-12-24', to: '2026-12-26' });
  });
  test('a problem’s address is its place on its door’s page, its switch its own name', () =>
    expect(toCare(raw('care')).pages.find((p) => p.id === 'pcos')).toMatchObject({ path: '/womens-health#pcos', switchKey: 'care.pcos', listed: true }));
  test('a switch written twice stops the build; every problem has its switch, and no switch is left over', () => {
    const file = raw('switches');
    const { defaults } = toSwitchCatalogue(file);
    expect(Object.keys(defaults).filter((k) => k.startsWith('care.')).sort()).toEqual(toCare(raw('care')).pages.map((p) => p.switchKey).sort());
    file.groups[1].switches.push(file.groups[0].switches[0]);
    expect(() => toSwitchCatalogue(file)).toThrow('the key "booking" appears twice');
  });
});

describe('a file that is not there', () => {
  afterEach(() => { vi.doUnmock('astro:content'); vi.resetModules(); });
  test('gives nothing where the site can do without it, and stops the page where it cannot', async () => {
    vi.resetModules();
    vi.doMock('astro:content', () => ({ getEntry: async () => undefined, getCollection: async () => [{ id: 'notes', data: {} }, { id: 'pages/visit/en', data: { a: 'b' } }] }));
    const s = await import('../../src/lib/source/index.ts');
    expect([await s.readPlates(), await s.readArticles(), await s.readCheckups()]).toEqual([{}, [], null]);
    expect(await s.readWordBundles()).toEqual({ visit: { en: { a: 'b' } } });
    for (const [id, read] of [['practice', s.readPractice], ['switches', s.readSwitchCatalogue], ['care', s.readCare], ['question-groups', s.readQuestionGroups]] as const)
      await expect(read()).rejects.toThrow(`src/data/${id}.yaml is missing`);
  });
});
