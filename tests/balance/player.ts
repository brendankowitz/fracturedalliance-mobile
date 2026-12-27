/** Players that follow a shopping list, for checking that contracts are neither trivial nor hopeless. */
import { CELLS, touches } from '@game/board';
import { canBuild, costOf, fits, isNoisy, lacking, powerOf, roomIn, supply, tightest } from '@game/colony';
import { BUILDINGS, DAY, ORE, ORES, type Kind, type Ore } from '@game/content';
import { canUpgrade, upgradeCost } from '@game/plans';
import { apply, step } from '@game/step';
import { contractOf, dayOf, underAttack, type Colony, type GameState } from '@game/state';
import { hauler } from '@game/trade';
import { hasPlans, isTurret, plansCost } from '@game/turrets';

/** How good a cell is for a building: near partners, away from people. */
export function worth(colony: Colony, kind: Kind, cell: number, want?: Ore): number {
  const beside = (of: Kind): number => colony.buildings.filter((b) => b.kind === of && touches(b.cell, cell)).length;
  const seams = colony.site.seams.filter((s, n) => s !== null && s !== 'ice' && touches(n, cell)).length + 2 * colony.site.seams.filter((s, n) => s === want && touches(n, cell)).length;
  switch (kind) {
    case 'mine': {
      const seam = colony.site.seams[cell];
      return (seam === null || seam === undefined || seam === 'ice' ? 0 : ORE[seam].price / 9) + (seam === want ? 12 : 0) + 3 * beside('mine') + 5 * beside('refinery') - 9 * beside('habitat');
    }
    case 'refinery': return 5 * beside('mine') + 8 * colony.buildings.filter((b) => b.kind === 'mine' && colony.site.seams[b.cell] === want && touches(b.cell, cell)).length + seams - 9 * beside('habitat');
    case 'canteen': return 6 * Math.min(2, beside('habitat')) - seams;
    case 'habitat': return (isNoisy(colony, cell) ? -9 : 3) - seams;
    case 'popgun': case 'turret': case 'catcher': case 'shield': return colony.buildings.filter((b) => touches(b.cell, cell)).length;
    default: return -seams;
  }
}

/** What to build before this, or null when it can go up or only takes waiting for. */
export function neededFirst(state: GameState, colony: Colony, kind: Kind): Kind | null {
  const plan = supply(state, colony, true), power = (what: Kind): boolean => powerOf(state, what) > plan.power - plan.powerUsed;
  if (kind !== 'solar' && powerOf(state, kind) > 0 && power(kind)) return 'solar';
  if (BUILDINGS[kind].workers <= colony.people - plan.workersUsed || roomIn(plan) > colony.people) return null;
  const more: Kind = { housing: 'habitat', air: 'life', water: 'water' }[tightest(plan)] as Kind;
  if (more === kind || !Array.from({ length: CELLS }, (_, cell) => cell).some((cell) => fits(state, colony, more, cell))) return null;
  return power(more) ? 'solar' : more;
}

/** Somebody who has a pop gun and orders the plans for a kind from this day on, and then puts twins where the pop guns are. The others do without. */
export function planner(from = 1, kind: 'turret' | 'catcher' = 'turret'): (state: GameState) => void {
  return (state) => {
    const [anvil] = state.rocks;
    if (dayOf(state) >= from && anvil.buildings.some(isTurret) && state.credits >= plansCost(kind) + 60) apply(state, { type: 'buyPlans', kind });
    const old = anvil.buildings.find((b) => canUpgrade(state, b));
    if (old !== undefined && !underAttack(anvil) && state.credits >= upgradeCost(state) + 100) apply(state, { type: 'upgrade', rock: 0, cell: old.cell });
  };
}

/** What stands there to shoot at ships, counted in twin turrets. */
export const gunsOf = ({ buildings }: Colony): number => buildings.reduce((sum, { kind, on }) => sum + (on ? { turret: 1, popgun: 0.5 }[kind as string] ?? 0 : 0), 0);
/** Without the plans, two pop guns do the work of a twin turret. Nothing does that of a catcher, so the next thing on the list goes first. */
export function makeDo(state: GameState, queue: Kind[]): void {
  if (queue[0] === 'turret' && !hasPlans(state, 'turret') && contractOf(state).buildings.includes('popgun')) queue.splice(0, 1, 'popgun', 'popgun');
  const [first, next] = queue;
  if (first !== undefined && next !== undefined && !hasPlans(state, first)) queue.splice(0, 2, next, first);
}

export interface Played { readonly state: GameState; readonly day: number; readonly hits: number }

/** What a player does besides building: how they sell, and what they say to whom. */
export interface Manner { readonly manage: (state: GameState) => void; /** The ore they dig first, for as long as they want it. */ readonly want?: (state: GameState) => Ore | undefined; /** Builds first whatever the next building is short of, as anybody would who reads the button. */ readonly sensible?: boolean; /** Puts up more solar panels than its list has when the power runs short. */ readonly adapts?: boolean; /** Cells that only an engine is put on. */ readonly spare?: readonly number[]; /** Credits not to build with. */ readonly keeps?: (state: GameState) => number }
export function sellAll(state: GameState, but: Ore | null = null): void { if (hauler(state).docked) for (const ore of ORES) if (ore !== but) apply(state, { type: 'load', rock: 0, ore, crates: 5 }); }

/** Sells everything, and does this as well, before it. One that `adapts` puts up more solar panels than its list has when the power runs short. */
export const besides = (also: (state: GameState) => void, adapts = false): Manner => ({ manage: (state) => { also(state); sellAll(state); }, adapts });

/** Plays to the end, or to a tick. `pause` is how many days the player takes to notice that something can be built. */
export function play(state: GameState, list: readonly Kind[], pause = 0.5, alert = true, until = Infinity, { manage, want, sensible = false, adapts = false, spare = [], keeps = () => 0 }: Manner = { manage: sellAll }): Played {
  const queue = [...list], [anvil] = state.rocks, { rock } = anvil;
  let hits = 0, ready = 0;
  while (state.result === null && state.tick < until) {
    for (const event of step(state)) if (event.type === 'hit') hits += 1;
    if (state.tick % 15 !== 0) continue;
    manage(state);
    if (anvil.buildings.some((b) => b.hurt) && state.credits < state.rules.repairCost) apply(state, { type: 'loan' });
    for (const b of anvil.buildings) if (b.hurt) apply(state, { type: 'repair', rock, cell: b.cell });
    const raiding = underAttack(anvil);
    if (alert && raiding !== anvil.alert) apply(state, { type: 'alert', rock });
    makeDo(state, queue);
    const kind = queue[0];
    if (kind === undefined || !contractOf(state).buildings.includes(kind)) { queue.shift(); continue; }
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell) && (kind === 'engine' || !spare.includes(cell)));
    if (open.length === 0) { queue.shift(); continue; }
    const first = sensible ? neededFirst(state, anvil, kind) : null;
    if (first !== null) { queue.unshift(first); ready = 0; continue; }
    const why = lacking(state, anvil, kind);
    if (adapts && kind !== 'solar' && why?.includes('power') === true) queue.unshift('solar');
    if (why !== null || state.credits - costOf(state, kind) < keeps(state)) { ready = 0; continue; }
    ready += 15;
    if (ready < pause * DAY) continue;
    const cell = open.sort((a, b) => worth(anvil, kind, b, want?.(state)) - worth(anvil, kind, a, want?.(state)))[0];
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
