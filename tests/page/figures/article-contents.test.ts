/* The headings beside an article: the one being read is marked, and no link ever lies half under the figure's board. */
import { device, dress, LAPTOP, paint, PHONE, root, scrollTo, show, shown, size, SMALL_LAPTOP, start } from './helpers';
import { afterEach, beforeEach, expect, test } from 'vitest';
import contents from '../../../src/components/library/ArticleContents.astro?raw';
import sheet from '../../../src/components/library/ArticleSheet.astro?raw';
import { setupArticleContents } from '../../../src/components/library/article-contents';

const HEADS = [['count', 'What the count means'], ['days', 'Day by day'], ['home', 'What helps at home']] as const;
const part = (id: string, title: string, height: number): string => `<div class="ls-words"><h2 class="t-h2 ls-title" id="${id}">${title}</h2><p style="height:${height}px">Text.</p></div>`;
const markup = `<main><div style="height:300px"></div><article class="va-wrap"><div class="ls"><span class="ls-paper" aria-hidden="true"></span><div class="ls-body">
  <div class="lc"><div class="lc-stay" data-lc>
    <nav class="lc-nav" aria-label="In this article" data-lc-list><span class="lc-face" aria-hidden="true"></span><ul role="list">
      ${HEADS.map(([id, text]) => `<li data-lc-row><a href="#${id}" data-lc-to="${id}">${text}</a></li>`).join('')}<li data-lc-row><a href="#le-clinic">Come to the clinic</a></li><li data-lc-row><a href="#le-hospital" class="lc-now">Go to hospital now</a></li></ul></nav>
    <div class="lc-book" data-lc-row><a class="va-btn" href="/book"><span class="vb-label">Book a visit</span></a></div></div></div>
  <section class="ls-short"><h2 class="t-h2">In short</h2><ul><li>One line.</li></ul></section>
  ${part('count', 'What the count means', 1400)}<div class="ls-board" data-board><figure style="height:900px;margin:0">The figure</figure></div>${part('days', 'Day by day', 1300)}${part('home', 'What helps at home', 1300)}
</div></div></article><div style="height:1500px"></div></main>`;
let page: HTMLElement;
const $ = <T extends HTMLElement>(sel: string): T => page.querySelector<T>(sel)!;
const now = (): string[] => [...page.querySelectorAll('[aria-current="true"]')].map((a) => a.textContent!);
const under = (): number => page.querySelectorAll('[data-lc-row][data-under]').length;
const y = (sel: string): number => $(sel).getBoundingClientRect().top + window.scrollY;
dress(sheet, contents);
beforeEach(async () => { root.dataset.js = 'on'; await device(); await size(LAPTOP); await scrollTo(0); page = show(markup); await start('library/ArticleContents'); await paint(3); });
afterEach(async () => { page.remove(); await scrollTo(0); });

test('the heading being read is marked, one at a time, down and up again', async () => {
  expect(now()).toEqual(['What the count means']);
  await scrollTo(y('#days') - 200);
  expect(now()).toEqual(['Day by day']);
  await scrollTo(y('#home') - window.innerHeight * 0.5);       // it has come up, but the line has not reached it
  expect(now()).toEqual(['Day by day']);
  await scrollTo(y('#home') - 200);
  expect(now()).toEqual(['What helps at home']);
  await scrollTo(y('#count') - 200);
  expect(now()).toEqual(['What the count means']);
});

test('the face lies behind the marked link', async () => {
  await scrollTo(y('#home') - 200);
  const face = $('.lc-face'), link = $('[aria-current]');
  face.getAnimations().forEach((a) => a.finish());
  expect(face.getBoundingClientRect().top).toBeCloseTo(link.getBoundingClientRect().top, 0);
  expect(face.offsetHeight).toBe(link.offsetHeight);
  expect(shown(face)).toBe(true);
});

test('while the figure’s board passes over the column, the rows under it step back and return', async () => {
  expect(under()).toBe(0);
  await scrollTo(y('[data-board]') - 200);
  page.getAnimations({ subtree: true }).forEach((a) => a.finish());
  const board = $('[data-board]').getBoundingClientRect();
  for (const row of page.querySelectorAll<HTMLElement>('[data-lc-row]')) {
    const r = row.getBoundingClientRect(), covered = r.bottom > board.top - 9 && r.top < board.bottom + 9;
    expect(row.hasAttribute('data-under'), row.textContent!).toBe(covered);
    if (covered) expect(shown(row)).toBe(false);
  }
  expect(under()).toBeGreaterThan(0);
  expect($('.lc-face').hasAttribute('data-under')).toBe($('[aria-current]').closest('[data-lc-row]')!.hasAttribute('data-under'));
  await scrollTo(y('#home'));
  expect(under()).toBe(0);
});

test('a text that grows, for example with larger letters, is measured again', async () => {
  await scrollTo(y('#days') - 200);
  expect(now()).toEqual(['Day by day']);
  $('#count').nextElementSibling!.setAttribute('style', 'height:2600px');
  await paint(3);
  await scrollTo(y('#days') - window.innerHeight * 0.6);
  expect(now()).toEqual(['What the count means']);
});

test('on a phone the column is left out and asks for nothing; it is right again when the window grows', async () => {
  await size(PHONE);
  await paint(3);
  expect(shown($('.lc'))).toBe(false);
  await scrollTo(y('#home') - 100);
  await size(SMALL_LAPTOP);
  await paint(4);
  await scrollTo(y('#home') - 100);
  expect(now()).toEqual(['What helps at home']);
});

test('a low window, where the column does not stay, still marks the heading', async () => {
  await size([1210, 540]);
  await paint(4);
  await scrollTo(y('#days') - 100);
  expect(now()).toEqual(['Day by day']);
});

test('an article whose heading is missing keeps a plain list of links', () => {
  const list = document.createElement('div');
  list.innerHTML = '<div><div data-lc><nav data-lc-list><span></span><ul><li data-lc-row><a data-lc-to="nowhere">A</a></li></ul></nav></div></div>';
  setupArticleContents(list.querySelector('[data-lc]')!);
  expect(list.querySelector('[aria-current]')).toBeNull();
});

test('a flick of the page before the first measuring breaks nothing', async () => {
  page.remove();
  page = show(markup);
  const broken: string[] = [], hear = (e: ErrorEvent): void => { broken.push(e.message); e.preventDefault(); };
  window.addEventListener('error', hear);
  setupArticleContents($('[data-lc]'));
  window.dispatchEvent(new Event('scroll'));          // its frame comes before the measuring's
  await paint(3);
  window.removeEventListener('error', hear);
  expect(broken).toEqual([]);
  expect(now()).toEqual(['What the count means']);
});
