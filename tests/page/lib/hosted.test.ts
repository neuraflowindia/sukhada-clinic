/* The copy that is online before the real details are in: a click on the clinic's invented numbers does nothing, also on links
   that the booking panel draws later; the public numbers and the share links work. */
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { inertScript, isContactHref } from '../../../src/lib/hosted.ts';

const frame = document.createElement('div');
let went: string[] = [], heard = 0;
/** stands where the browser would leave the page: notes the address, and stays */
const leave = (e: Event) => { const a = (e.target as Element).closest('a'); if (a && !e.defaultPrevented) went.push(a.getAttribute('href')!); e.preventDefault(); };
const own = () => { heard++; };

new Function(inertScript)();
beforeEach(() => { went = []; heard = 0; document.body.append(frame); window.addEventListener('click', leave); window.addEventListener('auxclick', leave); });
afterEach(() => { frame.remove(); frame.innerHTML = ''; window.removeEventListener('click', leave); window.removeEventListener('auxclick', leave); });

const link = (href: string) => { frame.innerHTML = `<a href="${href}"><span>Press here</span></a>`; const a = frame.querySelector('a')!; a.addEventListener('click', own); return frame.querySelector('span')!; };
const CLINIC = ['tel:+910000000000', 'tel:+91 00000 00000', 'sms:+910000000000', 'mailto:hello@clinic.example', 'https://wa.me/910000000000?text=Hello', 'https://api.whatsapp.com/send?phone=910000000000'];
const PUBLIC = ['tel:112', 'tel:108', 'tel:102', 'tel:14416', 'tel:1800116117', 'tel:1800 116 117', 'https://wa.me/?text=The%20way', '/visit#contact', '#hours'];

describe.each(CLINIC)('%s', (href) => {
  test('nothing happens, however it is pressed', async () => {
    const at = link(href);
    await userEvent.click(at);
    await userEvent.click(at, { button: 'middle' });
    at.closest('a')!.focus();
    await userEvent.keyboard('{Enter}');
    expect([went, heard]).toEqual([[], 0]);
  });
});
test.each(PUBLIC)('%s works', async (href) => { await userEvent.click(link(href)); expect([went, heard]).toEqual([[href], 1]); });
test('the page’s script and the server’s marking agree on every link', () => {
  expect(CLINIC.map(isContactHref)).toEqual(CLINIC.map(() => true));
  expect(PUBLIC.map(isContactHref)).toEqual(PUBLIC.map(() => false));
});
test('a press beside a link is an ordinary press', async () => { frame.innerHTML = '<button>Menu</button>'; let pressed = 0; frame.firstElementChild!.addEventListener('click', () => pressed++); await userEvent.click(frame.firstElementChild!); expect(pressed).toBe(1); });
