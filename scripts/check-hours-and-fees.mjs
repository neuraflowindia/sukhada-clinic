/* check-hours-and-fees.mjs — the hours and the fees stand twice: the pages print src/data/practice.yaml, a booking follows
   the booking system's settings (appointment-settings/). This fails when the two differ, and names each line.
   Run from the website folder:  node scripts/check-hours-and-fees.mjs   (exits with code 1 if anything differs)
   Another folder in the same shape (a trial copy) can be given:  node scripts/check-hours-and-fees.mjs <folder>
   What it compares: the doctors; each doctor's hours on each weekday; the fee at the clinic and by video.
   What it cannot see: a change made in the control room stands only in the booking system's database until it is written
   into appointment-settings/ too; days off are kept there alone. */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = process.argv[2] ? resolve(process.argv[2]) : join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const doctors = parse(read('src/data/practice.yaml')).doctors;
const settings = JSON.parse(read('appointment-settings/business-settings.json'));
const profiles = JSON.parse(read('appointment-settings/provider-profiles.json'));

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const wrong = [];
let compared = 0;
const same = (what, site, booking) => {
  compared += 1;
  if (site !== booking) wrong.push(`${what}: the website says ${site}, the booking settings say ${booking}`);
};

const list = (names) => [...names].sort().join(', ');
const active = settings.providers.filter((p) => p.status === 'active').map((p) => p.id);
same('doctors', list(Object.keys(doctors)), list(active));
same('doctors with hours', list(Object.keys(doctors)), list(Object.keys(profiles)));

/** the hours of one weekday (0 = Sunday), as one line */
const line = (sessions) => sessions.sort().join(' and ') || 'no hours';
for (const [role, d] of Object.entries(doctors)) {
  for (const [day, name] of DAYS.entries()) {
    const site = d.sessions.filter((s) => s.days.includes(day)).map((s) => `${s.from}-${s.to}`);
    /* the booking system counts the week from Monday */
    const booking = (profiles[role]?.hours ?? []).filter((h) => (h.weekday + 1) % 7 === day).map((h) => `${h.start}-${h.end}`);
    same(`${role}, ${name}`, line(site), line(booking));
  }
  for (const [kind, what, fee] of [['clinic', 'fee at the clinic', d.fee], ['video', 'fee for a video visit', d.videoFee]]) {
    const service = settings.services.find((s) => s.id === `${role}-${kind}` && s.enabled);
    same(`${role}, ${what}`, `₹${fee}`, service ? `₹${service.pricing.amount_paise / 100}` : 'no such visit');
  }
}

for (const w of wrong) console.log(`  FAIL ${w}`);
console.log(wrong.length ? `Hours and fees: ${wrong.length} of ${compared} lines differ. Change both copies together.` : `Hours and fees: all ${compared} lines agree.`);
process.exit(wrong.length ? 1 : 0);
