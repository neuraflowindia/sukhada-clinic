/* The project folder can be moved or renamed (rule 9.7): no file kept in git says where on a computer it stands. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

/* put together from parts, so that this file does not find itself */
const LINUX = ['', 'home', ''].join('/'), MAC = ['', 'Users', ''].join('/'), DRIVE = ['', 'mnt', ''].join('/');
const HOMES = [`${LINUX}\\w[\\w.-]`, `${MAC}\\w[\\w.-]`, `${DRIVE}[a-z]/`, '[A-Za-z]:\\\\' + '(?=[A-Za-z])'];
const FULL = new RegExp(`(?<![\\w.])(?:${HOMES.join('|')})`);
const BINARY = /\.(avif|gif|ico|jpe?g|mp4|otf|pdf|png|ttf|webm|webp|woff2?)$/i;

/** the website's own files in git, new ones that are not ignored too; the booking system is sealed and has its own checks */
function files(): string[] {
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '.'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`git could not list the files: ${r.stderr}`);
  return [...new Set(r.stdout.split('\0'))].filter((f) => f && !f.startsWith('appointment-system/') && !f.includes('node_modules/') && !BINARY.test(f));
}

test('finds one where there is one', () => {
  for (const p of [`${LINUX}me/site`, `file://${MAC}me`, `D:${'\\'}Work`, `${DRIVE}d/Work`]) expect(FULL.test(`x = "${p}"`), p).toBe(true);
  for (const p of [`https://a.in${LINUX}x`, 'pages/home/en.yaml', LINUX.slice(0, -1), 'say:\\n', `(${LINUX}i)`]) expect(FULL.test(`"${p}"`), p).toBe(false);
});

test('no file holds the full place of a folder', () => {
  const all = files(), found: string[] = [];
  expect(all.length).toBeGreaterThan(300);
  for (const f of all) {
    let text: string;
    try { text = readFileSync(f, 'utf8'); } catch { continue; } // deleted, not yet in git
    text.split('\n').forEach((line, i) => { if (FULL.test(line)) found.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`); });
  }
  expect(found).toEqual([]);
});
