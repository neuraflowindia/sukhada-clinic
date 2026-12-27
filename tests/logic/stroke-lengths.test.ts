/* Firefox takes a length worked out in a style's calc() for a stroke only with its unit: a bare number is dropped there, and the
   line that should draw itself stands finished or never comes. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(astro|css|tsx?)$/.test(f));

test('every worked-out stroke length has its unit', () => {
  const bare = files.flatMap((f) => [...readFileSync(join('src', f), 'utf8').matchAll(/stroke-dash(?:offset|array):\s*[^;}]*calc\([^;}]*/g)]
    .filter((m) => !/\dpx|%/.test(m[0])).map((m) => `${f}: ${m[0]}`));
  expect(files.length).toBeGreaterThan(100);
  expect(bare).toEqual([]);
});
