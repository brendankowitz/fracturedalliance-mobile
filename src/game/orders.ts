/**
 * Special orders: so many crates of one ore for one buyer, by a certain day. They are loaded straight from Anvil's
 * store, whether or not the hauler is in. Every buyer pays more than the hauler.
 */
import { bank } from './colony';
import { count, flag, list, one, shape } from './check';
import { DAY, ORE, ORES, type Ore } from './content';
import { changeTrust, forgetCalls, hasLeft, isBroken, ring, RIVALS, speak } from './relations';
import { mixSeed } from './rng';
import { contractOf, type GameState, type Rival } from './state';
import type { GameEvent, System } from './systems';
import { priceOf, shipOne } from './trade';

/** An order as a contract plans it. */
export interface OrderPlan {
  /** The day it arrives. */
  readonly day: number;
  readonly who: Rival;
  readonly ore: Ore;
  readonly crates: number;
  /** How long it stays open. */
  readonly days: number;
}
export interface Order {
  readonly id: number;
  readonly who: Rival;
  readonly ore: Ore;
  readonly crates: number;
  sent: number;
  /** How many of those a debtor's creditors had a claim on, so that the buyer's money for them goes elsewhere. */
  unpaid: number;
  pay: number;
  /** The tick it runs out. */
  readonly due: number;
  /** Whether somebody else's was filled while it waited. */
  passed: boolean;
}
export interface OrdersState {
  filled: number;
  /** How many of the contract's own have arrived. */
  made: number;
  open: Order[];
}
export interface OrdersCommand { readonly type: 'deliver'; readonly rock: number; readonly order: number; readonly crates: number }
export type OrdersEvent =
  | { readonly type: 'ordered' | 'orderMissed'; readonly who: Rival }
  /** One crate has gone to a buyer. */
  | { readonly type: 'sent'; readonly rock: number; readonly who: Rival; readonly ore: Ore }
  | { readonly type: 'orderFilled'; readonly who: Rival; readonly pay: number };

/** What a buyer pays, as a share of the usual price of the crates. */
const PREMIUM = 1.5;
const inFives = (credits: number): number => Math.round(credits / 5) * 5;
/** What the hauler would give for the same crates at today's price. */
export const haulerPays = (state: GameState, { ore, crates }: Pick<Order, 'ore' | 'crates'>): number => Math.round(priceOf(state, ore) * crates);
export const orderOf = (state: GameState, who: Rival): Order | undefined => state.orders.open.find((order) => order.who === who);

function arrive(state: GameState, { who, ore, crates, days }: OrderPlan, events: GameEvent[]): void {
  const { orders } = state, id = orders.made;
  orders.made += 1;
  if (isBroken(state, who) || hasLeft(state, who)) return;
  // A crate or two either way, so that no two charters ask for quite the same.
  const wants = crates + (mixSeed(state.seed, 500 + id) % 3) - 1;
  orders.open.push({ id, who, ore, crates: wants, sent: 0, unpaid: 0, pay: inFives(wants * ORE[ore].price * PREMIUM), due: state.tick + days * DAY, passed: false });
  events.push({ type: 'ordered', who });
  ring(state, who, 'orderOffer', events);
}

function close(state: GameState, order: Order): void {
  state.orders.open = state.orders.open.filter((other) => other !== order);
  forgetCalls(state, order.who, 'orderOffer');
}

/** What filling it will bring. What a debtor's creditors had a claim on is paid to them. */
export const payFor = ({ pay, unpaid, crates }: Order): number => Math.round(pay * (1 - unpaid / crates));

function deliver(state: GameState, { order: id, crates }: OrdersCommand, events: GameEvent[]): void {
  const order = state.orders.open.find((other) => other.id === id), [{ stores, rock }] = state.rocks;
  if (order === undefined) return;
  for (let n = Math.min(crates, stores[order.ore], order.crates - order.sent); n > 0; n -= 1) {
    stores[order.ore] -= 1;
    order.sent += 1;
    // It is shipped all the same, whoever pays for it, and a debtor's creditors take their share of this too.
    if (!shipOne(state, order.ore, false)) order.unpaid += 1;
    events.push({ type: 'sent', rock, who: order.who, ore: order.ore });
  }
  if (order.sent < order.crates) return;
  close(state, order);
  state.orders.filled += 1;
  for (const other of state.orders.open) other.passed = true;
  const pay = payFor(order);
  bank(state, pay, events);
  speak(state, order.who, 'orderFilled');
  changeTrust(state, order.who, 1, events);
  events.push({ type: 'orderFilled', who: order.who, pay });
}

/** They keep what was sent, at the hauler's price, and think less of us. */
function miss(state: GameState, order: Order, events: GameEvent[]): void {
  close(state, order);
  bank(state, (order.sent - order.unpaid) * priceOf(state, order.ore), events);
  speak(state, order.who, 'orderMissed');
  changeTrust(state, order.who, -1, events);
  events.push({ type: 'orderMissed', who: order.who });
}

/** How many more could still be filled, those yet to come included. */
export const ordersLeft = (state: GameState): number => state.orders.open.length + (contractOf(state).orders ?? []).slice(state.orders.made).filter(({ who }) => !isBroken(state, who)).length;

export const orders: System = {
  slice: {
    name: 'orders',
    whole: shape<OrdersState>({
      filled: count, made: count,
      open: list(shape<Order>({ id: count, who: one(...RIVALS), ore: one(...ORES), crates: count, sent: count, unpaid: count, pay: count, due: count, passed: flag })),
    }),
    entries: { open: { sent: 0, unpaid: 0, passed: false } },
  },
  start(state) { state.orders = { filled: 0, made: 0, open: [] }; },
  apply(state, command, events) {
    if (command.type !== 'deliver') return false;
    // Only Anvil has a dock.
    if (command.rock === state.rocks[0].rock) deliver(state, command, events);
    return true;
  },
  step(state, events) {
    const { orders: now } = state, { goal, orders: plans = [] } = contractOf(state), next = plans[now.made];
    if (next !== undefined && state.tick >= (next.day - 1) * DAY) arrive(state, next, events);
    for (const order of now.open.filter(({ due }) => due <= state.tick)) miss(state, order, events);
    // When too few are left to reach the goal, waiting for the deadline would only be cruel.
    if (goal.kind === 'orders' && state.result === null && now.filled + ordersLeft(state) < goal.orders) {
      state.result = 'lost';
      events.push({ type: 'lost' });
    }
  },
};
