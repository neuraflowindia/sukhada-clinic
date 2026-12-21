/* daylight.ts — where the sun stands over the clinic, for Timings' one light layer (chunk 06 plan §5, "Light"). Shared by
   the server (the first drawing) and the browser (once a minute, through scripts/clock-hook.ts).
   Sunrise and sunset are worked out for the clinic's latitude and the day of the year (within a few minutes, which a
   soft band of light never shows), so a December evening session is already in moonlight and a June one is not.
   The values are CSS custom properties, all plain numbers:
     --sun-x      where the band stands across the section, 0 left (east, morning) → 1 right (west, evening); it never
                  reaches the heading's corner
     --sun-tilt   how it leans, in degrees: falling inwards from the morning side, upright at noon, from the evening side after
     --sun-warm   0–1, the warm light (strongest while the sun is low)
     --sun-clear  0–1, the clear light (strongest at noon)
     --sun-moon   0–1, the cool moon glow (at night) */
import { india } from '../../lib/clock.ts';

const RAD = Math.PI / 180;
/** Lucknow: its latitude, and local noon by the India clock (longitude 81° against the clock's 82.5°) */
const LATITUDE = 26.85;
const NOON = 12 * 60 + 6;
/** minutes the night takes to give way to the day, and back */
const TWILIGHT = 40;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

export function daylight(now: Date): string {
  const { wall, minutes } = india(now);
  const day = (Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) - Date.UTC(wall.getUTCFullYear(), 0, 1)) / 86_400_000;
  const declination = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const half = (Math.acos(-Math.tan(LATITUDE * RAD) * Math.tan(declination * RAD)) / RAD) * 4;
  /** the day's course: 0 at sunrise, 1 at sunset */
  const course = (minutes - (NOON - half)) / (2 * half);
  const height = Math.sin(Math.PI * clamp01(course));
  const up = clamp01((half + TWILIGHT / 2 - Math.abs(minutes - NOON)) / TWILIGHT);
  const low = 1 - clamp01(height / 0.75);
  const at = up > 0 ? clamp01(course) : 0.78;
  const values = {
    x: 0.34 + 0.54 * at,
    tilt: up > 0 ? 20 - 40 * clamp01(course) : -12,
    warm: up * low,
    clear: up * (1 - low),
    moon: 1 - up,
  };
  return Object.entries(values).map(([k, v]) => `--sun-${k}:${v.toFixed(3)}`).join(';');
}
