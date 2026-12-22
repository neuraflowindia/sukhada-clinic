/* check-headers.mjs — no page or answer can be shown inside another website, and every answer carries the
   basic safety headers (the AR-3 break-in attempt, finding L-2).
   Run from the website folder:  node scripts/check-headers.mjs        Exits with code 1 if any check fails. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const expected = {
    'x-frame-options': 'DENY',
    'content-security-policy': "frame-ancestors 'none'",
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), usb=(), browsing-topics=()',
};
let failures = 0;
const rules = (JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers ?? []).filter((r) => r.source === '/(.*)');
if (rules.length !== 1) {
    failures++;
    console.log(`  FAIL vercel.json has ${rules.length} header rules for every address (expected 1)`);
}
const sent = Object.fromEntries((rules[0]?.headers ?? []).map(({ key, value }) => [key.toLowerCase(), value]));
for (const [key, value] of Object.entries(expected)) {
    const ok = sent[key] === value;
    if (!ok) failures++;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${key}: ${sent[key] ?? '(missing)'}`);
}
console.log(failures ? `${failures} check(s) failed` : 'Headers: all checks passed');
process.exitCode = failures ? 1 : 0;
