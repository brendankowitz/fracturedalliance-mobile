/** Plans for the better turrets. They are bought once, inside a contract, and kept for the rest of the charter. */
import { list, one, shape } from './check';
import { costOf, powerOf, supply } from './colony';
import type { Kind } from './content';
import { at, colonyAt, contractOf, finished, newBuilding, type Building, type Colony, type GameState } from './state';
import type { System } from './systems';
import { PLANNED, plansCost } from './turrets';

export interface PlansState { owned: readonly Kind[] }
export type PlansCommand =
  | { readonly type: 'buyPlans'; readonly kind: Kind }
  /** Makes a twin turret of a pop gun, on the same square. It does not shoot until that is done. */
  | { readonly type: 'upgrade'; readonly rock: number; readonly cell: number };
export type PlansEvent = { readonly type: 'planned'; readonly kind: Kind };

/** Whether the plans for a kind are for sale here, and still to be bought. */
export const forSale = (state: GameState, kind: Kind): boolean => plansCost(kind) > 0 && contractOf(state).buildings.includes(kind) && !state.plans.owned.includes(kind);

const FROM = 'popgun', TO = 'turret';
export const canUpgrade = (state: GameState, b: Building): boolean => b.kind === FROM && finished(b) && !b.hurt && contractOf(state).buildings.includes(TO) && state.plans.owned.includes(TO);
export const upgradeCost = (state: GameState): number => costOf(state, TO) - costOf(state, FROM);
/** Why it cannot be done now, in words for the player. Null when it can. */
export function upgradeLacks(state: GameState, colony: Colony): string | null {
  const plan = supply(state, colony, true), power = powerOf(state, TO) - powerOf(state, FROM) - (plan.power - plan.powerUsed), short = Math.ceil(upgradeCost(state) - state.credits);
  return power > 0 && powerOf(state, TO) > 0 ? `Needs ${power} more power` : short > 0 ? `Short ${short} cr` : null;
}

export const plans: System = {
  slice: { name: 'plans', whole: shape<PlansState>({ owned: list(one(...PLANNED)) }) },
  start(state) { state.plans = { owned: [] }; },
  carryIn(state, carry) { state.plans.owned = carry.plans; },
  carryOut: (state) => ({ plans: state.plans.owned }),
  apply(state, command, events) {
    if (command.type === 'buyPlans') {
      const { kind } = command, cost = plansCost(kind);
      if (state.result !== null || !forSale(state, kind) || state.credits < cost) return true;
      state.credits -= cost;
      state.plans.owned = [...state.plans.owned, kind];
      events.push({ type: 'planned', kind });
      return true;
    }
    if (command.type !== 'upgrade') return false;
    const { rock, cell } = command, colony = colonyAt(state, rock), old = colony === undefined ? undefined : at(colony, cell);
    if (state.result !== null || colony?.owner !== 'us' || old === undefined || !canUpgrade(state, old) || upgradeLacks(state, colony) !== null) return true;
    state.credits -= upgradeCost(state);
    // It keeps its place in the queue for power and workers.
    colony.buildings = colony.buildings.map((b) => (b === old ? { ...newBuilding(state.nextId, TO, cell), aim: old.aim, ...(old.gift === true && { gift: true }) } : b));
    state.nextId += 1;
    events.push({ type: 'placed', rock, cell });
    return true;
  },
  step: () => undefined,
};
