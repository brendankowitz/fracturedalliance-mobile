import { expect, it } from 'vitest';
import type { Texture } from 'pixi.js';
import { DAY, HAULER } from '@game/content';
import { newGame } from '@game/newGame';
import { apply } from '@game/step';
import { newBuilding, type Colony, type GameState } from '@game/state';
import { neededFor } from './needed';
import { DEPART } from './paths';

/** The sheets that the graphics chip is to have by now. */
const soon = (state: GameState): string[] => neededFor(state, { turning: (name) => [{ label: name } as unknown as Texture], strip: (name) => [{ label: name } as unknown as Texture] }).flatMap(({ frames, soon: now }) => (now ? frames.map(({ label }) => label ?? '') : []));
const asked = (state: GameState): string[] => {
  const names: string[] = [];
  neededFor(state, { turning: (name) => { names.push(name); return []; }, strip: (name) => { names.push(name); return []; } });
  return names;
};

it('asks for a hull as soon as it is on order, and for the gunship long before it comes', () => {
  const state = newGame('5a', 4);
  state.credits = 5000;
  expect(asked(state)).toEqual(expect.arrayContaining(['scout', 'contempt', 'trail']));
  expect(asked(state)).not.toContain('bastion');
  apply(state, { type: 'buildShip', rock: 0, hull: 'bastion', parts: [] });
  expect(asked(state)).toContain('bastion');
});
it('asks for every warhead where there are silos, and for little where there is no war', () => {
  expect(asked(newGame('5b', 4))).toEqual(expect.arrayContaining(['blast', 'scatter', 'burner', 'breaker', 'decoy', 'fire']));
  expect(asked(newGame('5b', 4))).toEqual(expect.arrayContaining(['popgun', 'turret', 'catcher']));
  expect(asked(newGame('2', 4)).sort()).toEqual(['blast', 'docking', 'popgun', 'raider', 'scout']);
});
it('keeps the big ones off the graphics chip until they are due', () => {
  const state = newGame('5b', 4), hunted = newGame('5a', 4);
  expect(soon(state)).not.toContain('scatter');
  expect(soon(state)).not.toContain('docking');
  state.barrage.stock.scatter = 1;
  expect(soon(state)).toContain('scatter');
  expect(soon(state)).toContain('blast');
  state.tick = (HAULER.first - 2) * DAY;
  expect(soon(state)).toContain('docking');
  // Nobody looks at the hauler while our missiles come down somewhere else.
  const elsewhere = state.rocks.find(({ rock }) => rock !== 0);
  elsewhere?.missiles.push({ warhead: 'burner' } as Colony['missiles'][number]);
  expect(soon(state)).not.toContain('docking');
  expect(soon(state)).toContain('burner');
  expect(soon(hunted)).not.toContain('contempt');
  if (hunted.fleet.contempt !== null) hunted.fleet.contempt.next = null;
  expect(soon(hunted)).toContain('contempt');
});
it('keeps the hauler on the graphics chip while it turns away from a rock that takes off, and no longer', () => {
  const state = newGame('4', 4), since = (HAULER.first - 1) * DAY - 60;
  state.burn.flight = { x: 0, y: 0, beside: null, since, pace: 0.01, stalled: null };
  const seen = [1, DEPART - 1, DEPART + 1].map((after) => { state.tick = since + after; return soon(state).includes('docking'); });
  expect(seen).toEqual([true, true, false]);
});
it('fetches the turrets that can be built, but gives the graphics chip only those that stand somewhere', () => {
  const state = newGame('5b', 4);
  for (const { buildings } of state.rocks) buildings.splice(0, buildings.length, ...buildings.filter(({ kind }) => kind !== 'popgun' && kind !== 'turret' && kind !== 'catcher'));
  expect(asked(state)).toEqual(expect.arrayContaining(['popgun']));
  expect(soon(state)).not.toContain('popgun');
  state.rocks[0].buildings.push(newBuilding(900, 'popgun', 30));
  expect(soon(state)).toContain('popgun');
});
