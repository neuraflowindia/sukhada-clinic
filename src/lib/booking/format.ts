/* format.ts — how a booking reads: its day, its clock, its fee, its number. India time always, whatever the phone says;
   the site's own words for days and months (lib/clock.ts). */
import { formatDate, formatDayMonth, formatTime, india, weekdayShort } from '../clock.ts';
import type { Lang } from '../types.ts';

export const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{([\w.-]+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));

export const dayOf = (iso: string | number): string => india(new Date(iso)).dateKey;
export const minutesOf = (iso: string): number => india(new Date(iso)).minutes;

export function addDays(dateKey: string, n: number): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** 0 = Sunday */
export function weekday(dateKey: string): number {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "Today, 22 December" · "Tomorrow, 23 December" · "Thursday 24 December" */
export function dayTitle(dateKey: string, today: string, lang: Lang, w: Record<string, string>): string {
  if (dateKey === today) return fill(w['time.today'] ?? '', { date: formatDayMonth(dateKey, lang) });
  if (dateKey === addDays(today, 1)) return fill(w['time.tomorrow'] ?? '', { date: formatDayMonth(dateKey, lang) });
  return formatDate(dateKey, lang);
}

/** "6:20 pm" · Hindi "शाम 6:20 बजे" */
export const clock = (iso: string, lang: Lang): string => formatTime(minutesOf(iso), lang);

/** "6:20": a key under "Evening" needs no more */
export function clockAlone(minutes: number): string {
  const h = Math.floor(minutes / 60) % 12;
  return `${h === 0 ? 12 : h}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "Today", "Tomorrow" without the date behind them. */
export const bareDay = (key: 'time.today' | 'time.tomorrow', w: Record<string, string>): string => fill(w[key] ?? '', { date: '' }).replace(/[,\s]+$/, '');
/** "Today, 6:20 pm" · "Thu 24 December, 9:30 am" */
export function nextFree(iso: string, today: string, lang: Lang, w: Record<string, string>): string {
  const day = dayOf(iso);
  const name = day === today ? bareDay('time.today', w) : day === addDays(today, 1) ? bareDay('time.tomorrow', w) : `${weekdayShort(weekday(day), lang)} ${formatDayMonth(day, lang)}`;
  return `${name}, ${clock(iso, lang).replace(/ /g, '\u00A0')}`;
}

/** paise → "₹1,000" (Indian grouping) */
export function rupees(paise: number): string {
  const s = String(Math.round(paise / 100));
  if (s.length <= 3) return `₹${s}`;
  return `₹${s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${s.slice(-3)}`;
}

/** "4821 0573" */
export const bookingNumber = (n: string): string => `${n.slice(0, 4)}\u00A0${n.slice(4)}`;

/** What a person types or pastes ("+91 98390 10047", "098390-10047") → ten digits, or what is there */
export function tenDigits(typed: string): string {
  let d = typed.replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  return d;
}
export const isMobile = (typed: string): boolean => /^[6-9]\d{9}$/.test(tenDigits(typed));
/** how the booking system keeps it */
export const international = (typed: string): string => `+91${tenDigits(typed)}`;
/** "98390 10047" */
export const showMobile = (typed: string): string => (isMobile(typed) ? `${tenDigits(typed).slice(0, 5)} ${tenDigits(typed).slice(5)}` : typed);
