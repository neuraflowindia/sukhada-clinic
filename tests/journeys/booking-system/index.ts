/* Real bookings on a private copy of the booking system (system.py). Each worker that needs one starts its own, with a front
   that serves the website and `/api/` from one address, as the live website does, and removes both when it is done. */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { createServer, request, type RequestListener, type Server } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base } from '../visitor.ts';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '../../..');
/** The one address the booking system answers to. */
const LIVE = new URL((JSON.parse(readFileSync(join(site, 'appointment-settings/project.json'), 'utf8')) as { origin: string }).origin);

/* ---------- Python with the booking system's own packages ---------- */
const NEEDS = 'import fastapi, uvicorn, psycopg, phonenumbers, google.auth, jwt, svix';
const has = (python: string): boolean => spawnSync(python, ['-c', NEEDS], { stdio: 'ignore' }).status === 0;
function python(): string {
  const own = join(site, 'node_modules/.cache/journeys-python');
  const found = [process.env.BOOKING_PYTHON, join(own, 'bin/python'), 'python3'].find((p) => p && has(p));
  if (found) return found;
  /* made beside its place and then renamed, so two workers never use a half-made one */
  const making = `${own}-${process.pid}`;
  mkdirSync(dirname(own), { recursive: true });
  for (const [program, args] of [['python3', ['-m', 'venv', making]], [join(making, 'bin/python'), ['-m', 'pip', 'install', '--quiet', '-r', join(site, 'requirements.txt')]]] as const) {
    const done = spawnSync(program, args, { encoding: 'utf8' });
    if (done.status !== 0) throw new Error(`Python for the booking system: ${done.stderr || done.error}`);
  }
  if (existsSync(own)) rmSync(making, { recursive: true }); else renameSync(making, own);
  return join(own, 'bin/python');
}

/* ---------- the system and its front ---------- */
function startSystem(port: number): Promise<ChildProcess> {
  const system = spawn(python(), [join(here, 'system.py'), '--port', String(port), '--name', `clinic-journeys-${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((done, failed) => {
    let said = '';
    system.stderr.on('data', (d: Buffer) => { said = (said + d).slice(-3000); });
    system.stdout.on('data', (d: Buffer) => { if (String(d).includes('ready')) done(system); });
    system.on('exit', (code) => failed(new Error(`the booking system stopped (${code}): ${said}`)));
  });
}

/** A certificate for this computer alone, made for one run and kept nowhere. */
function certificate(): { key: Buffer; cert: Buffer } {
  const folder = mkdtempSync(join(tmpdir(), 'journeys-'));
  const [key, cert] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
  const made = spawnSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2',
    '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', key, '-out', cert], { encoding: 'utf8' });
  try {
    if (made.status !== 0) throw new Error(`a certificate for the front: ${made.stderr || made.error}`);
    return { key: readFileSync(key), cert: readFileSync(cert) };
  } finally { rmSync(folder, { recursive: true }); }
}

function startFront(port: number, website: URL, engine: number, secure: boolean): Promise<Server> {
  const pass: RequestListener = (asked, answer) => {
    const api = asked.url!.startsWith('/api/');
    const headers = { ...asked.headers };
    if (api) {
      headers.host = LIVE.host;
      if (headers.origin) headers.origin = LIVE.origin;
      if (headers.referer) headers.referer = `${LIVE.origin}/`;
    }
    const to = request({ host: '127.0.0.1', port: api ? engine : website.port, path: asked.url, method: asked.method, headers }, (got) => {
      answer.writeHead(got.statusCode!, got.headers);
      got.pipe(answer);
    });
    to.on('error', () => answer.destroy());
    asked.pipe(to);
  };
  const front = secure ? createSecureServer(certificate(), pass) : createServer(pass);
  return new Promise((done, failed) => { front.on('error', failed); front.listen(port, 'localhost', () => done(front)); });
}

/* ---------- what happens on the clinic's side ---------- */
export interface Visit { full_name: string; booker_name: string | null; age_years: number; phone: string; email: string | null; language: string; service_id: string; starts_at: string; notes?: string | null; state: string; [more: string]: unknown }
export class Clinic {
  constructor(private port: number) {}
  private async do<T>(action: string, wanted: object = {}): Promise<T> {
    const r = await fetch(`http://127.0.0.1:${this.port}/clinic/${action}`, { method: 'POST', headers: { host: LIVE.host }, body: JSON.stringify(wanted) });
    const said = await r.json() as T;
    if (!r.ok) throw new Error(`clinic ${action}: ${JSON.stringify(said)}`);
    return said;
  }
  /** An empty book, open; with email, video visits and a code to the patient's phone only when a journey asks for them. */
  begin(wanted: { email?: boolean; video?: boolean; phoneCode?: boolean } = {}): Promise<unknown> { return this.do('begin', wanted); }
  /** Online booking on or off. */
  open(open: boolean): Promise<unknown> { return this.do('open', { open }); }
  /** A doctor away from today + `from` to today + `to`, both days included. */
  leave(doctor: string, from: number, to: number): Promise<unknown> { return this.do('leave', { doctor, from, to }); }
  /** What the booking system keeps of a visit. */
  visit(number: string): Promise<Visit | null> { return this.do('visit', { number }); }
  cancel(number: string): Promise<unknown> { return this.do('cancel', { number }); }
  move(number: string, to: string): Promise<unknown> { return this.do('move', { number, to }); }
  async visits(): Promise<number> { return (await this.do<{ visits: number }>('count')).visits; }
  /** What stands in the patient's inbox: the last code, and the key in the confirmation's private link. */
  async code(): Promise<string> { return (await this.do<{ code: string }>('code')).code; }
  /** So many seconds pass for the last code. */
  later(seconds: number): Promise<unknown> { return this.do('codeAge', { seconds }); }
  async linkKey(number: string): Promise<string> { return (await this.do<{ key: string }>('link', { number })).key; }
}

/* ---------- for the journeys ---------- */
export const test = base.extend<{ clinic: Clinic }, { system: { address: string; clinic: Clinic } | null }>({
  system: [async ({ browserName }, use, { parallelIndex, project }) => {
    if (process.env.JOURNEYS_WITHOUT_DOCKER) { await use(null); return; }
    const website = new URL(project.use.baseURL!);
    const port = Number(website.port) + 2 + 2 * parallelIndex;
    const system = await startSystem(port);
    /* the booking session's cookie is for secure pages only; Chrome and Firefox take this computer for secure, Safari does not */
    const secure = browserName === 'webkit';
    const front = await startFront(port + 1, website, port, secure);
    await use({ address: `${secure ? 'https' : 'http'}://localhost:${port + 1}`, clinic: new Clinic(port) });
    front.closeAllConnections();
    front.close();
    system.removeAllListeners('exit');
    await new Promise((gone) => { system.on('exit', gone); system.kill('SIGTERM'); });
  }, { scope: 'worker', timeout: 5 * 60_000 }],

  baseURL: async ({ system, baseURL }, use) => { await use(system?.address ?? baseURL); },

  /** The clinic behind this journey, with an empty book. */
  clinic: async ({ system, context, watched }, use) => {
    test.skip(!system, 'Not run: Docker does not answer on this computer.');
    /* the "is this a person" check belongs to another company; here it always says yes */
    watched.expect(/^https:\/\/challenges\.cloudflare\.com\//);
    await context.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: `
      { let n = 0, say; const pass = () => setTimeout(() => say('person-' + ++n), 100);
        window.turnstile = { render(_box, o) { say = o.callback; pass(); return 'w'; }, reset: pass, remove() {} }; }` }));
    await system!.clinic.begin();
    await use(system!.clinic);
  },
});
export { expect } from '../visitor.ts';
