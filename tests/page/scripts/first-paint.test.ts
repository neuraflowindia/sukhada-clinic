/* The small script in every page's <head>: the visitor's choices stand before anything is drawn. Each case is a whole new
   page in a frame, so the script runs where it really runs: in the head, before there is a body. */
import { afterEach, expect, test } from 'vitest';
import { device, firstPaint } from '../figures/helpers';

interface Look { theme: string; textSize: string; sound: string; motion: string; tier: string; js: string; bar: string; scheme: string; body: boolean }
/** Opens a page at an hour of the visitor's own clock and says how it looks while its head is being read. */
function open({ hour = 12, forced = '', blocked = false, iphone = false } = {}): Promise<Look> {
  const frame = document.createElement('iframe');
  if (blocked) frame.setAttribute('sandbox', 'allow-scripts');       // a page of its own, whose storage the browser refuses
  const report = `var d=document.documentElement,q=function(n){return document.querySelector('meta[name="'+n+'"]').content};
    parent.postMessage(Object.assign({},d.dataset,{bar:q('theme-color'),scheme:q('color-scheme'),body:!!document.body}),'*')`;
  frame.srcdoc = `<!doctype html><html data-theme="${forced || 'day'}" ${forced && `data-theme-forced="${forced}"`}><head>
    <meta name="color-scheme" content="light"><meta name="theme-color" content="#FAF7F2">
    <script>Date.prototype.getHours=function(){return ${hour}};${iphone ? `var s=CSS.supports.bind(CSS);CSS.supports=function(p,v){return p==='-webkit-touch-callout'||s(p,v)}` : ''}</script><script>${firstPaint}</script><script>${report}</script></head><body>…</body></html>`;
  return new Promise((done) => {
    window.addEventListener('message', (e) => done(e.data as Look), { once: true });
    document.body.append(frame);
  });
}
afterEach(() => { localStorage.clear(); document.body.replaceChildren(); });

test('what was chosen before stands in the head already, before there is a body to draw', async () => {
  await device();
  localStorage.setItem('site.theme', 'night');
  localStorage.setItem('site.textSize', 'large');
  localStorage.setItem('site.sound', 'on');
  expect(await open()).toMatchObject({ theme: 'night', textSize: 'large', sound: 'on', js: 'on', bar: '#14182A', scheme: 'dark', body: false });
});

test.each([[5, 'night'], [6, 'day'], [18, 'day'], [19, 'night'], [0, 'night']])('without a choice the clock decides: at %i o’clock it is %s', async (hour, theme) => {
  expect(await open({ hour })).toMatchObject({ theme, scheme: theme === 'night' ? 'dark' : 'light', textSize: 'normal', sound: 'off' });
});

test('a choice wins over the clock, and a value nobody can choose is passed over', async () => {
  localStorage.setItem('site.theme', 'day');
  expect((await open({ hour: 23 })).theme).toBe('day');
  localStorage.setItem('site.theme', 'purple');
  localStorage.setItem('site.textSize', 'huge');
  expect(await open({ hour: 23 })).toMatchObject({ theme: 'night', textSize: 'normal' });
});

test('a page with a fixed look keeps it', async () => {
  localStorage.setItem('site.theme', 'night');
  expect((await open({ forced: 'day' })).theme).toBe('day');
});

test('where the browser refuses storage the page still opens, with the usual settings', async () => {
  expect(await open({ hour: 20, blocked: true })).toMatchObject({ theme: 'night', textSize: 'normal', sound: 'off', js: 'on' });
});

test('the device decides how much moves', async () => {
  await device();
  expect(await open()).toMatchObject({ motion: 'full', tier: 'full' });
  await device({ cores: 4 });
  expect(await open()).toMatchObject({ motion: 'full', tier: 'lite' });
  /* an iPhone always says four */
  expect(await open({ iphone: true })).toMatchObject({ motion: 'full', tier: 'full' });
  await device({ reduce: true });
  expect(await open()).toMatchObject({ motion: 'reduce', tier: 'lite' });
  await device();
});
