/* island.tsx — the booking as a panel over the page: laptops, a side panel at the right, the page in view behind
   a flat dim; phones, a sheet of the whole screen. The steps themselves are screens.tsx; what they do is flow.ts.
   Loaded by loader.ts at the first touch of a Book button, never with a page. Escape, the close button, a press outside and
   the phone's own back button all leave by the same door: when something would be lost, the panel asks once. */
import { render } from 'preact';
import { useEffect, useLayoutEffect, useReducer, useRef } from 'preact/hooks';
import { Flow, type Wish } from './flow.ts';
import { Btn, Ico } from './pieces.tsx';
import { counted, Steps, titleOf } from './screens.tsx';
import type { BookingData, Role } from './types.ts';

const here = (): number | null => { const s = history.state as { bk?: number } | null; return typeof s?.bk === 'number' ? s.bk : null; };

/** Really leaving: what was typed goes too, whichever way the visitor went. */
const out = (f: Flow, close: () => void): void => { if (f.dirty) f.drop(); else close(); };

function Panel({ f, dialog, close }: { f: Flow; dialog: { current: HTMLDialogElement | null }; close: () => void }) {
  const [, draw] = useReducer((n: number) => n + 1, 0);
  const head = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const stay = useRef<HTMLDivElement>(null);
  /* listening before the first frame: the booking starts in the same moment */
  useLayoutEffect(() => f.subscribe(() => draw(0)), []);
  /* a new step starts at its top, with its title read out; the code's own field takes the focus itself.
     Before the step is painted: a field tapped at once must not lose the focus to the title again */
  useLayoutEffect(() => { body.current?.scrollTo(0, 0); if (dialog.current?.open && f.step !== 'code') head.current?.focus({ preventScroll: true }); }, [f.step]);
  useEffect(() => { if (f.asking) stay.current?.querySelector('button')?.focus(); }, [f.asking]);
  const leave = (): void => { if (f.leave()) out(f, close); };
  return (
    <dialog class="bk-dialog" ref={dialog} aria-labelledby="bk-h" {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => { if (e.target === dialog.current) { e.preventDefault(); if (f.asking) f.stay(); else leave(); } }}
      onClick={(e) => { if (e.target === dialog.current && !('closedBy' in HTMLDialogElement.prototype)) leave(); }}>
      <div class="bk-panel">
        <header class="bk-head">
          {f.depth > 0 && ['time', 'details', 'doctor', 'code'].includes(f.step) && <button class="bk-x bk-back" type="button" aria-label={f.w('back')} onClick={() => f.back()}><Ico name="arrow-left" /></button>}
          <h2 class="bk-title" id="bk-h" tabIndex={-1} ref={head}>{titleOf(f)}</h2>
          {counted(f) && <span class="bk-count t-num"><span aria-hidden="true">{f.w('frame.count', { n: f.number, total: f.total })}</span><span class="va-sr">{f.w('frame.countSpoken', { n: f.number, total: f.total })}</span></span>}
          <button class="bk-x" type="button" aria-label={f.w('close')} onClick={leave}><Ico name="close" /></button>
        </header>
        <div class="bk-body" ref={body} inert={f.asking}><Steps f={f} /></div>
        {f.asking && (
          <div class="bk-ask" role="alertdialog" aria-labelledby="bk-ask-t" ref={stay}>
            <p id="bk-ask-t">{f.w('frame.leaveTitle')}</p>
            <Btn label={f.w('frame.stay')} onClick={() => f.stay()} />
            <Btn kind="quiet" label={f.w('frame.leave')} onClick={() => f.drop()} />
          </div>
        )}
      </div>
    </dialog>
  );
}

export interface Panels { warm(role: Role | null): void; open(role: Role | null, opener: HTMLElement | null, other: boolean, checkup: string | null, wish?: Wish): void }

export function setup(data: BookingData): Panels {
  const dialog: { current: HTMLDialogElement | null } = { current: null };
  let opener: HTMLElement | null = null;
  let closing = false;
  const shut = (): void => {
    dialog.current?.close();
    opener?.focus({ preventScroll: true });
  };
  /** Closing takes the panel's own entries out of the browser's history again. */
  const close = (): void => {
    const at = here();
    shut();
    if (at !== null) { closing = true; history.go(-(at + 1)); setTimeout(() => { closing = false; }, 400); }
  };
  const flow = new Flow(data, { close, page: false });
  addEventListener('popstate', () => {
    if (closing) { closing = false; return; }
    if (!dialog.current?.open) return;
    const at = here();
    if (at !== null) { flow.popped(at); return; }
    /* the browser went back past the first step: that is "close", and asks like it */
    if (flow.leave()) { out(flow, shut); return; }
    history.pushState({ ...(history.state as object | null), bk: 0 }, '');
  });
  const host = document.createElement('div');
  host.className = 'bk-host';
  document.body.append(host);
  render(<Panel f={flow} dialog={dialog} close={close} />, host);
  return {
    warm: (role) => flow.warm(role),
    open(role, from, other, checkup, wish) {
      opener = from;
      /* one panel at a time: an open menu gives way to booking */
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((x) => { if (x !== dialog.current) x.close(); });
      flow.start(role, other, checkup, wish);
      if (!dialog.current || dialog.current.open) return;
      history.pushState({ ...(history.state as object | null), bk: 0 }, '');
      dialog.current.showModal();
      dialog.current.querySelector<HTMLElement>('#bk-h')?.focus({ preventScroll: true });
    },
  };
}
