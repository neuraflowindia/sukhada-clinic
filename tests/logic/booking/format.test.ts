/* How a booking reads, in three languages and in India time, whatever the computer's own clock is set to. */
import { describe, expect, test } from 'vitest';
import * as f from '../../../src/lib/booking/format.ts';

const EN = { 'time.today': 'Today, {date}', 'time.tomorrow': 'Tomorrow, {date}' };
const HI = { 'time.today': 'आज, {date}', 'time.tomorrow': 'कल, {date}' };
const plain = (s: string): string => s.replace(/\u00A0/g, ' ');

describe('days', () => {
  test('an evening in London is already the next day in Lucknow', () => {
    expect(f.dayOf('2026-12-22T18:29:59Z')).toBe('2026-12-22');
    expect(f.dayOf('2026-12-22T18:30:00Z')).toBe('2026-12-23');
    expect(f.dayOf(Date.parse('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
    expect(f.minutesOf('2026-12-22T18:30:00Z')).toBe(0);
    expect(f.minutesOf('2026-12-22T12:50:00+00:00')).toBe(18 * 60 + 20);
  });
  test('counting days goes over months, years and leap days', () => {
    expect(f.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(f.addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(f.addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  test('weekdays, Sunday first', () => {
    expect(['2026-12-20', '2026-12-22', '2026-12-26'].map(f.weekday)).toEqual([0, 2, 6]);
  });
  test('today and tomorrow are said; other days by their name', () => {
    expect(f.dayTitle('2026-12-31', '2026-12-31', 'en', EN)).toBe('Today, 31 December');
    expect(f.dayTitle('2027-01-01', '2026-12-31', 'en', EN)).toBe('Tomorrow, 1 January');
    expect(f.dayTitle('2027-01-02', '2026-12-31', 'en', EN)).toBe('Saturday 2 January');
    expect(f.dayTitle('2026-12-24', '2026-12-22', 'hi', HI)).toBe('गुरुवार, 24 दिसंबर');
  });
});

describe('times', () => {
  test('the clock in each language', () => {
    const evening = '2026-12-22T12:50:00Z';
    expect(plain(f.clock(evening, 'en'))).toBe('6:20 pm');
    expect(plain(f.clock(evening, 'hinglish'))).toBe('6:20 pm');
    expect(plain(f.clock(evening, 'hi'))).toBe('शाम 6:20 बजे');
  });
  test('a key under its part of the day carries the bare time; noon and midnight are twelve', () => {
    expect([0, 9 * 60 + 5, 12 * 60, 12 * 60 + 40, 18 * 60 + 20].map(f.clockAlone)).toEqual(['12:00', '9:05', '12:00', '12:40', '6:20']);
  });
  test('the next free time names its day shortly, and its clock never breaks over two lines', () => {
    const next = (iso: string): string => f.nextFree(iso, '2026-12-22', 'en', EN);
    expect(next('2026-12-22T12:50:00Z')).toBe('Today, 6:20\u00A0pm');
    expect(next('2026-12-23T04:00:00Z')).toBe('Tomorrow, 9:30\u00A0am');
    expect(next('2026-12-24T04:00:00Z')).toBe('Thu 24 December, 9:30\u00A0am');
    expect(f.nextFree('2026-12-22T12:50:00Z', '2026-12-22', 'hi', HI)).toBe('आज, शाम\u00A06:20\u00A0बजे');
  });
});

test('money is written the Indian way', () => {
  expect([0, 70_000, 99_900, 100_000, 1_234_500, 10_000_000, 1_234_567_800].map(f.rupees)).toEqual(['₹0', '₹700', '₹999', '₹1,000', '₹12,345', '₹1,00,000', '₹1,23,45,678']);
});

describe('phone numbers', () => {
  test.each(['98390 10047', '+91 98390 10047', '91-98390-10047', '098390-10047', '0091 98390 10047', '(+91) 98390.10047'])('%s is one number', (typed) => {
    expect(f.tenDigits(typed)).toBe('9839010047');
    expect(f.isMobile(typed)).toBe(true);
    expect(f.international(typed)).toBe('+919839010047');
    expect(f.showMobile(typed)).toBe('98390 10047');
  });
  test('a number in Lucknow that begins with 91 keeps its 91', () => {
    expect(f.tenDigits('9198765432')).toBe('9198765432');
  });
  test.each(['', '98390 1004', '98390 100471', '0522 470 1928', '12345 67890', 'my number'])('“%s” is no mobile number, and stays as it was typed', (typed) => {
    expect(f.isMobile(typed)).toBe(false);
    expect(f.showMobile(typed)).toBe(typed);
  });
});

test('a booking number stands in two halves that stay together', () => {
  expect(f.bookingNumber('48210573')).toBe('4821\u00A00573');
});

test('names are put into a line; one that is not known stays visible instead of vanishing', () => {
  expect(f.fill('{doctor} is away on {date}.', { doctor: 'Dr. Sanjay', date: '24 December' })).toBe('Dr. Sanjay is away on 24 December.');
  expect(f.fill('{n} of {total}', { n: 0 })).toBe('0 of {total}');
});
