import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parse } from 'yaml';
import { fallbackSrc, pictureSet, plateFiles, sharePicture, srcset, type PlateDef } from '../../../src/components/art/plates';
import { ICONS, iconHref } from '../../../src/components/ui/icons';
import type { SiteState } from '../../../src/lib/site-state';

const file = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const { plates } = parse(file('src/data/plates.yaml')) as { plates: PlateDef[] };
const site = { plates: { plates } } as unknown as SiteState;

describe.each(plates.map((p) => [p.key, p] as const))('the plate "%s"', (key, def) => {
  test('has its picture, its lines and its outline, in one shape', () => {
    const f = plateFiles(site, key);
    expect(f.picture.w / f.picture.h).toBeCloseTo(def.size.w / def.size.h, 1);
    expect(f.paths.length).toBeGreaterThan(0);
    expect(f.silhouetteUrl).toBeTruthy();
    expect(f.shadowUrl === null || f.shadowUrl.startsWith('/img/')).toBe(true);
  });
  test('is described in all three languages', () => {
    for (const lang of ['en', 'hinglish', 'hi'] as const) expect(def.alt[lang]?.length).toBeGreaterThan(5);
  });
  test('lights only places that lie on it', () => {
    for (const [x, y, w, h] of Object.values(def.regions ?? {}).flat()) { expect(Math.min(x, y, w, h)).toBeGreaterThanOrEqual(0); expect(Math.max(x, y)).toBeLessThanOrEqual(100); }
  });
});

test('a plate or a picture that does not exist stops the build with its name', () => {
  expect(() => plateFiles(site, 'spleen')).toThrow('spleen');
  expect(() => pictureSet('plates', 'spleen')).toThrow('spleen');
  expect(() => pictureSet('nowhere', 'heart')).toThrow('heart');
  const broken = (change: Partial<PlateDef>): SiteState => ({ plates: { plates: [{ ...plates[0]!, ...change }] } }) as unknown as SiteState;
  expect(() => plateFiles(broken({ lines: 'none.svg' }), plates[0]!.key)).toThrow('none.svg');
  expect(() => plateFiles(broken({ silhouette: 'none.svg' }), plates[0]!.key)).toThrow('none.svg');
  expect(() => plateFiles({ plates: {} } as unknown as SiteState, 'heart')).toThrow('plates.yaml');
});

test('a browser is offered every width, and the middle one where it cannot choose', () => {
  const heart = pictureSet('plates', 'heart');
  expect(srcset(heart, 'avif').split(', ')).toHaveLength(heart.widths.length);
  expect(srcset(heart, 'webp')).toMatch(/^\/img\/plates\/heart\.\w+\.128\.webp 128w, /);
  expect(fallbackSrc(heart)).toBe(heart.webp['512']);
});

test('every article has a picture for a shared link', () => {
  const { articles } = parse(file('src/data/articles.yaml')) as { articles: { picture?: string; slug: string }[] };
  for (const a of articles) if (a.picture) expect(sharePicture(a.picture), a.slug).toMatch(/\.jpg$/);
  expect(sharePicture('nothing')).toBeUndefined();
});

test('every icon a page can ask for is in the sprite', () => {
  const sprite = file('src/assets/icons/sprite.svg');
  for (const name of ICONS) expect(sprite, name).toContain(`id="i-${name}"`);
  expect(iconHref('phone')).toMatch(/sprite.*#i-phone$/);
});
