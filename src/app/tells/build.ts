import { CELLS, touches } from '@game/board';
import { canBuild, costToBuild, doubledMines, fits, lacking, supply } from '@game/colony';
import { BUILDINGS, REFINERY_REACH, type Kind } from '@game/content';
import { contractOf, type Colony, type GameState } from '@game/state';

const EVERY_CELL = Array.from({ length: CELLS }, (_, cell) => cell);
export const canAdd = (state: GameState, colony: Colony, kind: Kind): boolean => EVERY_CELL.some((cell) => canBuild(state, colony, kind, cell));
const groundFor = (state: GameState, colony: Colony, kind: Kind): readonly number[] => EVERY_CELL.filter((cell) => fits(state, colony, kind, cell));
export const hasCrew = (state: GameState, colony: Colony, kind: Kind): boolean => colony.people - supply(state, colony, true).workersUsed >= BUILDINGS[kind].workers;
/** What to do to have one more of a kind, as things are: put it up, or first find the power or the money for it. Null when there is no ground for it, nobody to run it, or no plans. */
export function toAdd(state: GameState, colony: Colony, kind: Kind): string | null {
  const name = kind === 'solar' ? 'solar' : `a ${BUILDINGS[kind].name.toLowerCase()}`, ground = groundFor(state, colony, kind), lacks = lacking(state, colony, kind);
  if (!contractOf(state).buildings.includes(kind) || ground.length === 0 || !hasCrew(state, colony, kind) || lacks === 'Needs the plans' || lacks?.startsWith('From day') === true) return null;
  if (lacks?.includes('power') === true) {
    // The solar must not take the only place there is.
    if (!groundFor(state, colony, 'solar').some((cell) => ground.some((other) => other !== cell))) return null;
    return canAdd(state, colony, 'solar') ? `Add solar, then ${name}.` : toAdd(state, colony, 'solar');
  }
  const short = Math.ceil(costToBuild(state, kind) - state.credits);
  return short > 0 ? `Save ${short} more ${short === 1 ? 'credit' : 'credits'} for ${name}.` : `Add ${name}.`;
}
/** Whether there is ground for a refinery beside as many mines as it doubles, away from the housing, and people to run it. For the same two workers it brings twice what another mine does. */
export function refineryPays(state: GameState, colony: Colony): boolean {
  const doubled = doubledMines(colony), beside = (cell: number, kind: Kind): number => colony.buildings.filter((b) => b.kind === kind && !doubled.has(b.id) && touches(b.cell, cell)).length;
  return hasCrew(state, colony, 'refinery') && groundFor(state, colony, 'refinery').some((cell) => beside(cell, 'mine') >= REFINERY_REACH && beside(cell, 'habitat') === 0);
}
