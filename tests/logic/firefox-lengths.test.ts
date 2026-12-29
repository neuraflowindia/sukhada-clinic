/* Two lengths that Firefox reads in its own way. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(astro|css|tsx?)$/.test(f));

/* a length worked out in a style's calc() for a stroke counts only with its unit: a bare number is dropped, and the line that
   should draw itself stands finished or never comes */
test('every worked-out stroke length has its unit', () => {
  const bare = files.flatMap((f) => [...readFileSync(join('src', f), 'utf8').matchAll(/stroke-dash(?:offset|array):\s*[^;}]*calc\([^;}]*/g)]
    .filter((m) => !/\dpx|%/.test(m[0])).map((m) => `${f}: ${m[0]}`));
  expect(files.length).toBeGreaterThan(100);
  expect(bare).toEqual([]);
});

/* a scene is measured in one of its picture's pixels, a fraction of the screen's: inside a clamp() such fractions are rounded by up
   to 2%, and the scene comes out smaller. In thousandths, divided afterwards, they are not */
test('the measure of a scene is never a clamp() of fractions of a pixel', () => {
  const measures = files.flatMap((f) => [...readFileSync(join('src', f), 'utf8').matchAll(/--[us]:[^;]*clamp\([^;]*/g)].map((m) => `${f}: ${m[0]}`));
  expect(measures.filter((m) => /\d *px/.test(m)).length).toBeGreaterThan(2);
  expect(measures.filter((m) => /clamp\(0?\.\d+px/.test(m))).toEqual([]);
});
