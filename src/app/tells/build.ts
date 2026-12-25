import { CELLS } from '@game/board';
import { canBuild, costToBuild, lacking } from '@game/colony';
import { BUILDINGS, type Kind } from '@game/content';
import type { Colony, GameState } from '@game/state';

const EVERY_CELL = Array.from({ length: CELLS }, (_, cell) => cell);
export const canAdd = (state: GameState, colony: Colony, kind: Kind): boolean => EVERY_CELL.some((cell) => canBuild(state, colony, kind, cell));
/** What to do to have one more of a kind, as things are: put it up, or first find the power or the money for it. */
export function toAdd(state: GameState, colony: Colony, kind: Kind): string {
  const name = `a ${BUILDINGS[kind].name.toLowerCase()}`, short = Math.ceil(costToBuild(state, kind) - state.credits);
  if (lacking(state, colony, kind)?.includes('power') === true && canAdd(state, colony, 'solar')) return `Add solar, then ${name}.`;
  return short > 0 ? `Save ${short} more ${short === 1 ? 'credit' : 'credits'} for ${name}.` : `Add ${name}.`;
}
