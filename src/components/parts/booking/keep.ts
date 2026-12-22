/* keep.ts — taking the slip along: into the calendar, onto WhatsApp, onto paper.
   A calendar and a chat are often seen by others: the calendar entry says "Clinic visit" or "Video visit", never the doctor; the WhatsApp
   message is the visitor's own to send, to whom they choose. */
import { formatDate } from '../../../lib/clock.ts';
import { bookingNumber, clock, dayOf } from '../../../lib/booking/format.ts';
import type { Receipt } from '../../../lib/booking/engine.ts';
import type { BookingData } from './types.ts';

const stamp = (iso: string): string => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
const text = (s: string): string => s.replace(/[\u2060]/g, '').replace(/\u00A0/g, ' ');
const ics = (s: string): string => text(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');

const isVideo = (r: Receipt): boolean => r.meeting_mode !== 'in_person';
const titleFor = (r: Receipt, data: BookingData): string => data.w[isVideo(r) ? 'booked.calendarVideo' : 'booked.calendarTitle'] ?? '';

/** Nowhere to go for a video visit: the clinic's name stands with the booking number instead. */
const where = (r: Receipt, data: BookingData): string => isVideo(r) ? '' : r.location ? `${data.clinic.name}, ${data.clinic.address}` : data.clinic.name;
const about = (r: Receipt, data: BookingData): string => `${isVideo(r) ? `${data.clinic.name}, ` : ''}${data.w['slip.number']} ${bookingNumber(r.booking_number)}`;

function icsFile(r: Receipt, data: BookingData): string {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clinic visit//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${r.request_id}`, `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(r.starts_at)}`, `DTEND:${stamp(r.ends_at)}`,
    `SUMMARY:${ics(titleFor(r, data))}`, ...(isVideo(r) ? [] : [`LOCATION:${ics(where(r, data))}`]), `DESCRIPTION:${ics(about(r, data))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${ics(titleFor(r, data))}`, 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

/** One tap: Apple devices open their own calendar with the file; everywhere else Google Calendar opens, filled in. */
export function calendarLink(r: Receipt, data: BookingData): { href: string; newTab: boolean; onClick?: (e: MouseEvent) => void } {
  if (/iPhone|iPad|Macintosh/.test(navigator.userAgent)) {
    return {
      href: '#', newTab: false,
      onClick: (e) => {
        e.preventDefault();
        const url = URL.createObjectURL(new Blob([icsFile(r, data)], { type: 'text/calendar;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'clinic-visit.ics' });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
    };
  }
  const q = new URLSearchParams({
    action: 'TEMPLATE', text: text(titleFor(r, data)), dates: `${stamp(r.starts_at)}/${stamp(r.ends_at)}`,
    details: text(about(r, data)), ...(isVideo(r) ? {} : { location: text(where(r, data)) }),
  });
  return { href: `https://calendar.google.com/calendar/render?${q}`, newTab: true };
}

/** WhatsApp with the visit written out and no number: the visitor picks who gets it. */
export function shareLink(r: Receipt, data: BookingData, doctor: string): string {
  const lines = [
    data.w[isVideo(r) ? 'booked.shareVideo' : 'booked.shareText'] ?? '', doctor, `${formatDate(dayOf(r.starts_at), data.lang)}, ${clock(r.starts_at, data.lang)}`,
    ...(r.location ? [`${data.clinic.name}, ${data.clinic.address}`, r.location.maps_url] : []),
    `${data.w['slip.number']}: ${bookingNumber(r.booking_number)}`,
  ];
  return `https://wa.me/?text=${encodeURIComponent(text(lines.join('\n')))}`;
}

/** The slip alone on paper, whatever stands on the screen: a copy at the end of the page that only a printer shows (print.css). */
export function printSlip(root: HTMLElement, data: BookingData): void {
  const slip = root.closest('.bk-steps, .my-visit')?.querySelector<HTMLElement>('.sl');
  if (!slip) return;
  document.querySelector('.bk-paper')?.remove();
  const paper = document.createElement('div');
  paper.className = 'bk-paper';
  const head = document.createElement('p');
  head.className = 'bk-paper-h';
  head.textContent = data.clinic.name;
  const copy = slip.cloneNode(true) as HTMLElement;
  copy.classList.add('is-still');
  copy.querySelectorAll('button').forEach((b) => b.remove());
  const foot = document.createElement('p');
  foot.textContent = [...(slip.dataset.video ? [data.w['booked.videoReady']] : [data.w['booked.bring'], data.w['booked.early']]), data.phone?.label].filter(Boolean).join(' ');
  paper.append(head, copy, foot);
  document.body.append(paper);
  addEventListener('afterprint', () => paper.remove(), { once: true });
}
