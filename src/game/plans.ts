/** Plans for the better turrets. They are ordered once, inside a contract, come with a hauler, and are kept for the rest of the charter. */
import { count, list, one, orNull, shape } from './check';
import { costOf, powerOf, supply } from './colony';
import type { Kind } from './content';
import { stuck } from './glue';
import { isClosed } from './owned';
import { isBroken } from './relations';
import { at, colonyAt, contractOf, finished, newBuilding, type Building, type Colony, type GameState } from './state';
import type { System } from './systems';
import { hauler, haulerVisit, untilHauler } from './trade';
import { PLANNED, plansCost } from './turrets';

/** Plans that are paid for and on their way. A hauler that was tied up here when they were ordered knew nothing of them, so `after` is its visit. */
export interface PlansOrder { readonly kind: Kind; readonly after: number | null }
export interface PlansState {
  owned: readonly Kind[];
  coming: readonly PlansOrder[];
  /** When a copy was first bought from Odo, or 0 when that was in an earlier contract. */
  copied: number | null;
}
export type PlansCommand =
  | { readonly type: 'buyPlans'; readonly kind: Kind }
  /** From Odo, for more, and there at once. */
  | { readonly type: 'copyPlans'; readonly kind: Kind }
  /** Makes a twin turret of a pop gun, on the same square. It does not shoot until that is done. */
  | { readonly type: 'upgrade'; readonly rock: number; readonly cell: number };
export type PlansEvent =
  | { readonly type: 'plansOrdered' | 'plansCopied'; readonly kind: Kind }
  /** They have landed. */
  | { readonly type: 'plansLanded'; readonly rock: 0; readonly kinds: readonly Kind[] };

const orderOf = (state: GameState, kind: Kind): PlansOrder | undefined => state.plans.coming.find((order) => order.kind === kind);
export const isComing = (state: GameState, kind: Kind): boolean => orderOf(state, kind) !== undefined;
/** The visit that is too late for an order made now. */
const tooLate = (state: GameState): number | null => (hauler(state).docked ? haulerVisit(state) : null);
/** The ticks until the plans for a kind land, or until they would if they were ordered now. */
export function landsIn(state: GameState, kind: Kind): number {
  const order = orderOf(state, kind);
  return untilHauler(state, order === undefined ? tooLate(state) : order.after);
}
/** Whether the plans for a kind are for sale here, and still to be ordered. */
export const forSale = (state: GameState, kind: Kind): boolean => plansCost(kind) > 0 && contractOf(state).buildings.includes(kind) && !state.plans.owned.includes(kind) && !isComing(state, kind);

export const copyCost = (kind: Kind): number => plansCost(kind) * 1.5;
/** Whether Odo has a copy for us: where he can be called, trusts us at all, and is not the one we are there to break. While an order is on its way he offers none, because that would be money for nothing. */
export function sellsCopy(state: GameState, kind: Kind): boolean {
  const { views, goal } = contractOf(state);
  return forSale(state, kind) && views.includes('comms') && goal.kind !== 'breakOrPeace' && state.relations.trust.hollum > 0 && !isBroken(state, 'hollum');
}

const FROM = 'popgun', TO = 'turret';
export const canUpgrade = (state: GameState, b: Building): boolean => b.kind === FROM && finished(b) && !b.hurt && !isClosed(state, b) && contractOf(state).buildings.includes(TO) && state.plans.owned.includes(TO);
export const upgradeCost = (state: GameState): number => costOf(state, TO) - costOf(state, FROM);
/** Why it cannot be done now, in words for the player. Null when it can. */
export function upgradeLacks(state: GameState, colony: Colony, b: Building): string | null {
  const plan = supply(state, colony, true), power = powerOf(state, TO) - powerOf(state, FROM) - (plan.power - plan.powerUsed), short = Math.ceil(upgradeCost(state) - state.credits);
  return stuck(state, b) ?? (power > 0 && powerOf(state, TO) > 0 ? `Needs ${power} more power` : short > 0 ? `Short ${short} cr` : null);
}

export const plans: System = {
  slice: { name: 'plans', whole: shape<PlansState>({ owned: list(one(...PLANNED)), coming: list(shape<PlansOrder>({ kind: one(...PLANNED), after: orNull(count) })), copied: orNull(count) }) },
  start(state) { state.plans = { owned: [], coming: [], copied: null }; },
  carryIn(state, carry) { state.plans.owned = carry.plans; state.plans.copied = carry.copied ? 0 : null; },
  // What is still on its way when a contract ends is there when the next one begins.
  carryOut: ({ plans: { owned, coming, copied } }) => ({ plans: [...owned, ...coming.map(({ kind }) => kind)], copied: copied !== null }),
  apply(state, command, events) {
    if (command.type === 'buyPlans') {
      const { kind } = command, cost = plansCost(kind);
      if (state.result !== null || !forSale(state, kind) || state.credits < cost) return true;
      state.credits -= cost;
      state.plans.coming = [...state.plans.coming, { kind, after: tooLate(state) }];
      events.push({ type: 'plansOrdered', kind });
      return true;
    }
    if (command.type === 'copyPlans') {
      const { kind } = command, cost = copyCost(kind);
      if (state.result !== null || !sellsCopy(state, kind) || state.credits < cost) return true;
      state.credits -= cost;
      state.plans.owned = [...state.plans.owned, kind];
      state.plans.copied ??= state.tick;
      events.push({ type: 'plansCopied', kind });
      return true;
    }
    if (command.type !== 'upgrade') return false;
    const { rock, cell } = command, colony = colonyAt(state, rock), old = colony === undefined ? undefined : at(colony, cell);
    if (state.result !== null || colony?.owner !== 'us' || old === undefined || !canUpgrade(state, old) || upgradeLacks(state, colony, old) !== null) return true;
    state.credits -= upgradeCost(state);
    // It keeps its place in the queue for power and workers.
    colony.buildings = colony.buildings.map((b) => (b === old ? { ...newBuilding(state.nextId, TO, cell), aim: old.aim, ...(old.gift === true && { gift: true }) } : b));
    state.nextId += 1;
    events.push({ type: 'placed', rock, cell });
    return true;
  },
  step(state, events) {
    const { owned, coming } = state.plans;
    if (coming.length === 0 || !hauler(state).docked) return;
    const visit = haulerVisit(state), here = coming.filter(({ after }) => after !== visit), kinds = here.map(({ kind }) => kind);
    if (here.length === 0) return;
    state.plans = { ...state.plans, owned: [...owned, ...kinds], coming: coming.filter((order) => !here.includes(order)) };
    events.push({ type: 'plansLanded', rock: 0, kinds });
  },
};
