/** What a contract asks for, in words, and how far along it is. */
import { ORE } from './content';
import type { Goal } from './contracts';
import { contractOf, dayOf, type GameState } from './state';

/** As an instruction, to be followed by "by day 100". */
export function goalLine(goal: Goal): string {
  switch (goal.kind) {
    case 'ship': return `Ship ${goal.crates} crates`;
    case 'shipOre': return `Ship ${goal.crates} crates of ${ORE[goal.ore].name.toLowerCase()}`;
    case 'orders': return `Fill ${goal.orders} special orders`;
    case 'survive': return Number.isFinite(goal.days) ? `Last ${goal.days} days` : 'Last as long as you can';
    case 'haulers': return 'Fill every hauler';
    case 'destroyShip': return `Destroy the ${goal.ship}`;
    case 'barrage': return `Flatten ${goal.buildings} buildings in one barrage`;
    case 'breakOrPeace': return `Break one side, or reach trust ${goal.trust} with both`;
    case 'reach': return `Reach the ${goal.place}`;
  }
}

export interface Progress { readonly done: number; readonly of: number; readonly text: string }
/** The goal is met when `done` reaches `of`. */
export function goalOf(state: GameState): Progress {
  const { goal } = contractOf(state), { relations } = state;
  switch (goal.kind) {
    case 'ship': return { done: state.shipped, of: goal.crates, text: `Shipped ${state.shipped} of ${goal.crates} crates` };
    case 'shipOre': {
      const done = state.shippedOf[goal.ore];
      return { done, of: goal.crates, text: `Shipped ${done} of ${goal.crates} ${ORE[goal.ore].name.toLowerCase()}` };
    }
    case 'orders': return { done: state.orders.filled, of: goal.orders, text: `Filled ${state.orders.filled} of ${goal.orders} orders` };
    case 'survive': return { done: dayOf(state) - 1, of: goal.days, text: `Lasted ${dayOf(state) - 1} days` };
    case 'haulers': return { done: state.quick.filled, of: Infinity, text: `Filled ${state.quick.filled} ${state.quick.filled === 1 ? 'hauler' : 'haulers'}` };
    case 'destroyShip': {
      const done = state.fleet.sunk.includes(goal.ship) ? 1 : 0;
      return { done, of: 1, text: done === 1 ? `The ${goal.ship} is gone` : goalLine(goal) };
    }
    case 'barrage': return { done: state.barrage.best, of: goal.buildings, text: `Best barrage: ${state.barrage.best} of ${goal.buildings} buildings` };
    case 'breakOrPeace': {
      const sides = ['hollum', 'grund'] as const, least = Math.min(...sides.map((who) => relations.trust[who]));
      const broken = sides.filter((who) => relations.broken.includes(who));
      if (broken.length > 0) return { done: goal.trust, of: goal.trust, text: broken.length > 1 ? 'Both commands are broken' : `${broken[0] === 'hollum' ? 'Odo' : 'The Elder'}’s command is broken` };
      return { done: least, of: goal.trust, text: `Trust with both: ${least} of ${goal.trust}` };
    }
    case 'reach': {
      const done = state.belt.reached.includes(goal.place) ? 1 : 0;
      return { done, of: 1, text: done === 1 ? `At the ${goal.place}` : goalLine(goal) };
    }
  }
}
