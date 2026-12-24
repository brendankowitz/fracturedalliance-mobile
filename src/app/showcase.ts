/** The colony behind the title: busy, well guarded, and about to be raided. */
import { CELLS } from '@game/board';
import { fits } from '@game/colony';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import { newBuilding, type GameState } from '@game/state';

const STANDING: readonly Kind[] = ['mine', 'mine', 'mine', 'water', 'refinery', 'solar', 'solar', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'life', 'turret', 'turret', 'turret', 'vault', 'shield'];
export const SHOWCASE_DAYS = 32;

export function showcase(): GameState {
  const state = newGame('2', 11), [anvil] = state.rocks;
  anvil.people = 16;
  STANDING.forEach((kind, n) => {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell)), cell = open[(n * 5) % open.length];
    if (cell !== undefined) anvil.buildings.push(newBuilding(100 + n, kind, cell, BUILD_TICKS));
  });
  state.tick = 21 * DAY - 60;
  return state;
}
