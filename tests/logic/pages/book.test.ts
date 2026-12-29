/* The questions' book: what stands in it follows the switches, every answer's next step leads somewhere that exists, and the
   numbers in an answer are the right links. */
import { describe, expect, test } from 'vitest';
import { askGroups, askProblems, findLists, lossSection, mostAsked, signedBy, spareWay } from '../../../src/components/questions/book.ts';
import { CHAT } from '../../../src/components/questions/chat.ts';
import { numberLinks, withNumbers } from '../../../src/components/questions/numbers.ts';
import { siteAt, type SiteState } from './site-words.ts';
import { questionGroupsSchema } from '../../../src/lib/source/question-groups.ts';

const LANGS = ['/questions', '/hinglish/questions', '/hi/questions'];
/** the second doctor with a fee and hours of her own */
const apart = (site: SiteState): SiteState => ({ ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d, i) => (i ? { ...d, fee: 900, sessions: [{ ...d.sessions[0]!, days: [1, 3, 5], from: '11:00', to: '14:00' }] } : d)) } });
/** both doctors at the first one's hours */
const together = (site: SiteState): SiteState => ({ ...site, practice: { ...site.practice, doctors: site.practice.doctors.map((d, _, all) => ({ ...d, sessions: all[0]!.sessions })) } });
const off = (...keys: string[]) => ({ switches: Object.fromEntries(keys.map((k) => [k, false])) });
const all = (site: Awaited<ReturnType<typeof siteAt>>) => askGroups(site).flatMap((g) => g.questions);
const one = (site: Awaited<ReturnType<typeof siteAt>>, id: string) => all(site).find((q) => q.id === id);

test.each(LANGS)('%s: every subject has a name and answers, no word is left unfilled, no question stands twice', async (path) => {
  const site = await siteAt(path), groups = askGroups(site), ids = all(site).map((q) => q.id);
  expect(groups.length).toBeGreaterThan(6);
  expect(new Set(ids).size).toBe(ids.length);
  for (const g of groups) { expect(g.name).toBeTruthy(); expect(g.questions.length).toBeGreaterThan(0); }
  for (const q of all(site)) { expect(q.q + q.a + q.find + (q.go?.label ?? ''), q.id).not.toMatch(/[{}]|undefined/); expect(q.a.length).toBeGreaterThan(10); }
});

test('the next steps lead to pages of the same language', async () => {
  for (const [path, start] of [['/hi/questions', '/hi/'], ['/hinglish/questions', '/hinglish/']] as const) {
    for (const q of all(await siteAt(path))) if (q.go?.href.startsWith('/')) expect(q.go.href.startsWith(start), `${q.id}: ${q.go.href}`).toBe(true);
  }
});

describe('the fees', () => {
  test.each(LANGS)('%s: one line while both doctors ask the same, and the rest of the answer without saying it again', async (path) => {
    const q = one(await siteAt(path), 'cost')!;
    expect(q.fees!.rows).toEqual([{ doctor: expect.stringMatching(/./), fee: '₹1,000' }]);
    expect(q.a).toContain('₹1,000');
    expect(q.fees!.rest).not.toContain('₹');
  });
  test('a line for each doctor when the fees differ, or for the one who is shown', async () => {
    const site = await siteAt('/questions');
    expect(one(apart(site), 'cost')!.fees!.rows).toEqual([{ doctor: 'Dr.\u00A0Sanjay', fee: '₹1,000' }, { doctor: 'Dr.\u00A0Parul', fee: '₹900' }]);
    expect(one(await siteAt('/questions', off('show.gynaecologist')), 'cost')!.fees!.rows).toEqual([{ doctor: 'Dr.\u00A0Sanjay', fee: '₹1,000' }]);
  });
  test('switched off, no amount is said', async () => {
    const q = one(await siteAt('/questions', off('fees')), 'cost');
    expect(q?.fees).toBeUndefined();
    expect(q?.a ?? '').not.toContain('₹');
  });
});

describe('the hours', () => {
  const parts = (site: Awaited<ReturnType<typeof siteAt>>) => one(site, 'timings')!.hours!.rows.map((r) => [r.doctor, ...r.parts.flatMap((p) => [p.time, p.days])].map((x) => x.replace(/\u00A0/g, ' ')));
  test('the sittings from the clinic’s data: one line while both sit at the same hours, else a line each', async () => {
    const site = await siteAt('/questions'), his = ['10 am–1:30 pm', 'Mon–Sun', '6:30–9 pm', 'Mon–Sat'];
    expect(parts(site)).toEqual([['Dr. Sanjay', ...his], ['Dr. Parul', '10:30 am–1 pm', 'Mon–Sun', '6:30–8:30 pm', 'Mon–Sat']]);
    expect(parts(apart(site))).toEqual([['Dr. Sanjay', ...his], ['Dr. Parul', '11 am–2 pm', 'Mon, Wed and Fri']]);
    expect(parts(together(site))).toEqual([['Both doctors', ...his]]);
    expect(parts(together(await siteAt('/hi/questions')))).toEqual([['दोनों डॉक्टर', 'सुबह 10 – दोपहर 1:30', 'सोम–रवि', 'शाम 6:30–9', 'सोम–शनि']]);
  });
  test.each(LANGS)('%s: beside the table stands only what it does not say; the bank’s whole answer stays for the search', async (path) => {
    const q = one(await siteAt(path), 'timings')!, open = (await siteAt(path)).t('questions:timings.parts.open');
    expect(q.hours!.rest).toBe(open);
    expect(q.a).toContain((await siteAt(path)).t('questions:timings.parts.calendar'));
  });
  test('a doctor switched off has no row', async () => {
    expect(parts(await siteAt('/questions', off('show.gynaecologist'))).map((r) => r[0])).toEqual(['Dr. Sanjay']);
  });
});

test('Emergencies are the first subject', async () => {
  expect(askGroups(await siteAt('/questions'))[0]!.id).toBe('urgent');
});

test.each(LANGS)('%s: the answer about booking for a mother names the booking screen’s own button, and says who hears from us', async (path) => {
  const site = await siteAt(path), button = site.t('booking:details.someoneElse');
  expect(one(site, 'for-someone-else')!.a).toContain(`“${button}”`);
  const own = site.t('questions:for-someone-else.parts.confirmation');
  expect(one(site, 'for-someone-else')!.a).toContain(own);
  expect(one(await siteAt(path, off('msg.email')), 'for-someone-else')!.a).not.toContain(own);
});

describe('"Most asked"', () => {
  const most = async (path: string, ...keys: string[]) => { const site = await siteAt(path, off(...keys)); return mostAsked(site, askGroups(site)); };

  test.each(LANGS)('%s: five questions with a short answer each, the fees and the hours first and as tables', async (path) => {
    const list = await most(path);
    expect(list.map((m) => m.id)).toEqual(['cost', 'timings', 'getting-here', 'walk-in', 'for-someone-else']);
    expect(list[0]!.fees!.rows).toHaveLength(1);
    expect(list[1]!.hours!.rows).toHaveLength(2);
    expect(list[1]!.a, 'the hours are said by their table alone').toBe('');
    for (const m of list) { expect(m.q + m.a, m.id).not.toMatch(/[{}]|undefined|^\s|\s$/); expect(m.a.length, m.id).toBeLessThan(215); }
    const site = await siteAt(path), whole = all(site);
    for (const m of list) expect(m.a.length, `${m.id}: never longer than the full answer`).toBeLessThanOrEqual(whole.find((q) => q.id === m.id)!.a.length);
  });

  test('it says only what is switched on', async () => {
    const none = await most('/questions', 'fees', 'show.gynaecologist');
    expect(none[0]!.fees).toBeUndefined();
    expect(none.map((m) => m.a).join(' ')).not.toMatch(/₹|Parul/);
    expect((await most('/questions', 'booking')).find((m) => m.id === 'for-someone-else')!.a).not.toContain('someone else');
  });

  test('a question that no subject holds stops the build', () => {
    const file = { most: ['walk-in', 'nowhere'], groups: [{ id: 'booking', questions: [{ id: 'walk-in', find: 'walkin' }] }], chest: [], danger: [], low: [], problems: {} };
    expect(questionGroupsSchema.safeParse(file).error?.issues[0]?.message).toContain('nowhere');
    expect(questionGroupsSchema.safeParse({ ...file, most: ['walk-in'] }).success).toBe(true);
  });
});

test('medical advice carries the name of the doctor who gives it, while that doctor is shown', async () => {
  const site = await siteAt('/questions');
  expect([signedBy(site, 'fasting'), signedBy(site, 'first-gyn-visit'), signedBy(site, 'cost')]).toEqual(['physician', 'gynaecologist', null]);
  expect(signedBy(await siteAt('/questions', off('show.physician')), 'fasting')).toBeNull();
});

describe('what the control room switches off is not promised', () => {
  test('booking off: call instead; calls off too: WhatsApp; nothing left: the way to the door', async () => {
    const step = async (...keys: string[]) => one(await siteAt('/questions', off(...keys)), 'how-to-book')?.go;
    expect(await step()).toMatchObject({ icon: 'calendar', book: true });
    expect(await step('booking')).toMatchObject({ icon: 'phone', book: false, href: expect.stringMatching(/#call$/) });
    expect(await step('booking', 'call')).toMatchObject({ icon: 'whatsapp', href: expect.stringMatching(/#whatsapp$/) });
    expect((await step('booking', 'call', 'whatsapp')) ?? null).toBeNull();
    const spare = async (...keys: string[]) => spareWay(await siteAt('/questions', off(...keys))).kind;
    expect(await spare()).toBe('book');
    expect(await spare('booking')).toBe('call');
    expect(await spare('booking', 'call', 'whatsapp')).toBe('directions');
  });

  test('a doctor switched off: her subjects, her problems and the steps to her page are gone', async () => {
    const site = await siteAt('/questions', off('show.gynaecologist')), both = await siteAt('/questions');
    expect(askProblems(both).some((p) => p.id === 'periods')).toBe(true);
    expect(askProblems(site).some((p) => p.id === 'periods')).toBe(false);
    expect(all(site).some((q) => q.go?.href.includes('womens-health'))).toBe(false);
    expect(JSON.stringify(askGroups(site).map((g) => g.questions.map((q) => q.a)))).not.toContain('Parul');
  });

  test('a problem’s page switched off: the step to it goes, the answer stays', async () => {
    const both = all(await siteAt('/questions')), to = both.find((q) => /internal-medicine#diabetes/.test(q.go?.href ?? ''))!;
    expect(to).toBeDefined();
    const now = one(await siteAt('/questions', off('care.diabetes')), to.id);
    expect(now?.go ?? null).toBeNull();
  });

  test('reports not sent: how they come is not said, and the booking emails stay promised', async () => {
    const site = await siteAt('/questions', off('reports.sent')), tests = all(site).find((q) => q.id === 'tests')!;
    expect(tests.a).toContain(site.t('questions:tests.parts.ready'));
    expect(tests.a).not.toContain('email');
    expect(all(site).some((q) => q.go?.href.includes('my-booking'))).toBe(true);
  });

  test('my booking, check-ups and tests: only while they exist', async () => {
    const hrefs = async (...keys: string[]) => all(await siteAt('/questions', off(...keys))).map((q) => q.go?.href ?? '');
    expect((await hrefs()).some((h) => h.includes('my-booking'))).toBe(true);
    expect((await hrefs('msg.email')).some((h) => h.includes('my-booking'))).toBe(false);
    expect((await hrefs()).some((h) => h.includes('check-ups'))).toBe(true);
    expect((await hrefs('packages', 'vaccines', 'homeCollection')).some((h) => h.includes('check-ups'))).toBe(false);
  });
});

test('after a loss: the quiet section, only while its page stands', async () => {
  expect(lossSection(await siteAt('/hi/questions'))!.href).toMatch(/^\/hi\/womens-health#pregnancy-loss$/);
  expect(lossSection(await siteAt('/questions', off('care.pregnancy-loss')))).toBeNull();
  expect(lossSection(await siteAt('/questions', off('show.gynaecologist')))).toBeNull();
});

test('a problem that can turn within hours says first what cannot wait', async () => {
  const problems = askProblems(await siteAt('/questions'));
  for (const id of ['fever-and-infections', 'heart-and-blood-pressure', 'cough-and-breathing', 'acidity-and-stomach']) {
    const p = problems.find((x) => x.id === id)!;
    expect(p.signsFirst, id).toBe(true);
    expect(p.danger, id).toBeTruthy();
  }
});

test('an unknown next step stops the build instead of showing nothing', async () => {
  const site = await siteAt('/questions');
  const [g] = site.questionGroups.groups;
  expect(() => askGroups({ ...site, questionGroups: { ...site.questionGroups, groups: [{ ...g!, questions: [{ ...g!.questions[0]!, go: 'nowhere' }] }] } })).toThrow(/unknown step "nowhere"/);
});

test('the find lists name the doctors in the page’s own letters', async () => {
  expect(findLists(await siteAt('/hi/questions')).names).toEqual(['संजय', 'पारुल']);
});

describe('numbers in an answer', () => {
  test('112 and the ambulance are red calls, the clinic’s own are plain links, and the words stay as they are', async () => {
    const site = await siteAt('/questions'), v = site.words.values, by = (role: string) => ({ phone: String(v[`phone.${role}`]), email: String(v[`email.${role}`]) }), his = by('physician'), her = by('gynaecologist');
    const text = `Call 112 or 108. For us: ${his.phone} or ${her.phone}, ${his.email}.`;
    const cut = withNumbers(text, numberLinks(site));
    expect(cut.map((p) => (typeof p === 'string' ? p : p.text)).join('')).toBe(text);
    expect(cut.filter((p) => typeof p !== 'string')).toEqual([
      { text: '112', href: 'tel:112', urgent: true }, { text: '108', href: 'tel:108', urgent: true }, { text: his.phone, href: expect.stringMatching(/^tel:\+91\d{10}$/) },
      { text: her.phone, href: expect.stringMatching(/^tel:\+91\d{10}$/) }, { text: his.email, href: `mailto:${his.email}` }]);
  });

  test('a number inside another number is no link', async () => {
    const links = numberLinks(await siteAt('/questions'));
    expect(withNumbers('₹1120, 2108 people, 1125', links)).toEqual(['₹1120, 2108 people, 1125']);
  });

  test('a switched-off way is no link; the emergency numbers stay', async () => {
    const site = await siteAt('/questions', off('call', 'whatsapp')), links = numberLinks(site);
    expect(links.map((l) => l.text)).toEqual(['112', '108', '102', ...['physician', 'gynaecologist'].map((r) => site.words.values[`email.${r}`])]);
    expect(withNumbers('Call 112', [])).toEqual(['Call 112']);
  });
});

test('the small chat lies on the telephone’s leaning screen', () => {
  const points = (path: string): Array<[number, number]> => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  /* the screen's corners in the picture: a point is inside when it is on the same side of all four edges */
  const corners = [[29, 104], [416, 14], [916, 557], [485, 674]] as const;
  const inside = ([x, y]: [number, number]): boolean => corners.every(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 4]!; return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= -1; });
  for (const b of CHAT.bubbles) for (const path of [b.path, ...(b.dots ?? [])]) expect(points(path).every(inside)).toBe(true);
  expect(points(CHAT.field).every(inside) && points(CHAT.send).every(inside)).toBe(true);
  expect(CHAT.bubbles.map((b) => b.mine)).toEqual([true, false, true, false]);
});
