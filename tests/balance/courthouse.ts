/** Somewhere for tests of the last contract to begin. The robot that plays it is in court.ts. */
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { furnish } from './rammer';

/** Tribunal on day 40, with a colony that is ready to go there. */
export function ready(seed: number, engines = 3): GameState {
  const state = newGame('7', seed), [anvil] = state.rocks;
  furnish(state, engines);
  anvil.stores.ember = 45;
  // Nothing has happened until then. The patrol of day 44 is left out, so that a test has the sky to itself.
  state.tick = 40 * DAY;
  state.court.patrols = 2;
  return state;
}
