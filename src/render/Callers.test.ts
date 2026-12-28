import { Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { scenarioSetup } from '@game/quick';
import { step } from '@game/step';
import { hauler } from '@game/trade';
import type { Art } from './art';
import { Callers } from './Callers';
import type { Lights } from './Lights';

const art = { glow: Texture.EMPTY, turning: () => [Texture.EMPTY] } as unknown as Art, lights = { beam: () => undefined } as unknown as Lights;
it('still shows the ships that cast off to somebody who was looking at the belt meanwhile', () => {
  const state = newGame('2', 5, scenarioSetup('patches'), 'quick'), before = new Callers(art);
  while (!hauler(state).docked) step(state);
  before.draw(state, 0, lights);
  expect(before.view.children).toHaveLength(2);
  while (hauler(state).docked) step(state);
  step(state);
  const after = new Callers(art);
  after.draw(state, 0, lights);
  expect(after.view.children.filter(({ visible }) => visible)).toHaveLength(2);
});
