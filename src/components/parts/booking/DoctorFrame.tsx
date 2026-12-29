/* DoctorFrame.tsx — a doctor as the booking shows them: a piece of their own desk, their photograph on it, and the engraved nameplate that carries the
   name; below it, what a patient compares. The server draws the same frames into /book's first paint (templates/Book.astro), so
   nothing moves when the steps arrive. What stands at the foot of a frame (times, a telephone, the week's hours) is the caller's. */
import type { ComponentChildren } from 'preact';
import type { BookingData, BookingDoctor, Scene, ScenePicture } from './types.ts';

const Pic = ({ p, cls }: { p: ScenePicture; cls?: string }) => (
  <picture class={cls} style={p.at}><source type="image/avif" srcset={p.avif} sizes={p.sizes} /><img src={p.src} width={p.w} height={p.h} alt="" decoding="async" /></picture>
);

/** A desk in an alcove; what else lies on it comes as children, in the scene's own measure. */
export function DeskPicture({ scene, class: cls, children }: { scene: Scene; class: string; children?: ComponentChildren }) {
  return (
    <span class={`bk-scene ${cls}`} style={`--wall:${scene.wall}`} aria-hidden="true">
      <span class="bk-desk">
        <Pic p={scene.room} cls="bk-room" /><Pic p={scene.light} cls="bk-light" />
        {scene.things.map((t) => <Pic p={t} {...(t.cast && { cls: 'bk-cast' })} />)}
        {children}
      </span>
      <span class="bk-dusk" />
    </span>
  );
}
/** A piece of the doctor's own desk: on their frame, and behind the slip once they are chosen. */
export const DeskScene = ({ d }: { d: BookingDoctor }) => <DeskPicture scene={d.scene} class={`bk-scene--${d.role}`} />;

export function DoctorFrame({ data, d, fee, off, children }: { data: BookingData; d: BookingDoctor; /** null: not known yet; undefined: not said */ fee?: string | null; off?: boolean; children?: ComponentChildren }) {
  const { nameplate } = data;
  return (
    <div class={`bk-doc${off ? ' is-off' : ''}`} role="group" aria-labelledby={`bk-doc-${d.role}`}>
      <DeskScene d={d} />
      {d.face && <picture class="bk-face" aria-hidden="true"><source type="image/avif" srcset={d.face.avif} sizes="164px" /><img src={d.face.src} srcset={d.face.webp} sizes="164px" width={d.face.w} height={d.face.h} alt="" decoding="async" /></picture>}
      <span class={`bk-plate bk-plate--${d.role}${[...d.full].filter((c) => !/\p{M}/u.test(c)).length > 20 ? ' is-long' : ''}`}>
        <picture aria-hidden="true"><source type="image/avif" srcset={nameplate.avif} sizes="300px" /><img src={nameplate.src} width={nameplate.w} height={nameplate.h} alt="" decoding="async" /></picture>
        <span class="sl-name" id={`bk-doc-${d.role}`}>{d.full}</span>
      </span>
      <p class="bk-doc-t">
        <span class="bk-doc-r">{d.specialty}</span>
        <span class="bk-doc-r bk-doc-y"><span>{d.years}</span>{fee ? <b class="bk-doc-f t-num">{fee}</b> : fee === null && <i class="bk-bar bk-bar--fee" aria-hidden="true" />}</span>
      </p>
      <div class="bk-doc-do">{children}</div>
    </div>
  );
}
