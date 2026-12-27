/* The website has no sign-in, admin or dashboard page. Every address that is or was one is a wrong address like any other:
   no rule of the hosting (vercel.json) takes it, and the website's own map answers it with the not-found page (404). */
import { readFileSync } from 'node:fs';
import { beforeAll, expect, test } from 'vitest';
import { resolve } from '../../src/lib/routes.ts';
import type { SiteState } from '../../src/lib/site-state.ts';
import { siteAt } from './helpers.ts';

const SIGN_IN = ['/admin', '/admin/x', '/admin/x/y', '/admin.html', '/studio', '/studio/calendar', '/enquiries-studio', '/company', '/company/x',
  '/company/booking-control', '/company/booking-support', '/dashboard', '/login', '/staff'];

interface Rule { source: string; destination: string }
const hosting = JSON.parse(readFileSync('vercel.json', 'utf8')) as { rewrites?: Rule[]; redirects?: Rule[]; routes?: unknown };
const rules = [...(hosting.rewrites ?? []), ...(hosting.redirects ?? [])];
/** A source as Vercel reads it: "/:name*" is nothing or anything beneath, ":name" one part of an address. */
const matches = (source: string, path: string): boolean =>
  new RegExp(`^(?:${source.replace(/\/:\w+\*/g, '(?:/.*)?').replace(/:\w+/g, '[^/]+')})$`, 'i').test(path);
const taking = (path: string): string[] => rules.filter((r) => matches(r.source, path)).map((r) => r.destination);

let site: SiteState;
beforeAll(async () => { site = await siteAt('/'); });

test.each(SIGN_IN)('%s is a page the website does not have', (path) => {
  for (const spelling of [path, `${path}/`, path.toUpperCase()]) expect(taking(spelling), spelling).toEqual([]);
  let r = resolve(path, site, site.switches, { dev: false });
  // "/admin.html" is first tidied to "/admin", as every address is
  if (r.kind === 'redirect') r = resolve(r.to, site, site.switches, { dev: false });
  expect(r).toMatchObject({ kind: 'notFound', reason: { kind: 'unknown' } });
});

test('the hosting has only rules that are read here, and they are read rightly', () => {
  expect(hosting.routes).toBeUndefined();
  for (const source of ['/admin', '/admin/:path*', '/:path*', '/(.*)']) expect(matches(source, '/admin'), source).toBe(true);
});

test('what stays: the Google permission page (from a private link) and the booking system’s own addresses', () => {
  for (const path of ['/company/google-repair', '/api', '/api/health']) expect(taking(path), path).toEqual(['/api/index.py']);
  for (const path of ['/api/public-read', '/api/openings']) expect(taking(path), path).toEqual([]);
});
