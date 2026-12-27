/** Putting up a building for somebody else, where it does the most good. */
import { CELLS, touches } from './board';
import { fits, housesHere, powerOf, roomIn, supply, tightest } from './colony';
import { BUILD_TICKS, HOUSING, ORE, type Kind } from './content';
import { newBuilding, type Colony, type GameState } from './state';

/** How good a square is: mines on what pays best and out of earshot, homes away from the noise, and nothing on ground that a refinery could use. */
function worth(state: GameState, colony: Colony, kind: Kind, cell: number): number {
  const { seams } = colony.site, seam = seams[cell], ores = seams.filter((other, n) => other !== null && other !== 'ice' && touches(n, cell)).length;
  if (kind === 'mine') return seam === null || seam === undefined || seam === 'ice' ? 0 : ORE[seam].price - 20 * colony.buildings.filter((b) => b.kind === 'habitat' && touches(b.cell, cell)).length;
  if (kind === 'refinery') return colony.buildings.filter((b) => b.kind === 'mine' && touches(b.cell, cell)).length;
  return (kind === 'habitat' && housesHere(state, colony, cell) < HOUSING ? -9 : 0) - ores;
}
const placeFor = (state: GameState, colony: Colony, kind: Kind): number | undefined =>
  Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, colony, kind, cell)).sort((a, b) => worth(state, colony, kind, b) - worth(state, colony, kind, a))[0];

/** A finished one, which cost nothing and so pays nothing when it is scrapped. Returns its square, or null when there is no ground for it. */
export function raise(state: GameState, colony: Colony, kind: Kind): number | null {
  const cell = placeFor(state, colony, kind);
  if (cell === undefined) return null;
  colony.buildings.push({ ...newBuilding(state.nextId, kind, cell, BUILD_TICKS), gift: true });
  state.nextId += 1;
  return cell;
}

/** What a colony could use most: power that is nearly gone, then whatever keeps it small, and then a bigger store. */
export function mostWanted(state: GameState, colony: Colony): readonly Kind[] {
  const plan = supply(state, colony, true), spare = plan.power - plan.powerUsed, small: Kind = ({ housing: 'habitat', air: 'life', water: 'water' } as const)[tightest(plan)];
  if (spare < powerOf(state, 'habitat')) return ['solar', 'vault'];
  return [...(roomIn(plan) <= colony.people + HOUSING ? [small, 'habitat' as const] : []), 'vault', 'solar'];
}
