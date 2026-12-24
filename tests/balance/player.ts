/** Players that follow a shopping list, for checking that contracts are neither trivial nor hopeless. */
import { CELLS, touches } from '@game/board';
import { canBuild, fits, isNoisy, lacking } from '@game/colony';
import { DAY, ORE, ORES, REPAIR, type Kind } from '@game/content';
import { apply, step } from '@game/step';
import { contractOf, dayOf, underAttack, type Colony, type GameState } from '@game/state';
import { hauler } from '@game/trade';

/** How good a cell is for a building: near partners, away from people. */
export function worth(colony: Colony, kind: Kind, cell: number): number {
  const beside = (of: Kind): number => colony.buildings.filter((b) => b.kind === of && touches(b.cell, cell)).length;
  const seams = colony.site.seams.filter((s, n) => s !== null && s !== 'ice' && touches(n, cell)).length;
  switch (kind) {
    case 'mine': {
      const seam = colony.site.seams[cell];
      return (seam === null || seam === undefined || seam === 'ice' ? 0 : ORE[seam].price / 9) + 3 * beside('mine') + 5 * beside('refinery') - 9 * beside('habitat');
    }
    case 'refinery': return 5 * beside('mine') + seams - 9 * beside('habitat');
    case 'habitat': return (isNoisy(colony, cell) ? -9 : 3) - seams;
    case 'turret': case 'shield': return colony.buildings.filter((b) => touches(b.cell, cell)).length;
    default: return -seams;
  }
}

export interface Played { readonly state: GameState; readonly day: number; readonly hits: number }

/**
 * Plays to the end, or to a tick. `pause` is how many days the player takes to notice that something can be built.
 * One that `adapts` puts up more solar panels than its list has when the power runs short.
 */
export function play(state: GameState, list: readonly Kind[], pause = 0.5, alert = true, until = Infinity, { adapts = false, keepEmber = 0, also = (): void => undefined }: { readonly adapts?: boolean; readonly keepEmber?: number; readonly also?: (state: GameState) => void } = {}): Played {
  const queue = [...list], [anvil] = state.rocks, { rock } = anvil;
  let hits = 0, ready = 0;
  while (state.result === null && state.tick < until) {
    for (const event of step(state)) if (event.type === 'hit') hits += 1;
    if (state.tick % 15 !== 0) continue;
    also(state);
    if (hauler(state).docked) for (const ore of ORES) apply(state, { type: 'load', rock, ore, crates: Math.max(0, Math.min(5, anvil.stores[ore] - (ore === 'ember' ? keepEmber : 0))) });
    if (anvil.buildings.some((b) => b.hurt) && state.credits < REPAIR) apply(state, { type: 'loan' });
    for (const b of anvil.buildings) if (b.hurt) apply(state, { type: 'repair', rock, cell: b.cell });
    const raiding = underAttack(anvil);
    if (alert && raiding !== anvil.alert) apply(state, { type: 'alert', rock });
    const kind = queue[0];
    if (kind === undefined || !contractOf(state).buildings.includes(kind)) { queue.shift(); continue; }
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell));
    if (open.length === 0) { queue.shift(); continue; }
    const why = lacking(state, anvil, kind);
    if (adapts && kind !== 'solar' && why?.includes('power') === true) queue.unshift('solar');
    if (why !== null) { ready = 0; continue; }
    ready += 15;
    if (ready < pause * DAY) continue;
    const cell = open.sort((a, b) => worth(anvil, kind, b) - worth(anvil, kind, a))[0];
    if (cell !== undefined && canBuild(state, anvil, kind, cell)) apply(state, { type: 'build', rock, kind, cell });
    queue.shift();
    ready = 0;
  }
  return { state, day: dayOf(state), hits };
}

export const ONLY_MINES: readonly Kind[] = ['mine', 'mine', 'mine', 'mine', 'mine'];
export const BALANCED: readonly Kind[] = [
  'mine', 'mine', 'solar', 'habitat', 'mine', 'solar', 'water', 'life', 'habitat', 'mine', 'solar', 'refinery', 'vault', 'habitat', 'mine', 'solar', 'mine', 'refinery',
];
export const GUARDED: readonly Kind[] = [
  'mine', 'mine', 'solar', 'habitat', 'solar', 'turret', 'mine', 'water', 'life', 'habitat', 'solar', 'mine', 'turret', 'solar', 'refinery', 'habitat', 'mine', 'solar', 'turret', 'shield',
];
