import { describe, expect, it } from 'vitest';
import { DAY } from './content';
import { CONTRACTS } from './contracts';
import { newGame } from './newGame';
import { PLAIN } from './rules';
import { orderOf, ordersOf, type Order } from './orders';
import { priceOf } from './trade';
import { contractOf, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';

const until = (state: GameState, day: number): GameEvent[] => {
  const events: GameEvent[] = [];
  while (state.tick < (day - 1) * DAY + 1 && state.result === null) events.push(...step(state));
  return events;
};
const theirs = (state: GameState, who: 'kryll' | 'hollum' | 'grund'): Order => {
  const order = orderOf(state, who);
  if (order === undefined) throw new Error(`${who} has ordered nothing`);
  return order;
};

describe('an order', () => {
  it('is announced by a call, and pays better than the hauler', () => {
    const state = newGame('3b', 4), events = until(state, 6), order = theirs(state, 'kryll');
    expect(events).toContainEqual({ type: 'ordered', who: 'kryll' });
    expect(state.relations.calls).toMatchObject([{ who: 'kryll', about: 'orderOffer' }]);
    expect(order.pay).toBeGreaterThan(priceOf(state, order.ore) * order.crates);
  });
  it('is filled from the store without a hauler, once, and pays then', () => {
    const state = newGame('3b', 4), [{ stores }] = state.rocks;
    until(state, 6);
    const { id, crates, pay } = theirs(state, 'kryll'), { credits } = state, trust = state.relations.trust.kryll;
    stores.greyline = crates + 5;
    apply(state, { type: 'deliver', rock: 0, order: id, crates: crates - 1 });
    expect(state.credits).toBe(credits);
    expect(apply(state, { type: 'deliver', rock: 0, order: id, crates: 9 })).toContainEqual({ type: 'orderFilled', who: 'kryll', pay });
    expect([state.credits, stores.greyline, state.shipped, state.orders.filled]).toEqual([credits + pay, 5, crates, 1]);
    expect(state.relations.trust.kryll).toBe(trust + 1);
    expect(apply(state, { type: 'deliver', rock: 0, order: id, crates: 9 })).toEqual([]);
  });
  it('costs trust when it runs out, but what was sent is paid at the price of the day', () => {
    const state = newGame('3b', 4), [{ stores }] = state.rocks;
    until(state, 6);
    const order = theirs(state, 'kryll'), trust = state.relations.trust.kryll;
    stores.greyline = 10;
    apply(state, { type: 'deliver', rock: 0, order: order.id, crates: 10 });
    while (state.tick < order.due - 1) step(state);
    const { credits } = state, events = step(state);
    expect(events).toContainEqual({ type: 'orderMissed', who: 'kryll' });
    expect(state.credits).toBeGreaterThan(credits + 9 * priceOf(state, 'greyline'));
    expect(state.relations.trust.kryll).toBe(trust - 1);
  });
});

it('gives a debtor no way round the tenth crate', () => {
  const state = newGame('3b', 4, { ...PLAIN, captain: 'debtor' }), [{ stores }] = state.rocks;
  until(state, 6);
  const order = theirs(state, 'kryll'), { credits } = state;
  stores[order.ore] = order.crates;
  apply(state, { type: 'deliver', rock: 0, order: order.id, crates: order.crates });
  const kept = Math.floor(order.crates / 10);
  expect(kept).toBeGreaterThan(0);
  expect(state.credits - credits).toBe(Math.round(order.pay * (1 - kept / order.crates)));
});

it('never has two orders open for one buyer, so that neither hides the other', () => {
  for (const { orders = [] } of Object.values(CONTRACTS)) for (const [i, order] of orders.entries()) {
    const before = orders.slice(0, i).filter(({ who }) => who === order.who);
    for (const { day, days } of before) expect(day + days).toBeLessThan(order.day);
  }
});

it('ends contract 3b as soon as too few orders are left, long before day 130', () => {
  const state = newGame('3b', 4);
  while (state.result === null) step(state);
  expect(state.result).toBe('lost');
  expect(state.tick / DAY).toBeLessThan(105);
});

describe('something small, in the new story', () => {
  const tale = { kept: [], burned: [], vex: null, elder: null } as const, begin = (contract: '5a' | '6', vex: 'asked' | 'stormed' | null = null): GameState => newGame(contract, 4, { ...PLAIN, tale: { ...tale, vex } });
  it('is asked for after a quiet week, and only there', () => {
    const state = begin('5a'), old = newGame('5a', 4);
    expect(until(state, 7).filter(({ type }) => type === 'ordered')).toEqual([]);
    expect(until(state, 9).filter(({ type }) => type === 'ordered')).toHaveLength(1);
    expect(state.orders.open).toMatchObject([{ small: true, sent: 0 }]);
    until(old, 30);
    expect(old.orders).toEqual({ filled: 0, made: 0, open: [] });
  });
  it('pays, and nobody thinks better or worse of us for it', () => {
    for (const fill of [true, false]) {
      const state = begin('5a');
      until(state, 9);
      const [order] = state.orders.open, trust = { ...state.relations.trust }, { credits } = state;
      if (order === undefined) throw new Error('Nobody wants anything');
      state.rocks[0].stores[order.ore] = order.crates;
      if (fill) apply(state, { type: 'deliver', rock: 0, order: order.id, crates: order.crates });
      else expect(until(state, 24)).toContainEqual({ type: 'orderMissed', who: order.who, small: true });
      expect(state.relations.trust).toEqual(trust);
      if (fill) expect(state.credits).toBe(credits + order.pay);
    }
  });
  it('never comes from a court that we stormed, nor from the harbour while it is against us, nor for crates that somebody waits for already', () => {
    const state = begin('6', 'stormed'), small: Order[] = [];
    for (let day = 2; day < 60; day += 1) {
      // Whoever only watches would lose their command to the harbour.
      state.raid.coming = [];
      for (const { type } of until(state, day)) if (type === 'ordered') { const last = state.orders.open.at(-1); if (last?.small === true) small.push(last); }
      const ores = state.orders.open.map(({ ore }) => ore);
      expect(new Set(ores).size).toBe(ores.length);
    }
    expect(small.length).toBeGreaterThan(1);
    expect(new Set(small.map(({ who }) => who))).toEqual(new Set(['grund']));
  });
  it('is asked for by our friends on the way to the harbour, and by nobody at its gate', () => {
    const buyers = (vex: 'asked' | 'stormed', elder: 'asked' | 'pushed', atGate = false): readonly string[] => {
      const state = newGame('7', 4, { ...PLAIN, tale: { ...tale, vex, elder } }), all = new Set<string>();
      if (atGate) state.harbour.phase = 'gate';
      for (let day = 2; day < 60; day += 1) {
        state.raid.coming = [];
        for (const event of until(state, day)) if (event.type === 'ordered') all.add(event.who);
      }
      return [...all].sort();
    };
    expect(buyers('asked', 'asked')).toEqual(['grund', 'kryll']);
    expect(buyers('stormed', 'asked')).toEqual(['grund']);
    expect(buyers('asked', 'pushed')).toEqual(['kryll']);
    expect(buyers('stormed', 'pushed')).toEqual([]);
    expect(buyers('asked', 'asked', true)).toEqual([]);
  });
  /** The Elder waits for something big, and has rung about it, and for something small as well. */
  const both = (): { readonly state: GameState; readonly big: Order; readonly small: Order } => {
    const state = begin('6'), found = (): Order[] => state.orders.open.filter(({ who }) => who === 'grund');
    while (found().length < 2 && state.tick < 60 * DAY) { state.raid.coming = []; step(state); }
    const [big, small] = found();
    if (big === undefined || small?.small !== true) throw new Error('Never both');
    return { state, big, small };
  };
  const rings = (state: GameState): readonly (number | undefined)[] => state.relations.calls.filter(({ who, about }) => who === 'grund' && about === 'orderOffer').map(({ order }) => order);
  it('has a call of its own, and what becomes of it takes no call from another order', () => {
    const { state, big, small } = both();
    expect(rings(state)).toEqual([big.id, small.id]);
    state.rocks[0].stores[small.ore] = small.crates;
    apply(state, { type: 'deliver', rock: 0, order: small.id, crates: small.crates });
    expect(rings(state)).toEqual([big.id]);
  });
  it('leaves the call of a big one alone that arrives in the moment in which it runs out', () => {
    const state = begin('6'), [plan] = contractOf(state).orders ?? [];
    if (plan === undefined) throw new Error('No order');
    while (state.tick < (plan.day - 1) * DAY - 1) { state.raid.coming = []; step(state); }
    state.orders.open = [{ id: 1000, who: 'grund', ore: 'ember', crates: 8, sent: 0, unpaid: 0, pay: 100, due: (plan.day - 1) * DAY, passed: false, small: true }];
    expect(step(state).map(({ type }) => type)).toEqual(expect.arrayContaining(['ordered', 'orderMissed']));
    expect(rings(state)).toEqual([0]);
  });
  it('comes after the big one of the same buyer, whichever runs out first', () => {
    const { state, big, small } = both();
    expect(small.due).toBeLessThan(big.due);
    expect(ordersOf(state, 'grund')).toEqual([big, small]);
  });
  it('is over for the court once it is stormed, which still pays for what it has', () => {
    const state = begin('5a');
    until(state, 9);
    const [open] = state.orders.open;
    if (open === undefined) throw new Error('Nobody wants anything');
    state.orders.open = [{ ...open, who: 'kryll', sent: 3 }];
    state.storm.phase = 'guard';
    state.storm.how = 'stormed';
    const before = state.credits, trust = { ...state.relations.trust };
    step(state);
    expect(state.orders.open.filter(({ who }) => who === 'kryll')).toEqual([]);
    expect(state.credits - before).toBeGreaterThan(2 * priceOf(state, open.ore));
    expect(state.relations.trust).toEqual(trust);
  });
});
