/* tray.ts — a cut piece stands where it stood in the picture, and a moved one keeps its foot on the table. */
import { expect, test } from 'vitest';
import { placer, sizes, stand } from '../../../src/components/condition/tray.ts';

const cup = { x: 300, y: 200, w: 80, h: 120 };

test('a piece is placed from the corner of the part of the picture that is shown', () => {
  expect(placer(100, 50)(cup)).toBe('left:calc(200 * var(--u));top:calc(150 * var(--u));width:calc(80 * var(--u));height:calc(120 * var(--u))');
});

test('the browser is told a smaller width on a phone', () => {
  expect(sizes(1000)).toBe('(max-width: 720px) 260px, 550px');
});

test('a thing set down elsewhere keeps its foot where it is put, also when it is drawn larger', () => {
  const foot = { x: cup.x + cup.w / 2, y: cup.y + cup.h }, to = { x: 500, y: 600 };
  expect(stand(foot, to)(cup)).toEqual({ x: 460, y: 480, w: 80, h: 120 });
  const near = stand(foot, to, 1.5)(cup);
  expect([near.x + near.w / 2, near.y + near.h]).toEqual([500, 600]);
  expect(near.w).toBe(120);
});
