import type { Application } from 'pixi.js';
import { Container, Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import type { Art } from './art';
import { Flight } from './Flight';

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
