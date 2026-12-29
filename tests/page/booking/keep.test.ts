/* Taking the slip along: calendar, WhatsApp, the way there, paper. Others often see a calendar, so it never says which doctor. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cdp } from 'vitest/browser';
import { at, atDetails, clinic, clockInHand, field, fillIn, heading, hurry, link, myBookingPage, press, reads, seen, sitePage, soon, tap, userEvent, button, VIDEO } from './helpers.ts';

const TOKEN = `l1.current.${'A'.repeat(22)}.${'c'.repeat(64)}`;
const plain = (s: string): string => s.replace(/[\u2060]/g, '').replace(/\u00A0/g, ' ');
const address = async (name: string): Promise<URL> => { await expect.element(link(name)).toBeVisible(); return new URL((link(name).element() as HTMLAnchorElement).href); };

async function clinicVisit(): Promise<void> { await atDetails(); await fillIn(); await tap('Confirm my visit'); await reads('Your visit is booked'); }
async function videoVisit(): Promise<void> {
  Object.assign(clinic, { video: true, channels: ['email'] });
  await sitePage({ change: VIDEO });
  await press('Book Sanjay');
  await userEvent.click(button(/^Video visit/));
  await tap('6:20 pm');
  await fillIn();
  await userEvent.fill(field(/^Email/), 'ramesh@example.org');
  await tap('Confirm my visit');
  await reads('Your visit is booked');
}

describe('into the calendar', () => {
  test('Google’s opens filled in: what, when, where and the booking number', async () => {
    await clinicVisit();
    const url = await address('Add to calendar');
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: 'TEMPLATE', text: 'Clinic visit', dates: '20261222T125000Z/20261222T131000Z', details: 'Booking number 4821 0573',
      location: 'R. K. Medical Centre, 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016',
    });
    await expect.element(link('Add to calendar')).toHaveAttribute('target', '_blank');
    expect(plain(decodeURIComponent(url.search))).not.toMatch(/Sanjay|Gupta|Ramesh|Verma/);
  });

  test('a video visit has no place to go to', async () => {
    await videoVisit();
    const q = (await address('Add to calendar')).searchParams;
    expect(q.get('text')).toBe('Video visit');
    expect(q.get('details')).toBe('R. K. Medical Centre, Booking number 4821 0573');
    expect(q.has('location')).toBe(false);
  });

  describe('on an iPhone, an iPad or a Mac', () => {
    let files: Blob[] = [];
    const saved: Array<{ name: string; href: string }> = [];
    const freed: string[] = [];
    beforeEach(() => {
      files = [];
      saved.length = 0;
      freed.length = 0;
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X)');
      vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { files.push(b as Blob); return `blob:${location.origin}/calendar`; });
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { freed.push(u); });
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { saved.push({ name: this.download, href: this.href }); });
    });

    test('its own calendar gets a file, with a reminder two hours before', async () => {
      await clinicVisit();
      clockInHand();
      await userEvent.click(link('Add to calendar'));
      expect(saved).toEqual([{ name: 'clinic-visit.ics', href: `blob:${location.origin}/calendar` }]);
      expect(files[0]!.type).toBe('text/calendar;charset=utf-8');
      const file = await files[0]!.text();
      const lines = file.split('\r\n');
      expect(lines.at(-1)).toBe('');
      for (const line of [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'DTSTART:20261222T125000Z', 'DTEND:20261222T131000Z', 'SUMMARY:Clinic visit',
        'LOCATION:R. K. Medical Centre\\, 18/469/1\\, Tedhi Pulia Ring Road\\, Sector 18\\, Indira Nagar\\, Lucknow 226016', 'DESCRIPTION:Booking number 4821 0573', 'TRIGGER:-PT2H', 'END:VCALENDAR',
      ]) expect(lines).toContain(line);
      expect(lines.filter((l) => /^DTSTAMP:20261222T043\d{3}Z$/.test(l))).toHaveLength(1);
      expect(lines.filter((l) => /^UID:[0-9a-f-]{36}$/.test(l))).toHaveLength(1);
      expect(file).not.toMatch(/Sanjay|Gupta|Ramesh|Verma|98390/);
      expect(seen()).toContain('Your visit is booked');
      await hurry(60_000);
      expect(freed).toEqual([`blob:${location.origin}/calendar`]);
    });

    test('a video visit’s file has no place', async () => {
      await videoVisit();
      await userEvent.click(link('Add to calendar'));
      const file = await files[0]!.text();
      expect(file).toContain('SUMMARY:Video visit');
      expect(file).toContain('DESCRIPTION:R. K. Medical Centre\\, Booking number 4821 0573');
      expect(file).not.toContain('LOCATION');
    });
  });
});

describe('onto WhatsApp', () => {
  test('the visit is written out, with the map; no number is filled in: the visitor picks who gets it', async () => {
    await clinicVisit();
    const url = await address('Send to me or family on WhatsApp');
    expect(url.origin + url.pathname).toBe('https://wa.me/');
    expect(url.searchParams.get('text')!.split('\n')).toEqual([
      'Clinic visit booked', 'Dr. Sanjay Gupta', 'Tuesday 22 December, 6:20 pm', 'R. K. Medical Centre, 18/469/1, Tedhi Pulia Ring Road, Sector 18, Indira Nagar, Lucknow 226016',
      'https://maps.app.goo.gl/dcU6nhMtEiZTQdBo9', 'Booking number: 4821 0573',
    ]);
  });
  test('a video visit says so, and names no place', async () => {
    await videoVisit();
    expect((await address('Send to me or family on WhatsApp')).searchParams.get('text')!.split('\n')).toEqual(['Video visit booked', 'Dr. Sanjay Gupta', 'Tuesday 22 December, 6:20 pm', 'Booking number: 4821 0573']);
  });
});

test('the way to the clinic opens the map', async () => {
  await clinicVisit();
  expect((await address('Directions')).hostname).toMatch(/google\.com$/);
});
test('for a video visit there is no way to go', async () => {
  await videoVisit();
  expect(link('Directions').elements()).toHaveLength(0);
});

/* ---------- on paper ---------- */
describe('onto paper', () => {
  /** what the print window would show: the page as a printer draws it, kept while the window is open */
  let printed = '';
  const onPaper = async (): Promise<void> => {
    const s = cdp() as unknown as { send(method: string, params?: object): Promise<unknown> };
    await s.send('Emulation.setEmulatedMedia', { media: 'print' });
    printed = plain(document.body.innerText).replace(/\s+/g, ' ').trim();
    await s.send('Emulation.setEmulatedMedia', { media: '' });
  };
  beforeEach(() => {
    printed = '';
    vi.spyOn(window, 'print').mockImplementation(() => { dispatchEvent(new Event('beforeprint')); });
  });
  afterEach(() => { dispatchEvent(new Event('afterprint')); });

  test('the slip alone comes out, with what to bring and the phone number', async () => {
    await clinicVisit();
    window.print();
    await onPaper();
    for (const line of ['R. K. Medical Centre', 'Dr. Sanjay Gupta', 'Tuesday 22 December', '6:20 pm', 'Ramesh Verma', 'Booking number', '4821 0573', 'Bring old reports and every medicine you take.', 'Please come 10 minutes early.', 'Call 94150 49410']) expect(printed).toContain(line);
    for (const screen of ['Save slip', 'Add to calendar', 'Your visit is booked', 'Visit us']) expect(printed).not.toContain(screen);
    expect(seen()).not.toContain('Call 94150 49410 Call');
    dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.bk-paper')).toBeNull();
  });

  test('printed twice from the browser’s own menu: one slip each time', async () => {
    await clinicVisit();
    window.print();
    window.print();
    expect(document.querySelectorAll('.bk-paper')).toHaveLength(1);
  });

  test('a video visit’s paper asks for nothing to be brought', async () => {
    await videoVisit();
    window.print();
    await onPaper();
    expect(printed).toContain('Keep old reports and your medicines beside you.');
    expect(printed).not.toContain('Bring old reports');
  });

  test('in My booking the next visit’s slip comes out, once, whatever else is open', async () => {
    clinic.channels = ['email'];
    clinic.book({ starts: at('2026-12-23', '11:20'), phone: '+919839010047', service: 'gynaecologist-clinic' });
    clinic.book({ starts: at('2026-12-28', '18:20'), phone: '+919839010047' });
    await myBookingPage();
    await userEvent.fill(field(/^The mobile number you booked with/), '98390 10047');
    await tap('Send a code to my email');
    await userEvent.fill(field(/^6-digit code/), '482913');
    await tap(/^Monday 28 December/);
    await soon(() => button('Save slip').elements().length).toBe(2);
    window.print();
    expect(document.querySelectorAll('.bk-paper')).toHaveLength(1);
    await onPaper();
    expect(printed).toContain('Wednesday 23 December');
    expect(printed).not.toContain('Monday 28 December');
    /* her visit: her own number stands under it, not his */
    expect(printed).toContain('Call 98386 55095');
    expect(printed).not.toContain('94150');
  });

  test('from the private link', async () => {
    clinic.book({ starts: at('2026-12-23', '10:20'), secret: TOKEN });
    await myBookingPage(`#k=${TOKEN}`);
    await expect.element(heading('Your next visit')).toBeVisible();
    window.print();
    await onPaper();
    expect(printed).toContain('4821 0573');
  });
});
