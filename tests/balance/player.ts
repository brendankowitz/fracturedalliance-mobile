/** Players that follow a shopping list, for checking that contracts are neither trivial nor hopeless. */
import { CELLS, touches } from '@game/board';
import { canBuild, fits, isNoisy, lacking } from '@game/colony';
import { DAY, ORE, ORES, REPAIR, type Kind, type Ore } from '@game/content';
import { apply, step } from '@game/step';
import { contractOf, dayOf, underAttack, type Colony, type GameState } from '@game/state';
import { hauler } from '@game/trade';

/** How good a cell is for a building: near partners, away from people. */
function worth(colony: Colony, kind: Kind, cell: number, want: Ore | undefined): number {
  const beside = (of: Kind): number => colony.buildings.filter((b) => b.kind === of && touches(b.cell, cell)).length;
  const seams = colony.site.seams.filter((s, n) => s !== null && s !== 'ice' && touches(n, cell)).length + 2 * colony.site.seams.filter((s, n) => s === want && touches(n, cell)).length;
  switch (kind) {
    case 'mine': {
      const seam = colony.site.seams[cell];
      return (seam === null || seam === undefined || seam === 'ice' ? 0 : ORE[seam].price / 9) + (seam === want ? 12 : 0) + 3 * beside('mine') + 5 * beside('refinery') - 9 * beside('habitat');
    }
    case 'refinery': return 5 * beside('mine') + 8 * colony.buildings.filter((b) => b.kind === 'mine' && colony.site.seams[b.cell] === want && touches(b.cell, cell)).length + seams - 9 * beside('habitat');
    case 'habitat': return (isNoisy(colony, cell) ? -9 : 3) - seams;
    case 'turret': case 'shield': return colony.buildings.filter((b) => touches(b.cell, cell)).length;
    default: return -seams;
  }
}

export interface Played { readonly state: GameState; readonly day: number; readonly hits: number }

/** What a player does besides building: how they sell, and what they say to whom. */
export interface Manner { readonly manage: (state: GameState) => void; /** The ore they dig first. */ readonly want?: Ore }
export function sellAll(state: GameState): void { if (hauler(state).docked) for (const ore of ORES) apply(state, { type: 'load', rock: 0, ore, crates: 5 }); }

/** Plays to the end, or to a tick. `pause` is how many days the player takes to notice that something can be built. */
export function play(state: GameState, list: readonly Kind[], pause = 0.5, alert = true, until = Infinity, { manage, want }: Manner = { manage: sellAll }): Played {
  const queue = [...list], [anvil] = state.rocks, { rock } = anvil;
  let hits = 0, ready = 0;
  while (state.result === null && state.tick < until) {
    for (const event of step(state)) if (event.type === 'hit') hits += 1;
    if (state.tick % 15 !== 0) continue;
    manage(state);
    if (anvil.buildings.some((b) => b.hurt) && state.credits < REPAIR) apply(state, { type: 'loan' });
    for (const b of anvil.buildings) if (b.hurt) apply(state, { type: 'repair', rock, cell: b.cell });
    const raiding = underAttack(anvil);
    if (alert && raiding !== anvil.alert) apply(state, { type: 'alert', rock });
    const kind = queue[0];
    if (kind === undefined || !contractOf(state).buildings.includes(kind)) { queue.shift(); continue; }
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell));
    if (open.length === 0) { queue.shift(); continue; }
    if (lacking(state, anvil, kind) !== null) { ready = 0; continue; }
    ready += 15;
    if (ready < pause * DAY) continue;
    const cell = open.sort((a, b) => worth(anvil, kind, b, want) - worth(anvil, kind, a, want))[0];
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
