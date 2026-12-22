/* The website's own check scripts (scripts/check-*.mjs), each run as it is run by hand:  node scripts/check-<name>.mjs
   A new script of that name joins by itself. One that finds something wrong ends with code 1 and says what: that is what
   fails here. */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

const scripts = readdirSync('scripts').filter((f) => /^check-.*\.mjs$/.test(f));

test('the check scripts are there', () => expect(scripts.length).toBeGreaterThanOrEqual(8));
test.each(scripts)('scripts/%s', { timeout: 120_000 }, (name) => {
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', `scripts/${name}`], { encoding: 'utf8', timeout: 110_000 });
  if (r.status !== 0) expect.fail(`node scripts/${name}\n\n${r.stdout}${r.stderr}${r.error ?? ''}`);
});
