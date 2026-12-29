/* way-in.ts — when the way in plays (WayIn.astro, timeline B). The page's CSS draws the finished state; this only adds "not yet"
   (is-wait) while the photographs are still below the screen, and starts the sequence once (is-play) as they come into
   view. It never holds anything back: a page opened further down, a jump past the section, less motion or the lite tier show
   the way whole at once, and when the section leaves the screen before the end, the sequence is simply over. */
import { env, onEnvChange } from '../../scripts/env';

export function mountWayIn(): void {
  const sec = document.querySelector<HTMLElement>('[data-wi]');
  const scene = sec?.querySelector<HTMLElement>('.wi-scene');
  if (!sec || !scene || env.reduce || env.lite) return;
  /* only what a visitor has not seen yet may wait */
  if (scene.getBoundingClientRect().top < window.innerHeight * 0.9) return;
  sec.classList.add('is-wait');

  const done = (): void => { io.disconnect(); clearTimeout(end); sec.classList.remove('is-wait', 'is-play'); };
  let end = 0;
  const io = new IntersectionObserver((list) => {
    const en = list[list.length - 1]!;
    const playing = sec.classList.contains('is-play');
    if (!en.isIntersecting) { if (playing || en.boundingClientRect.top < 0) done(); return; }
    /* two fifths of the scene, or of a screen that is lower than it is: the photographs are then nearly all there */
    if (playing) return;
    if (en.intersectionRatio >= 0.4 || en.intersectionRect.height >= window.innerHeight * 0.4) {
      sec.classList.replace('is-wait', 'is-play');
      end = window.setTimeout(done, 1500);
    } else if (en.boundingClientRect.top < 0) done();       // jumped past, and coming back from below: the way is whole
  }, { threshold: [0, 0.2, 0.3, 0.4, 0.5, 0.6] });
  io.observe(scene);
  onEnvChange(() => { if (env.reduce) done(); });
}
