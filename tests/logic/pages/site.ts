/* The whole website, drawn for these tests by server.mjs. Switches are turned the way the review panel does it, through its
   cookie. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { DEV_COOKIE, serializeOverrides, type DevOverrides } from '../../../src/lib/dev-overrides.ts';

export interface Page { path: string; status: number; html: string; location: string | null; headers: Headers }

let base = '';
/** Starts the server; gives back what stops it. */
export async function start(env: Record<string, string> = {}): Promise<() => Promise<void>> {
  const server = spawn(process.execPath, ['tests/logic/pages/server.mjs'], {
    env: { ...process.env, VITEST: undefined, NODE_ENV: 'development', ASTRO_TELEMETRY_DISABLED: '1', ASTRO_DISABLE_UPDATE_CHECK: 'true', ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let said = '';
  const port = await new Promise<string>((ready, failed) => {
    const hear = (part: Buffer) => { said += part; const m = /^port (\d+)$/m.exec(said); if (m) ready(m[1]!); };
    server.stdout.on('data', hear);
    server.stderr.on('data', hear);
    server.on('exit', () => failed(new Error(`The website's server did not start:\n${said}`)));
  });
  base = `http://127.0.0.1:${port}`;
  return async () => { const gone = once(server, 'exit'); server.stdin.end(); await gone; };
}

export async function get(path: string, overrides: DevOverrides = {}): Promise<Page> {
  const r = await fetch(base + path, { redirect: 'manual', headers: { cookie: `${DEV_COOKIE}=${serializeOverrides(overrides)}` } });
  return { path, status: r.status, html: await r.text(), location: r.headers.get('location'), headers: r.headers };
}

/** One state of the site; each page is asked for once. */
export function state(overrides: DevOverrides = {}) {
  const seen = new Map<string, Promise<Page>>();
  return (path: string): Promise<Page> => {
    if (!seen.has(path)) seen.set(path, get(path, overrides));
    return seen.get(path)!;
  };
}

const signs: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#34': '"', '#38': '&', '#39': "'", nbsp: ' ', '#160': ' ' };
export const decode = (text: string): string => text.replace(/&(amp|lt|gt|quot|nbsp|#\d+);/g, (all, s: string) => signs[s] ?? all).replace(/\u00a0/g, ' ').replace(/\u2060/g, '');
/** The page without its scripts, styles and the notes the development server adds. */
export const markup = (html: string): string => decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/ data-astro-source-\w+="[^"]*"/g, ''));
/** What stands on it for a reader, what a screen reader is told besides, and what a search engine or a link preview shows. */
export const words = (html: string): string => {
  const m = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, '');
  const said = [...m.matchAll(/ (?:aria-label|alt|title|placeholder)="([^"]*)"|<meta (?:name|property)="(?:og:)?(?:title|description)" content="([^"]*)"/g)].map((x) => x[1] ?? x[2]).join(' · ');
  return decode(`${m.replace(/<[^>]+>/g, ' ')} · ${said}`).replace(/\s+/g, ' ');
};
export const links = (html: string): string[] => [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => decode(m[1]!));
