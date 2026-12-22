/* The porcelain clinic of "Our doctors": lighting its rooms by press, keys and the two buttons, the roof that lifts once, and
   what rests while nobody sees it. */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import file from '../../../src/components/practice/ClinicModel.astro?raw';
import tokens from '../../../src/styles/tokens.css?raw';
import { clinicModel } from '../../../src/components/practice/clinic-model.ts';
import { MODEL, ROOMS } from '../../../src/components/practice/clinic-rooms.ts';
import { $, $$, clean, LAPTOP, looked, PHONE, put, shown, size, stylesOf, tabHidden, text, track } from './helpers.ts';
import { siteAt } from './site.ts';

const root = document.documentElement;
const IDS = ROOMS.map((r) => r.id);
const model = (): HTMLElement => $('[data-cm]');
const sign = (id: string): HTMLElement => $(`[data-room="${id}"]`);
const lit = (): string => model().dataset.lit!;
const told = (): string[] => $$('[data-words]').filter((w) => shown($('.cm-name', w)) && getComputedStyle(w).opacity !== '0').map((w) => w.dataset.words!);

async function start({ screen = LAPTOP as readonly [number, number], above = 0, path = '/our-doctors', motion = 'reduce' } = {}): Promise<void> {
  await size(screen);
  root.dataset.motion = motion;
  root.dataset.tier = motion === 'reduce' ? 'lite' : 'full';
  track();
  const site = await siteAt(path), t = (k: string, v?: Record<string, string>): string => site.t(`practice:rooms.${k}`, v), name = (id: string): string => t(`${id}.name`), at = (i: number): string => IDS[(i + IDS.length) % IDS.length]!;
  const pic = '<img alt="" width="10" height="10" loading="lazy" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%2210%22/%3E">';
  put(`<div><p style="height:${above}px;margin:0">.</p><section class="va-section cm" data-cm data-lit="reception"><div class="cm-in"><h2 class="cm-title">Rooms</h2><div class="cm-stage"><div class="cm-view" data-cm-view><div class="cm-model" role="img" aria-label="Clinic" style="aspect-ratio:${MODEL.w}/${MODEL.h}">${['evening', ...IDS].map((s) => `<picture class="cm-shade" data-shade="${s}"${s === 'reception' ? ' data-off' : ''}>${pic}</picture>`).join('')}</div>
    ${ROOMS.map((r) => `<span class="cm-glow" data-glow="${r.id}"${r.id === 'reception' ? ' data-on' : ''} aria-hidden="true"></span>`).join('')}
    <svg class="cm-floors" viewBox="0 0 ${MODEL.w} ${MODEL.h}" aria-hidden="true">${ROOMS.map((r) => `<polygon points="${r.outline}" data-floor="${r.id}"/>`).join('')}</svg>
    <div class="cm-signs" role="tablist" aria-label="${t('choose')}">${ROOMS.map((r, i) => `<button type="button" role="tab" class="cm-sign" aria-controls="cm-room-${r.id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''} data-room="${r.id}" data-on="${r.sign.on}" data-lean="${((0.5 - r.middle.x / MODEL.w) * 100).toFixed(1)} ${((0.5 - r.middle.y / MODEL.h) * 100).toFixed(1)}" style="left:${((r.sign.x / MODEL.w) * 100).toFixed(2)}%;--n:${i}"><span>${name(r.id)}</span></button>`).join('')}</div></div></div>
    <div class="cm-words" data-cm-words>${ROOMS.map((r, i) => `<div class="cm-room" role="tabpanel" id="cm-room-${r.id}" data-words="${r.id}"${i ? '' : ' data-shown'}><h3 class="cm-name">${name(r.id)}</h3><p class="cm-promise">${t(`${r.id}.promise`)}</p><p class="cm-happens">${t(`${r.id}.happens`)}</p><div class="cm-do"><button type="button" class="va-btn cm-back" data-go="${at(i - 1)}" data-way="back" aria-label="${t('back', { room: name(at(i - 1)) })}">&lt;</button><button type="button" class="va-btn" data-go="${at(i + 1)}" data-way="next">${t('next')}</button></div></div>`).join('')}</div></div></section><p style="height:1200px">.</p></div>`, `${tokens} ${stylesOf(file)}`);
  clinicModel(model());
  await looked();
}
afterEach(() => { clean(); delete root.dataset.motion; delete root.dataset.tier; });

/** the lit room, the only one without its evening shade, with its lamp on, its sign chosen and its words shown */
function expectLit(id: string): void {
  expect(lit()).toBe(id);
  expect($$('[data-shade][data-off]').map((s) => s.dataset.shade)).toEqual([id]);
  expect($$('[data-glow][data-on]').map((s) => s.dataset.glow)).toEqual([id]);
  expect($$('[data-room][aria-selected="true"]').map((s) => s.dataset.room)).toEqual([id]);
  expect($$('[data-words][data-shown]').map((s) => s.dataset.words)).toEqual([id]);
  expect($$('[data-room]').filter((s) => s.tabIndex === 0).map((s) => s.dataset.room)).toEqual([id]);
}

test('a press on a sign lights that room and says what happens there', async () => {
  await start();
  for (const id of ['tests', 'gynaecologist', 'reception']) {
    await userEvent.click(sign(id));
    expectLit(id);
    await vi.waitFor(() => expect(told()).toEqual([id]));
  }
});

test('a press on a room itself does the same; beside the rooms nothing changes', async () => {
  await start();
  $<SVGElement>('[data-floor="waiting"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expectLit('waiting');
  await userEvent.click($('.cm-title'));
  expectLit('waiting');
});

test('the arrow keys go round the signs, Home and End to the ends, and the focus goes along', async () => {
  await start();
  sign('reception').focus();
  for (const [key, id] of [['{ArrowRight}', 'waiting'], ['{ArrowDown}', 'physician'], ['{ArrowLeft}', 'waiting'], ['{ArrowUp}', 'reception'], ['{ArrowLeft}', 'gynaecologist'], ['{ArrowRight}', 'reception'], ['{End}', 'gynaecologist'], ['{Home}', 'reception']] as const) {
    await userEvent.keyboard(key);
    expectLit(id);
    expect(document.activeElement, key).toBe(sign(id));
  }
  await userEvent.keyboard('x');
  expectLit('reception');
});

test('"next" leads through all rooms by pressing on, "back" goes the other way', async () => {
  await start();
  $('[data-words="reception"] [data-way="next"]').focus();
  for (const id of [...IDS.slice(1), 'reception']) {
    await userEvent.keyboard('{Enter}');
    expectLit(id);
    expect(document.activeElement).toBe($(`[data-words="${id}"] [data-way="next"]`));
  }
  await userEvent.click($('[data-words="reception"] [data-way="back"]'));
  expectLit('gynaecologist');
});

test('the keys inside the words are not taken away', async () => {
  await start();
  $('[data-words="reception"] [data-way="next"]').focus();
  await userEvent.keyboard('{ArrowRight}');
  expectLit('reception');
});

test('a room under the mouse answers before it is pressed', async () => {
  await start();
  const near = (): string[] => $$('.cm-sign[data-near]').map((s) => s.dataset.room!);
  await userEvent.hover(sign('tests'));
  expect(near()).toEqual(['tests']);
  await userEvent.hover($('.cm-title'));
  expect(near()).toEqual([]);
});

test('on a phone a press brings the words of the room into view', async () => {
  await start({ screen: [390, 600], path: '/hi/our-doctors' });
  const view = $('[data-cm-view]');
  window.scrollTo({ top: view.getBoundingClientRect().bottom + window.scrollY - 200, behavior: 'instant' });
  sign('gynaecologist').click();
  expectLit('gynaecologist');
  await vi.waitFor(() => { const r = $('[data-cm-words]').getBoundingClientRect(); expect(r.bottom).toBeGreaterThan(100); expect(r.top).toBeLessThan(innerHeight); });
  expect(text($('[data-words="gynaecologist"] .cm-promise'))).toMatch(/[ऀ-ॿ]/);
  await size(PHONE);
});

describe('the roof', () => {
  test('is on until the model comes up, then lifts once and stays open', async () => {
    await start({ above: 1500, motion: 'full' });
    expect(model().dataset.cmAct).toBe('shut');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    $('[data-cm-view]').scrollIntoView({ block: 'center', behavior: 'instant' });
    await vi.waitFor(() => expect(model().dataset.cmAct).toBe('lift'));
    vi.advanceTimersByTime(1200);
    expect(model().dataset.cmAct).toBe('dusk');
    expect($('[data-cm-view]').style.transform).toContain('scale(1.05)');
    vi.advanceTimersByTime(800);
    expect(model().dataset.cmAct).toBeUndefined();
    window.scrollTo({ top: 0, behavior: 'instant' });
    await looked();
    expect(model().dataset.cmAct).toBeUndefined();
  });

  test('a press while it is still on opens the room at once, and the roof does not come back', async () => {
    await start({ above: 1500, motion: 'full' });
    sign('tests').click();
    expectLit('tests');
    expect(model().dataset.cmAct).toBeUndefined();
    $('[data-cm-view]').scrollIntoView({ block: 'center', behavior: 'instant' });
    await vi.waitFor(() => expect(model().dataset.ready).toBe(''));
    expect(model().dataset.cmAct).toBeUndefined();
    expectLit('tests');
  });

  test('where less motion is asked for it is open from the start and nothing leans', async () => {
    await start({ above: 1500 });
    expect(model().dataset.cmAct).toBeUndefined();
    await userEvent.click(sign('tests'));
    expect($('[data-cm-view]').style.transform).toBe('');
  });
});

test('its life rests off the screen and under a hidden tab', async () => {
  await start({ motion: 'full' });
  const live = (): boolean => model().classList.contains('is-live');
  expect(live()).toBe(true);
  tabHidden(true);
  expect(live()).toBe(false);
  tabHidden(false);
  expect(live()).toBe(true);
  window.scrollTo({ top: 5000, behavior: 'instant' });
  put('<p style="height:3000px">.</p>');
  window.scrollTo({ top: 5000, behavior: 'instant' });
  await looked();
  expect(live()).toBe(false);
});
