import { beforeAll, expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { colonyAt } from '@game/state';
import { NEW_TALE } from '@game/tale';
import { stormTells } from '../../tells/storm';
import { loadTale, taleWords } from '../told';

beforeAll(loadTale);

it('says to mend the fleet only when a ship is damaged', () => {
  const state = newGame('5a', 4, { ...PLAIN, tale: NEW_TALE }), home = colonyAt(state, 0), { advice } = taleWords().STORM;
  if (home === undefined) throw new Error('no home');
  Object.assign(state.storm, { phase: 'guard', rock: 2 });
  const ship = { id: state.nextId, name: 'Ship', hull: 'fighter' as const, parts: [], whole: 1, at: 0, ready: 0, stays: false, flown: false };
  state.fleet.ships = [ship];
  expect(stormTells.calm?.(state, home)).toBe(advice.ships);
  ship.whole = 0.6;
  expect(stormTells.calm?.(state, home)).toBe(advice.mend);
});
