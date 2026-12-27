/**
 * Special orders: so many crates of one ore for one buyer, by a certain day. They are loaded straight from Anvil's
 * store, whether or not the hauler is in. Every buyer pays more than the hauler.
 */
import { bank } from './colony';
import { count, flag, list, one, shape, type Check } from './check';
import { DAY, ORE, ORES, type Ore } from './content';
import { isAtHarbour } from './harbour';
import { bondOf, changeTrust, forgetOrder, GIFT, hasLeft, isBroken, ring, RIVALS, signsNothing, speak, type Waiting } from './relations';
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
  /** Paid like any other, but too small for anybody to think better or worse of us for it. */
  readonly small?: true;
}
export interface OrdersState {
  filled: number;
  /** How many of the contract's own have arrived. */
  made: number;
  open: Order[];
  /** How many small ones have arrived, and the last tick with news. Only where there are small ones. */
  small?: { sent: number; since: number };
}
export interface OrdersCommand { readonly type: 'deliver'; readonly rock: number; readonly order: number; readonly crates: number }
export type OrdersEvent =
  | { readonly type: 'ordered'; readonly who: Rival }
  | { readonly type: 'orderMissed'; readonly who: Rival; readonly small?: true }
  /** One crate has gone to a buyer. */
  | { readonly type: 'sent'; readonly rock: number; readonly who: Rival; readonly ore: Ore }
  | { readonly type: 'orderFilled'; readonly who: Rival; readonly pay: number };

/** What a buyer pays, as a share of the usual price of the crates. */
const PREMIUM = 1.5;
const inFives = (credits: number): number => Math.round(credits / 5) * 5;
/** What the hauler would give for the same crates at today's price. */
export const haulerPays = (state: GameState, { ore, crates }: Pick<Order, 'ore' | 'crates'>): number => Math.round(priceOf(state, ore) * crates);
/** All of theirs that are open, the big ones before what is small, and of those whichever runs out first. */
export const ordersOf = (state: GameState, who: Rival): readonly Order[] => state.orders.open.filter((order) => order.who === who).sort((a, b) => Number(a.small === true) - Number(b.small === true) || a.due - b.due);
export const orderOf = (state: GameState, who: Rival): Order | undefined => ordersOf(state, who)[0];

function arrive(state: GameState, { who, ore, crates, days }: OrderPlan, events: GameEvent[]): void {
  const { orders } = state, id = orders.made;
  orders.made += 1;
  if (isBroken(state, who) || hasLeft(state, who)) return;
  // A crate or two either way, so that no two charters ask for quite the same.
  const wants = crates + (mixSeed(state.seed, 500 + id) % 3) - 1;
  orders.open.push({ id, who, ore, crates: wants, sent: 0, unpaid: 0, pay: inFives(wants * ORE[ore].price * PREMIUM), due: state.tick + days * DAY, passed: false });
  events.push({ type: 'ordered', who });
  ring(state, who, 'orderOffer', events, id);
}

/** So many days without an order or a raid, and somebody thinks of something small that they need. No less time than `least` is fair for it. The ids are out of the way of the others. */
const SMALL = { every: 7, crates: 8, days: 14, least: 5, ids: 1000 } as const;
/** The day of the next order that a contract has planned for them. */
const nextOf = (state: GameState, who: Rival): number => (contractOf(state).orders ?? []).slice(state.orders.made).find((plan) => plan.who === who)?.day ?? Infinity;
/** Asks for what they like best, or for something else if that is on order already, so that no two buyers wait for the same crates. Vex only ever wants greyline. It runs out before the big one of theirs that is open, and before the next, so that it never competes with that at the end. */
function arriveSmall(state: GameState, events: GameEvent[]): void {
  const { orders } = state, small = orders.small ??= { sent: 0, since: state.tick };
  if (events.some(({ type }) => type === 'raid' || type === 'raidOver' || type === 'ordered')) small.since = state.tick;
  // Whoever is stormed takes no more crates. What they have is paid for.
  if (state.storm.how === 'stormed') for (const order of orders.open.filter(({ who }) => who === 'kryll')) { close(state, order); bank(state, (order.sent - order.unpaid) * priceOf(state, order.ore), events); }
  // Nobody asks for crates at the gate of the harbour, where everything stands still.
  if (isAtHarbour(state) || state.tick - small.since < SMALL.every * DAY) return;
  const room = (who: Rival): number => {
    const mine = ordersOf(state, who), [now] = mine, today = Math.ceil(state.tick / DAY);
    return mine.some((order) => order.small) ? 0 : Math.min(SMALL.days, nextOf(state, who) - 1 - today, now === undefined ? Infinity : Math.floor(now.due / DAY) - 1 - today);
  };
  // Nobody at the court shops once it is about the orders with their seal. The Elder still does from beside us, if they came of their own accord.
  const buys = (who: Rival): boolean => (bondOf(state, who) ?? (isBroken(state, who) ? 'gone' : 'friend')) === 'friend' && !signsNothing(state, who) && !(who === 'kryll' && state.storm.phase !== 'shut');
  const free = (who: Rival): Ore | undefined => [GIFT.likes[who], ...(who === 'kryll' ? [] : ORES)].find((ore) => !orders.open.some((order) => order.ore === ore));
  const [ask] = RIVALS.flatMap((_, n) => {
    const who = RIVALS[(small.sent + n) % RIVALS.length], ore = who === undefined ? undefined : free(who);
    return who !== undefined && ore !== undefined && buys(who) && room(who) >= SMALL.least ? [{ who, ore }] : [];
  });
  if (ask === undefined) return;
  const { who, ore } = ask, id = SMALL.ids + small.sent, crates = SMALL.crates + (mixSeed(state.seed, id) % 3) - 1;
  small.sent += 1;
  small.since = state.tick;
  orders.open.push({ id, who, ore, crates, sent: 0, unpaid: 0, pay: inFives(crates * ORE[ore].price * PREMIUM), due: state.tick + room(who) * DAY, passed: false, small: true });
  events.push({ type: 'ordered', who });
  ring(state, who, 'orderOffer', events, id);
}

/** The one that they have just rung about: whichever came last. */
export const newestOf = (state: GameState, who: Rival): Order | undefined => state.orders.open.filter((order) => order.who === who).at(-1);
/** The one that a call is about. */
export const orderIn = (state: GameState, { who, order: id }: Waiting): Order | undefined => state.orders.open.find((order) => order.id === id) ?? newestOf(state, who);

function close(state: GameState, order: Order): void {
  state.orders.open = state.orders.open.filter((other) => other !== order);
  forgetOrder(state, order.id, order.who);
  if (state.orders.small !== undefined) state.orders.small.since = state.tick;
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
  if (order.small !== true) changeTrust(state, order.who, 1, events);
  events.push({ type: 'orderFilled', who: order.who, pay });
}

/** They keep what was sent, at the hauler's price, and think less of us, unless it was a small one. */
function miss(state: GameState, order: Order, events: GameEvent[]): void {
  close(state, order);
  bank(state, (order.sent - order.unpaid) * priceOf(state, order.ore), events);
  if (order.small !== true) { speak(state, order.who, 'orderMissed'); changeTrust(state, order.who, -1, events); }
  events.push({ type: 'orderMissed', who: order.who, ...(order.small === true ? { small: true } : {}) });
}

/** How many more could still be filled, those yet to come included. */
export const ordersLeft = (state: GameState): number => state.orders.open.length + (contractOf(state).orders ?? []).slice(state.orders.made).filter(({ who }) => !isBroken(state, who)).length;

const isSmall: Check = shape<NonNullable<OrdersState['small']>>({ sent: count, since: count });
export const orders: System = {
  slice: {
    name: 'orders',
    whole: shape<OrdersState>({
      filled: count, made: count,
      open: list(shape<Order>({ id: count, who: one(...RIVALS), ore: one(...ORES), crates: count, sent: count, unpaid: count, pay: count, due: count, passed: flag, small: one(undefined, true) })),
      small: (value) => value === undefined || isSmall(value),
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
    const { orders: now } = state, { goal, orders: plans = [], small } = contractOf(state), next = plans[now.made];
    if (next !== undefined && state.tick >= (next.day - 1) * DAY) arrive(state, next, events);
    if (small === true) arriveSmall(state, events);
    for (const order of now.open.filter(({ due }) => due <= state.tick)) miss(state, order, events);
    // When too few are left to reach the goal, waiting for the deadline would only be cruel.
    if (goal.kind === 'orders' && state.result === null && now.filled + ordersLeft(state) < goal.orders) {
      state.result = 'lost';
      events.push({ type: 'lost' });
    }
  },
};
