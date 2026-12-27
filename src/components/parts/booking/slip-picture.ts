/* slip-picture.ts — "Save slip": the booked slip drawn as a picture in the browser, in the clinic's own letters and in the page's
   language, always on white paper, whatever the screen shows. Nothing is sent anywhere: phones that share files open their own
   sheet ("Save image"), everything else downloads it. */
import { bookingNumber, clock, dayOf, dayTitle } from '../../../lib/booking/format.ts';
import type { Receipt } from '../../../lib/booking/engine.ts';
import { bringList, ringText } from './Slip.tsx';
import type { BookingData } from './types.ts';

const WIDE = 432, SIDE = 32, SHARP = 2.5;
const INK = '#15222B', SOFT = '#3D4C55', VEIN = '#2B3D70', RULE = '#D5DBE6', PAPER = '#FFFFFF', BAND = '#EEF2FA', GROUND = '#E4EDF8';
const HEART = 'M10.2 22.8C5 19.6 2 16.1 2 12.1 2 9.3 4 7.2 6.6 7.2c1.6 0 2.9.8 3.6 2.1.7-1.3 2-2.1 3.6-2.1 2.6 0 4.6 2.1 4.6 4.9 0 4-3 7.5-8.2 10.7zM10.2 11.9v6.2M7.1 15h6.2';

/** invisible marks of the page's own typesetting do not belong in a picture */
const plain = (s: string): string => s.replace(/\u2060/g, '').replace(/\u00A0/g, ' ');
/** the page's two letter families, as it uses them in this language */
function families(): { display: string; text: string } {
  const of = (selector: string): string => getComputedStyle(document.querySelector(selector) ?? document.body).fontFamily;
  return { display: of('.sl .sl-name'), text: of('body') };
}
const letters = { name: '600 24px ', time: '600 31px ', clinic: '600 21px ', day: '600 18px ', body: '400 16px ', strong: '600 16px ', number: '650 23px ', word: '700 26px ' } as const;
type Letter = keyof typeof letters;
const SERIF: Letter[] = ['name', 'time', 'clinic', 'word'];
const font = (l: Letter, f = families()): string => letters[l] + (SERIF.includes(l) ? f.display : f.text);

/** What the slip says, from top to bottom. */
interface Said { label: string; lines: Array<[Letter, string]> }
export interface SlipFacts { data: BookingData; receipt: Receipt; patient?: string }
function said({ data, receipt, patient }: SlipFacts): { rows: Said[]; pay: string; foot: string; list: string[]; after: string[] } {
  const w = data.w, video = receipt.meeting_mode !== 'in_person';
  const doctor = data.doctors.find((d) => d.role === receipt.resource_id);
  return {
    rows: [
      { label: w['slip.doctor']!, lines: [['name', doctor?.full ?? ''], ['body', w[video ? 'time.video' : 'time.atClinic']!]] },
      { label: w['slip.when']!, lines: [['day', dayTitle(dayOf(receipt.starts_at), '', data.lang, w)], ['time', clock(receipt.starts_at, data.lang)]] },
      ...(patient ? [{ label: w['slip.patient']!, lines: [['strong', patient] as [Letter, string]] }] : []),
      { label: w['slip.number']!, lines: [['number', bookingNumber(receipt.booking_number)]] },
    ],
    pay: w[video ? 'slip.payVideo' : 'slip.pay']!,
    foot: video ? '' : w['bring.title']!,
    list: video ? [] : bringList(data, doctor?.role),
    after: [w[video ? 'booked.videoReady' : 'booked.early']!, data.phone?.label ?? data.whatsapp?.label ?? ''].filter(Boolean),
  };
}

/** Every letter the slip needs is in before it is drawn (a browser draws a canvas with what it has). */
export async function lettersReady(facts: SlipFacts): Promise<void> {
  const f = families(), s = said(facts);
  const words = [facts.data.clinic.name, facts.data.clinic.address, facts.data.clinic.city, s.pay, s.foot, ...s.list, ...s.after, facts.data.w['slip.booked'], ...s.rows.flatMap((r) => [r.label, ...r.lines.map((l) => l[1])])].join(' ');
  await Promise.all((Object.keys(letters) as Letter[]).map((l) => document.fonts.load(font(l, f), words))).catch(() => {});
}

export function drawSlip(facts: SlipFacts): HTMLCanvasElement {
  const { data } = facts, s = said(facts), f = families();
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const room = WIDE - 2 * SIDE;
  const wrap = (text: string, l: Letter, width: number): string[] => {
    c.font = font(l, f);
    const out: string[] = [];
    /* the postcode stays with its town */
    for (const word of text.replace(/ (?=\d{6}$)/, '\u00A0').split(/[ \n]/).map(plain)) {
      const longer = out.length ? `${out.at(-1)} ${word}` : word;
      if (out.length && c.measureText(longer).width <= width) out[out.length - 1] = longer; else out.push(word);
    }
    return out;
  };
  /* the same walk twice: once to know the height, once to draw */
  let y = 0, drawing = false, stampAt = 0;
  const write = (text: string, l: Letter, x: number, colour: string, width: number, leading: number): void => {
    for (const line of wrap(text, l, width)) {
      y += leading;
      if (!drawing) continue;
      c.font = font(l, f); c.fillStyle = colour;
      c.fillText(line, x, y - leading * 0.28);
    }
  };
  const walk = (): void => {
    y = 24;
    if (drawing) { c.fillStyle = BAND; c.fillRect(0, 0, WIDE, 1000); }
    const top = y;
    write(data.clinic.name, 'clinic', SIDE + 50, INK, room - 50, 28);
    write(data.clinic.address, 'body', SIDE + 50, SOFT, room - 50, 23);
    if (drawing) {
      c.save(); c.translate(SIDE, top + 4); c.scale(1.8, 1.8); c.translate(-1, -6);
      c.strokeStyle = VEIN; c.lineWidth = 2; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(HEART)); c.restore();
    }
    y += 18;
    if (drawing) { c.fillStyle = PAPER; c.fillRect(0, y, WIDE, 2000); }
    s.rows.forEach((row, i) => {
      y += 12;
      if (i === 1) stampAt = y - 6;
      write(row.label, 'body', SIDE, SOFT, room, 23);
      for (const [l, text] of row.lines) write(text, l, SIDE, l === 'day' || l === 'body' ? SOFT : INK, i === 1 || i === 2 ? room - 128 : room, l === 'time' ? 40 : l === 'body' ? 23 : l === 'strong' ? 26 : 32);
      y += 10;
      if (drawing) { c.fillStyle = RULE; c.fillRect(SIDE, y, room, 1); }
    });
    y += 12;
    write(s.pay, 'body', SIDE, INK, room, 23);
    y += 16;
    if (drawing) {
      c.fillStyle = '#9AA6BC';
      for (let x = SIDE - 10; x <= WIDE - SIDE + 10; x += 8) { c.beginPath(); c.arc(x, y, 1.1, 0, 7); c.fill(); }
    }
    y += 12;
    if (s.foot) write(s.foot, 'strong', SIDE, INK, room, 26);
    for (const line of s.list) {
      if (drawing) { c.fillStyle = VEIN; c.beginPath(); c.arc(SIDE + 4, y + 14, 2.6, 0, 7); c.fill(); }
      write(line, 'body', SIDE + 18, INK, room - 18, 24);
    }
    y += s.foot ? 8 : 0;
    for (const line of s.after) write(line, 'strong', SIDE, INK, room, 24);
    y += 24;
  };
  walk();
  const high = Math.ceil(y), edge = 16;
  canvas.width = (WIDE + 2 * edge) * SHARP;
  canvas.height = (high + 2 * edge) * SHARP;
  c.scale(SHARP, SHARP);
  c.fillStyle = GROUND; c.fillRect(0, 0, WIDE + 2 * edge, high + 2 * edge);
  c.translate(edge, edge);
  c.save(); c.beginPath(); c.roundRect(0, 0, WIDE, high, 18); c.clip();
  drawing = true;
  walk();
  c.restore();
  stampOn(c, facts, f, WIDE - 28 - 65, stampAt + 72);
  return canvas;
}

function stampOn(c: CanvasRenderingContext2D, { data }: SlipFacts, f: { display: string; text: string }, x: number, y: number): void {
  c.save();
  c.translate(x, y); c.rotate(-0.14); c.scale(65 / 70, 65 / 70);
  c.strokeStyle = c.fillStyle = VEIN; c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center';
  const ring = (r: number, width: number): void => { c.lineWidth = width; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); };
  ring(67, 3); ring(46, 1.2);
  /* the ring's words, one letter after the other (a Devanagari letter with its signs) */
  c.font = `650 11.5px ${f.text}`;
  const around = ringText(data.clinic, data.lang), text = plain(around.text);
  const parts = [...new Intl.Segmenter(data.lang === 'hi' ? 'hi' : 'en', { granularity: 'grapheme' }).segment(data.lang === 'hi' ? text : text.toUpperCase())].map((g) => g.segment);
  const wide = parts.map((p) => c.measureText(p).width);
  const gap = (2 * Math.PI * 51.5 - wide.reduce((a, b) => a + b, 0)) / parts.length;
  let along = 0;
  parts.forEach((p, i) => {
    const angle = Math.PI + (around.turn * Math.PI) / 180 + (along + wide[i]! / 2) / 51.5;
    c.save(); c.rotate(angle); c.translate(0, -51.5); c.fillText(p, 0, 0); c.restore();
    along += wide[i]! + gap;
  });
  c.lineWidth = 4; c.stroke(new Path2D('M-12 -20l9.5 9.5 18 -18.5'));
  c.font = font('word', f); c.fillText(data.w['slip.booked']!, 0, 18);
  c.restore();
}

/** One tap: the picture is on the phone. */
export async function saveSlip(facts: SlipFacts): Promise<void> {
  await lettersReady(facts);
  const blob = await new Promise<Blob | null>((done) => drawSlip(facts).toBlob(done, 'image/png'));
  if (!blob) return;
  const name = 'clinic-visit.png';
  /* an iPhone or iPad keeps pictures only through its own sheet; a download would end among the files */
  const file = new File([blob], name, { type: 'image/png' });
  if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as DOMException).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
