import type { Application } from 'pixi.js';
import { Container, Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import type { Art } from './art';
import { BREATH, Flight } from './Flight';
import { OPENING } from './scenes/Opening';

const app = { stage: new Container(), screen: { width: 390, height: 844 } } as unknown as Application;
const art = { later: () => Promise.resolve(Texture.EMPTY), still: () => Texture.EMPTY, glow: Texture.EMPTY, flame: [Texture.EMPTY] } as unknown as Art;

it('begins with the rock alone, also when it is drawn before it moves, and what drifts by comes out of the dark', () => {
  const flight = new Flight(app, art, { war: true, condition: null, gates: [], over: 10, passer: null });
  const [streaks, belt] = app.stage.children[0]?.children[1]?.children ?? [], seen = (): unknown[] => [streaks?.alpha, belt?.alpha];
  expect(belt?.children.length).toBe(12);
  expect(seen()).toEqual([0, 0]);
  flight.update(0.4);
  expect(seen()).toEqual([0.5, 0.5]);
  flight.update(1);
  expect(seen()).toEqual([1, 1]);
  flight.destroy();
});
it('burns from the first moment to the last, a breath every second', () => {
  const flight = new Flight(app, art, { war: false, condition: null, gates: [], over: 8, passer: null }), roars: number[] = [];
  let last = -1;
  for (let now = 0.05; now <= 8; now += 0.05) {
    const { roar } = flight.update(0.05);
    if (roar === null) continue;
    // Each is heard for one second and a half.
    expect(now - last).toBeLessThan(1.1);
    roars.push(roar);
    last = now;
  }
  expect(roars.length).toBeGreaterThanOrEqual(8);
  expect([roars[0] ?? 9, Math.max(...roars), roars.at(-1) ?? 9].map((n) => Math.round(n * 2) / 2)).toEqual([0.5, 1, 0.5]);
  flight.destroy();
});
it('takes its first breath just when the last one of the opening is over', () => {
  const last = Math.max(...OPENING.sounds.filter(({ noise }) => noise === 'roar').map(({ at }) => at));
  expect(OPENING.seconds - last).toBeCloseTo(BREATH);
});
