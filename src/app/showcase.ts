/** The colony behind the title: busy, well guarded, and with a whole belt that wishes it ill. What happens to it is up to director.ts. */
import { CELLS } from '@game/board';
import { fits } from '@game/colony';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import { newBuilding, type GameState } from '@game/state';

/** Power and air for more than there is, so that no hit puts anything else out. */
const STANDING: readonly Kind[] = ['mine', 'mine', 'mine', 'water', 'refinery', 'solar', 'solar', 'solar', 'solar', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'life', 'turret', 'turret', 'turret', 'vault', 'shield'];
export const PEOPLE = 16;

/** Contract 5a, because its ships fight one another, on a rock that stands alone: no map, no neighbours and no deadline. */
export function showcase(): GameState {
  const state = newGame('5a', 11), [anvil] = state.rocks;
  state.rocks = [anvil];
  state.belt.map = [];
  // Nobody comes of his own accord.
  state.raid.sent = Infinity;
  state.fleet.ships = [];
  if (state.fleet.contempt !== null) state.fleet.contempt.next = null;
  // The hauler comes only half as often, so that it is not in the middle of every fight.
  state.rules = { ...state.rules, deadline: Infinity, haulerEvery: state.rules.haulerEvery * 2 };
  anvil.people = PEOPLE;
  STANDING.forEach((kind, n) => {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell)), cell = open[(n * 5) % open.length];
    if (cell !== undefined) anvil.buildings.push(newBuilding(100 + n, kind, cell, BUILD_TICKS));
  });
  // The hauler has just docked.
  state.tick = 22 * DAY;
  return state;
}
