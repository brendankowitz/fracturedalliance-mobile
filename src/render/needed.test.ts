import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { apply } from '@game/step';
import type { GameState } from '@game/state';
import { neededFor } from './needed';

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
  expect(asked(newGame('2', 4)).sort()).toEqual(['blast', 'hauler', 'raider', 'scout']);
});
