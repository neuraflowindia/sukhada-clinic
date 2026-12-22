/* Astro's own server for tests/logic/pages, on a free port of this computer only; site.ts starts and stops it. A process of its
   own, because Astro draws no page inside Vitest. It ends with the tests, whatever becomes of them: its input closes. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dev } from 'astro';

/* a store of its own: another server on this computer keeps its own */
const cacheDir = mkdtempSync(join(tmpdir(), 'pages-'));
const server = await dev({
  logLevel: 'error', server: { port: 0, host: '127.0.0.1' },
  vite: { cacheDir, server: { hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } },
});
process.on('exit', () => rmSync(cacheDir, { recursive: true, force: true }));
process.stdout.write(`port ${server.address.port}\n`);
process.stdin.resume().on('end', async () => {
  await server.stop();
  process.exit(0);
});
