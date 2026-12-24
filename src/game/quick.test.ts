import { describe, expect, it } from 'vitest';
import { DAY, type Ore } from './content';
import { goalOf } from './goal';
import { newGame } from './newGame';
import { aboard, askOf, enough, findHere, FULL_PAY, MISSES, raidAfter, setupOf, type Gift } from './quick';
import { nextRaid } from './raid';
import { CONDITION_IDS, SHAPE_IDS, type Setup } from './rules';
import type { GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { askedFor } from './trade';

const belt = (seed = 9, change: Partial<Setup> = {}): GameState => newGame('2', seed, { ...setupOf(seed), ...change }, 'quick');
const load = (state: GameState, ore: Ore, crates: number): GameEvent[] => apply(state, { type: 'load', rock: 0, ore, crates });
/** Runs on until something has happened. */
function until(state: GameState, type: GameEvent['type']): GameEvent[] {
  for (let n = 0; n < 60 * DAY; n += 1) { const events = step(state); if (events.some((e) => e.type === type)) return events; }
  throw new Error(`No ${type}`);
}
/** Gives the hauler that comes next exactly what it asks for. */
function fill(state: GameState): GameEvent[] {
  until(state, 'docked');
  const ask = askOf(state, state.quick.hauler), [anvil] = state.rocks;
  anvil.stores = { greyline: 999, ember: 999, verdite: 999, nightglass: 999 };
  if (ask.some !== null) load(state, ask.some.ore, ask.some.crates);
  load(state, 'greyline', ask.crates - aboard(state).all);
  return step(state);
}

describe('the haulers of the open belt', () => {
  it('ask for more each time, and the same of everybody', () => {
    const state = belt(), asks = Array.from({ length: 16 }, (_, n) => askOf(state, n + 1));
    asks.slice(1).forEach((ask, n) => { expect(ask.crates).toBeGreaterThan(asks[n]?.crates ?? 0); });
    expect(asks.some(({ some }) => some !== null)).toBe(true);
    expect(asks.slice(0, 2).every(({ some }) => some === null)).toBe(true);
    expect(askOf(belt(9), 7)).toEqual(askOf(belt(9), 7));
  });
  it('want both the number and the ore they named', () => {
    const ask = { crates: 20, some: { ore: 'ember', crates: 5 } } as const;
    expect(enough(ask, { all: 20, some: 4 })).toBe(false);
    expect(enough(ask, { all: 19, some: 5 })).toBe(false);
    expect(enough(ask, { all: 20, some: 5 })).toBe(true);
  });
  it('count as soon as they are full, once, and pay for it', () => {
    const state = belt(), events = fill(state), credits = state.credits;
    expect(events).toContainEqual({ type: 'haulerFull', hauler: 1 });
    expect(state.quick).toMatchObject({ filled: 1, full: true, hauler: 1 });
    load(state, 'greyline', 10);
    expect(step(state).some((e) => e.type === 'haulerFull')).toBe(false);
    expect(state.credits - credits).toBeLessThan(FULL_PAY);
    until(state, 'undocked');
    expect(state.quick).toMatchObject({ hauler: 2, missed: 0 });
    expect(aboard(state)).toEqual({ all: 0, some: 0 });
  });
  it('end the game when the third leaves short, and never sooner', () => {
    const state = belt();
    for (let n = 1; n <= MISSES; n += 1) {
      expect(state.result).toBeNull();
      expect(until(state, 'undocked')).toContainEqual({ type: 'haulerShort', hauler: n });
    }
    expect(state.result).toBe('lost');
    expect(goalOf(state).done).toBe(0);
  });
  it('are never the end of it by being filled', () => {
    const state = belt();
    for (let n = 1; n <= 12; n += 1) {
      fill(state);
      expect(state).toMatchObject({ result: null, quick: { filled: n } });
      until(state, 'undocked');
      // Nobody is here to defend it.
      state.raid.coming = [];
    }
  });
});

describe('between haulers', () => {
  it('two gifts are offered after every second one, and one is taken', () => {
    const state = belt();
    fill(state);
    until(state, 'undocked');
    expect(state.quick.gifts).toEqual([]);
    fill(state);
    until(state, 'giftsOffered');
    expect(state.quick.gifts).toHaveLength(2);
    expect(new Set(state.quick.gifts.map(({ type }) => type)).size).toBe(2);
    expect(apply(state, { type: 'gift', choice: 5 })).toEqual([]);
    expect(apply(state, { type: 'gift', choice: 1 })).toEqual([{ type: 'giftTaken' }]);
    expect(state.quick.gifts).toEqual([]);
  });
  it('every gift does something at once', () => {
    const take = (gift: Gift): GameState => { const state = belt(); state.quick.gifts = [gift]; apply(state, { type: 'gift', choice: 0 }); return state; };
    expect(take({ type: 'blueprint', id: 'paper' }).rules.buildCost).toBe(0.5);
    // What the belt is like is not forgotten.
    expect(take({ type: 'blueprint', id: 'paper' }).rules.haulerEvery).toBe(belt().rules.haulerEvery);
    expect(take({ type: 'people', n: 5 }).rocks[0].people).toBe(belt().rocks[0].people + 5);
    expect(take({ type: 'hull', hull: 'fighter' }).fleet.flagship.hull).toBe('fighter');
    const free = take({ type: 'building', kind: 'solar' }), { credits } = free;
    const cell = free.rocks[0].site.seams.findIndex((seam, c) => seam === null && free.rocks[0].buildings[0]?.cell !== c && !free.rocks[0].site.craters.includes(c));
    apply(free, { type: 'build', rock: 0, kind: 'solar', cell });
    expect(free.credits).toBe(credits);
    expect(free.quick.free).toEqual([]);
  });
  it('Vex, a find or a raid comes, and the crisis has its day', () => {
    const state = belt(5, { shape: 'orbit' }), calls: string[] = [];
    let raids = 0, crisis = 0;
    for (let n = 0; n < 12; n += 1) {
      fill(state);
      if (until(state, 'undocked').some((e) => e.type === 'crisisDue')) crisis = state.quick.hauler;
      if (nextRaid(state) !== null) { raids += 1; state.raid.coming = []; }
      for (let t = 0; t < 2 * DAY; t += 1) step(state);
      if (state.quick.call !== null) { calls.push(state.quick.call); apply(state, { type: 'answered' }); }
      if (state.quick.gifts.length > 0) apply(state, { type: 'gift', choice: 0 });
    }
    expect(raids).toBe(4);
    expect(crisis).toBe(11);
    expect(calls.filter((id) => id.startsWith('vex-'))).toEqual(['vex-1', 'vex-2', 'vex-3', 'vex-4']);
    expect(calls.filter((id) => findHere(id) !== undefined)).toHaveLength(4);
    expect(state.finds.seen).toHaveLength(4);
  });
  it('every shape has raids of its own', () => {
    const calendar = SHAPE_IDS.map((shape) => { const state = belt(5, { shape }); return JSON.stringify(Array.from({ length: 12 }, (_, n) => raidAfter(state, n + 1)?.ships ?? 0)); });
    expect(new Set(calendar).size).toBeGreaterThanOrEqual(SHAPE_IDS.length - 1);
    expect(raidAfter(belt(5, { shape: 'clusters' }), 5)).toBeNull();
  });
});

describe('a belt code', () => {
  it('deals the same belt every time, and many different ones', () => {
    expect(setupOf(1234)).toEqual(setupOf(1234));
    const many = Array.from({ length: 400 }, (_, n) => setupOf(n * 997));
    expect(new Set(many.map(({ captain }) => captain)).size).toBe(4);
    expect(new Set(many.map(({ shape }) => shape)).size).toBe(SHAPE_IDS.length);
    // All but the minefield, which needs a map.
    expect(new Set(many.map(({ condition }) => condition)).size).toBe(CONDITION_IDS.length);
  });
  it('gives the same visitors to two people who play differently', () => {
    const busy = belt(77), idle = belt(77);
    fill(busy);
    for (const state of [busy, idle]) { until(state, 'undocked'); for (let t = 0; t < 2 * DAY; t += 1) step(state); }
    expect(busy.quick.call).toBe(idle.quick.call);
    expect(askOf(busy, 8)).toEqual(askOf(idle, 8));
  });
});

it('Odo sells crates in the open belt, dearer than they are bought and dearer each time', () => {
  const state = belt(), [anvil] = state.rocks;
  state.credits = 1000;
  const cost = askedFor(state, 'greyline', 5);
  expect(apply(state, { type: 'buy', rock: 0, ore: 'greyline', crates: 5 })).toHaveLength(1);
  expect(anvil.stores.greyline).toBe(5);
  expect(state.credits).toBe(1000 - cost);
  expect(askedFor(state, 'greyline', 5)).toBeGreaterThan(cost);
  const charter = newGame('2', 4);
  charter.credits = 1000;
  expect(apply(charter, { type: 'buy', rock: 0, ore: 'greyline', crates: 5 })).toEqual([]);
});
