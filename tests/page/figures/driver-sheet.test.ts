/* "Show the driver": on a phone the driver's lines open over the whole screen; anywhere else the link leads to the card on the page. */
import { LAPTOP, PHONE, show, size } from './helpers';
import { afterEach, expect, test } from 'vitest';
import { mountDriverSheet } from '../../../src/components/visit/driver-sheet';

let page: HTMLElement;
const open = async (screen: typeof LAPTOP | typeof PHONE): Promise<{ link: HTMLElement; sheet: HTMLDialogElement }> => {
  await size(screen);
  page = show('<main><a href="#driver" data-dc-open>Show the driver</a><div id="driver">The card</div><dialog data-dc-sheet><button type="button" data-dc-close>Close</button><p>आर. के. मेडिकल सेन्टर</p></dialog></main>');
  mountDriverSheet();
  return { link: page.querySelector('a')!, sheet: page.querySelector('dialog')! };
};
/** pressed: did the link still lead to the card? */
const press = (link: HTMLElement): boolean => link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
afterEach(() => { page?.remove(); history.replaceState(null, '', location.pathname + location.search); });

test('on a phone it opens over the page, and the cross closes it and gives the focus back', async () => {
  const { link, sheet } = await open(PHONE);
  link.focus();
  expect([press(link), sheet.open, sheet.matches(':modal')]).toEqual([false, true, true]);
  sheet.querySelector('button')!.click();
  expect([sheet.open, document.activeElement]).toEqual([false, link]);
});

test('on a laptop the link leads to the card itself', async () => {
  const { link, sheet } = await open(LAPTOP);
  expect([press(link), sheet.open]).toEqual([true, false]);
});

test('a page without the card has nothing to open', () => {
  expect(document.querySelector('[data-dc-sheet]')).toBeNull();
  expect(mountDriverSheet).not.toThrow();
});
