import { describe, expect, it } from 'vitest';
import { DAY } from './content';
import { newGame } from './newGame';
import { orderOf, type Order } from './orders';
import { priceOf } from './trade';
import type { GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';

const until = (state: GameState, day: number): GameEvent[] => {
  const events: GameEvent[] = [];
  while (state.tick < (day - 1) * DAY + 1) events.push(...step(state));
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
  it('is worth more to a buyer once another wants the same ore', () => {
    const state = newGame('3b', 4);
    until(state, 6);
    // No contract asks for the same ore twice at once, so another order for ember is put in by hand before Odo's.
    state.orders.open.push({ ...theirs(state, 'kryll'), id: 9, who: 'grund', ore: 'ember' });
    const { pay } = theirs(state, 'grund'), events = until(state, 13);
    expect(events.some((event) => event.type === 'outbid')).toBe(true);
    expect(theirs(state, 'grund').pay).toBeGreaterThan(pay);
    expect(theirs(state, 'kryll').pay).toBe(pay);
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

it('ends contract 3b as soon as too few orders are left, long before day 130', () => {
  const state = newGame('3b', 4);
  while (state.result === null) step(state);
  expect(state.result).toBe('lost');
  expect(state.tick / DAY).toBeLessThan(105);
});
