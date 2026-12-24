import { Sprite, Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import { isLit, Kitchen, wispAt } from './canteen';

const times = Array.from({ length: 960 }, (_, n) => n / 60);
it('has a sign that is nearly always lit, and fails twice in a round without trembling', () => {
  const lit = times.map(isLit), changes = lit.filter((on, n) => n > 0 && on !== lit[n - 1]).length;
  expect(lit.filter((on) => !on).length / lit.length).toBeLessThan(0.1);
  // Two rounds, and in each it goes out twice.
  expect(changes).toBe(8);
});
it('holds each pose of the steam, and lets every wisp fade before it starts again', () => {
  for (let n = 0; n < 3; n += 1) {
    const poses = times.map((time) => wispAt(time, n));
    expect(new Set(poses.slice(0, 60).map(({ y }) => y)).size).toBeLessThanOrEqual(7);
    for (const [at, now] of poses.entries()) { const before = poses[at - 1]; if (before !== undefined && now.y > before.y) expect(before.alpha + now.alpha).toBeLessThan(0.2); }
  }
});
it('goes dark and cold when nobody cooks, and only shines with less movement', () => {
  const dark = new Sprite(Texture.EMPTY), kitchen = new Kitchen(dark, Texture.EMPTY), steam = kitchen.view.children.filter((child) => child !== dark);
  for (const time of times) {
    kitchen.pose(time, false, false);
    expect([dark.visible, steam.some(({ visible }) => visible)]).toEqual([true, false]);
    kitchen.pose(time, true, true);
    expect([dark.visible, steam.some(({ visible }) => visible)]).toEqual([false, false]);
  }
  kitchen.pose(0, true, false);
  expect(steam.every(({ visible }) => visible)).toBe(true);
});
