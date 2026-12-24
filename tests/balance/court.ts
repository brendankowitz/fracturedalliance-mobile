/** The last contract, for the tests and robots that play it. */
import { newGame } from '@game/newGame';
import { DAY } from '@game/content';
import type { GameState } from '@game/state';
import { furnish } from './rammer';

/** Tribunal on day 40, with a colony that is ready to go there. */
export function ready(seed: number, engines = 3): GameState {
  const state = newGame('7', seed), [anvil] = state.rocks;
  furnish(state, engines);
  anvil.stores.ember = 45;
  // Nothing has happened until then, so the first two patrols are behind us.
  state.tick = 40 * DAY;
  state.court.patrols = 2;
  return state;
}
