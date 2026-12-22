/* What stops a build: each fault is put into a copy of the real files, which src/content.config.ts then loads. */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { collections } from '../../src/content.config.ts';
import { load } from './stand-ins/astro-content.ts';

const watcher = { on() {}, add() {} } as never;
type Loadable = Parameters<typeof load>[0];
const words = (more?: Parameters<typeof load>[2]) => load(collections.words as unknown as Loadable, root, more);
const data = (more?: Parameters<typeof load>[2]) => load(collections.siteData as unknown as Loadable, root, more);

let root: string;
const file = (path: string) => join(root, 'src', path);
/** Changes one place of a copied file; a place that is not there would make the test prove nothing. */
function change(path: string, from: string | RegExp, to: string): void {
  const before = readFileSync(file(path), 'utf8'), after = before.replace(from, to);
  expect(after, `nothing to change in ${path}`).not.toBe(before);
  writeFileSync(file(path), after);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'words-'));
  for (const part of ['content', 'data']) cpSync(join('src', part), join(root, 'src', part), { recursive: true });
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

test('the real files pass every check without a word', async () => {
  const [w, d] = [await words(), await data()];
  expect([w.warnings, w.errors, d.warnings, d.errors]).toEqual([[], [], [], []]);
  expect(w.entries.size % 3).toBe(0);
  expect([...d.entries.keys()].sort()).toEqual(['articles', 'care', 'checkups', 'plates', 'practice', 'question-groups', 'switches']);
});

describe('a missing word', () => {
  const lose = () => change('content/pages/home/hi.yaml', /^ {2}doorRow:.*\n/m, '');

  test('stops the build and is named', async () => {
    lose();
    await expect(words()).rejects.toThrow(/home \(hi\): 1 missing: body\.doorRow[\s\S]*production build stops/);
  });
  test('an emptied word counts as missing', async () => {
    change('content/pages/home/hinglish.yaml', /^ {2}doorRow:.*$/m, '  doorRow: " "');
    await expect(words()).rejects.toThrow('home (hinglish): 1 missing: body.doorRow');
  });
  test('a language’s whole file gone stops the build; so does the English one', async () => {
    rmSync(file('content/articles/iron-and-tiredness/hinglish.yaml'));
    await expect(words()).rejects.toThrow(/articles\/iron-and-tiredness \(hinglish\): \d+ missing/);
    rmSync(file('content/articles/iron-and-tiredness/en.yaml'));
    await expect(words()).rejects.toThrow('articles/iron-and-tiredness: the English file is missing');
  });
  test('while writing, the page goes on in English; the type check only says so', async () => {
    lose();
    expect(await words({ watcher })).toMatchObject({ warnings: [], errors: [] });
    process.argv.push('check');
    try { expect((await words()).warnings.join()).toContain('home (hi): 1 missing: body.doorRow'); } finally { process.argv.pop(); }
  });
  test('the way round it for this computer is closed on the hosting service', async () => {
    lose();
    vi.stubEnv('VERCEL', undefined);
    vi.stubEnv('WORDS_ENGLISH_FALLBACK', 'local-proof');
    expect((await words()).warnings.join()).toContain('body.doorRow');
    vi.stubEnv('VERCEL', '1');
    await expect(words()).rejects.toThrow('body.doorRow');
    vi.stubEnv('VERCEL', undefined);
    vi.stubEnv('WORDS_ENGLISH_FALLBACK', '1');
    await expect(words()).rejects.toThrow('body.doorRow');
  });
});

describe('a heading or a button', () => {
  test('missing in one language stops even the type check and the way round; while writing it is an error on the screen', async () => {
    change('content/pages/home/hi.yaml', /^ {2}headline:.*\n/m, '');
    vi.stubEnv('VERCEL', undefined);
    vi.stubEnv('WORDS_ENGLISH_FALLBACK', 'local-proof');
    await expect(words()).rejects.toThrow('home (hi): headings or buttons missing: hero.headline');
    process.argv.push('check');
    try { await expect(words()).rejects.toThrow('hero.headline'); } finally { process.argv.pop(); }
    expect((await words({ watcher })).errors.join()).toContain('hero.headline');
  });
  test('missing in English too', async () => {
    for (const lang of ['en', 'hinglish', 'hi']) change(`content/pages/home/${lang}.yaml`, /^ {2}headline:.*\n/m, '');
    await expect(words()).rejects.toThrow('home (en): required key missing: hero.headline');
  });
});

describe('a line under a heading', () => {
  const add = () => { for (const lang of ['en', 'hinglish', 'hi']) change(`content/pages/home/${lang}.yaml`, /^body:\n/m, 'body:\n  lead: "Tell us where it hurts."\n'); };
  test('stops the build, and the build for this computer', async () => {
    add();
    await expect(words()).rejects.toThrow(/A heading stands alone[\s\S]*home: body\.lead/);
    vi.stubEnv('VERCEL', undefined);
    vi.stubEnv('WORDS_ENGLISH_FALLBACK', 'local-proof');
    await expect(words()).rejects.toThrow('home: body.lead');
  });
  test('is an error on the screen while writing, a warning in the type check', async () => {
    add();
    expect((await words({ watcher })).errors.join()).toContain('home: body.lead');
    process.argv.push('check');
    try { expect((await words()).warnings.join()).toContain('home: body.lead'); } finally { process.argv.pop(); }
  });
});

test('a word that English no longer has is said, and stops nothing', async () => {
  change('content/pages/home/hi.yaml', /^body:\n/m, 'body:\n  oldLine: "पुरानी बात"\n');
  expect((await words()).warnings).toEqual(['home (hi): keys not in English: body.oldLine']);
});
test('a file named after no language of the site stops the build', async () => {
  writeFileSync(file('content/pages/home/hindi.yaml'), 'a: b\n');
  await expect(words()).rejects.toThrow('src/content/pages/home/hindi.yaml: the file name must be en, hinglish or hi.');
});

describe('a data file', () => {
  test('of the wrong shape stops the build, with its name and the place; while writing it is an error on the screen', async () => {
    change('data/practice.yaml', /fee: \d+/, 'fee: "seven hundred"');
    await expect(data()).rejects.toThrow(/src\/data\/practice\.yaml does not match its shape:[\s\S]*fee/);
    expect((await data({ watcher })).errors.join()).toContain('practice.yaml');
  });
  test.each(['practice', 'switches', 'care'])('%s.yaml has to be there', async (id) => {
    rmSync(file(`data/${id}.yaml`));
    await expect(data()).rejects.toThrow(`src/data/${id}.yaml is missing.`);
  });
  test('of a new kind is let through', async () => {
    writeFileSync(file('data/extra.yaml'), 'a: 1\n');
    expect((await data()).entries.has('extra')).toBe(true);
  });
});
