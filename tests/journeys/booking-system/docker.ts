/* Runs once, before the journeys: the bookings need Docker for their throwaway database. Without it they are not run, and it is said here. */
import { spawnSync } from 'node:child_process';

export default function askDocker(): void {
  if (spawnSync('docker', ['info'], { stdio: 'ignore', timeout: 30_000 }).status === 0) return;
  process.env.JOURNEYS_WITHOUT_DOCKER = 'yes';
  console.log('Not run: the real bookings (booking.spec.ts, my-booking.spec.ts). They need Docker, and it does not answer on this computer.');
}
