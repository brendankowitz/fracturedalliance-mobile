import { describe, expect, it } from 'vitest';
import { digging } from './colony';
import { BUILD_TICKS, DAY, DRILL, ODO, type Ore } from './content';
import { goalOf } from './goal';
import { HULLS, newShip } from './hulls';
import { newGame } from './newGame';
import { aboard, askOf, drillCost, enough, FULL_PAY, MISSES, raidAfter, setupOf, type Gift } from './quick';
import { nextRaid } from './raid';
import { isTruce } from './crisis';
import { CONDITION_IDS, type Setup } from './rules';
import { SHAPES } from './shapes';
import { newBuilding, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { askedFor, hauler } from './trade';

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
  const events = load(state, 'greyline', ask.crates - aboard(state).all);
  return [...events, ...step(state)];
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
  it('count while the clock is stopped too', () => {
    const state = belt();
    until(state, 'docked');
    state.rocks[0].stores.greyline = 99;
    expect(load(state, 'greyline', askOf(state, 1).crates)).toContainEqual({ type: 'haulerFull', hauler: 1 });
    expect(state.quick).toMatchObject({ filled: 1, full: true });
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
  it('count when the last crate is loaded in the very last moment', () => {
    const state = belt();
    until(state, 'docked');
    state.rocks[0].stores.greyline = 99;
    while (hauler(state).ticks < state.rules.haulerStays * DAY - 1) step(state);
    const last = [...load(state, 'greyline', askOf(state, 1).crates), ...step(state)];
    expect(last.map((e) => e.type)).toEqual(expect.arrayContaining(['undocked', 'haulerFull']));
    expect(last.some((e) => e.type === 'haulerShort')).toBe(false);
    expect(state.quick).toMatchObject({ filled: 1, missed: 0, hauler: 2, full: false });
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
  it('a new hull takes over from a Late Fee that is in the air', () => {
    const state = belt(), [anvil] = state.rocks;
    anvil.ships.push({ ...newShip(state, 'us', 'scout', { x: 40, y: 60, heading: 1 }), flagship: true, mode: 'leave' });
    state.quick.gifts = [{ type: 'hull', hull: 'bastion' }];
    apply(state, { type: 'gift', choice: 0 });
    expect(anvil.ships).toHaveLength(1);
    expect(anvil.ships[0]).toMatchObject({ hull: 'bastion', hp: HULLS.bastion.hp, flagship: true, mode: 'leave', x: 40, y: 60, heading: 1 });
  });
  it('Vex, a find or a raid comes, until the crisis has its day, and from then on only finds', () => {
    const state = belt(5, { shape: 'orbit' }), calls: string[] = [], finds: string[] = [];
    let raids = 0, crisis = 0;
    for (let n = 0; n < 12; n += 1) {
      fill(state);
      if (until(state, 'undocked').some((e) => e.type === 'crisisDue')) crisis = state.quick.hauler;
      if (nextRaid(state) !== null) { raids += 1; state.raid.coming = []; }
      for (let t = 0; t < 2 * DAY; t += 1) step(state);
      if (state.quick.call !== null) { calls.push(state.quick.call); apply(state, { type: 'answered' }); }
      if (state.finds.open !== null) { finds.push(state.finds.open.id); apply(state, { type: 'found', choice: -1 }); }
      if (state.quick.gifts.length > 0) apply(state, { type: 'gift', choice: 0 });
      expect(isTruce(state)).toBe(crisis > 0);
      // Whoever comes for the crisis is not what this is about.
      Object.assign(state.crisis, { due: Infinity, news: [] });
    }
    expect(raids).toBe(2);
    expect(crisis).toBe(8);
    expect(calls).toEqual(['vex-1', 'vex-2']);
    // After every one that brings no gift, but the first, and now and then as well as one. One comes in the place of Vex.
    expect(new Set(finds).size).toBe(8);
  });
  it('robbers bring one more ship to a smuggler, every time', () => {
    const plain = belt(5, { shape: 'orbit', captain: 'union' }), wanted = belt(5, { shape: 'orbit', captain: 'smuggler' });
    for (const n of [3, 6, 9, 12]) expect(raidAfter(wanted, n)?.ships).toBe((raidAfter(plain, n)?.ships ?? 0) + 1);
  });
  it('every shape has raids of its own', () => {
    const calendar = SHAPES.map((shape) => { const state = belt(5, { shape }); return JSON.stringify(Array.from({ length: 12 }, (_, n) => raidAfter(state, n + 1)?.ships ?? 0)); });
    expect(new Set(calendar).size).toBeGreaterThanOrEqual(SHAPES.length - 1);
    expect(raidAfter(belt(5, { shape: 'clusters' }), 5)).toBeNull();
  });
});

describe('a belt code', () => {
  it('deals the same belt every time, and many different ones', () => {
    expect(setupOf(1234)).toEqual(setupOf(1234));
    const many = Array.from({ length: 400 }, (_, n) => setupOf(n * 997));
    expect(new Set(many.map(({ captain }) => captain)).size).toBe(4);
    expect(new Set(many.map(({ shape }) => shape)).size).toBe(SHAPES.length);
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

it('Odo has only so much to sell to each hauler, however rich we are', () => {
  const state = belt(), buy = (): number => apply(state, { type: 'buy', rock: 0, ore: 'greyline', crates: 5 }).length;
  let lots = 0;
  state.credits = 1e6;
  while (buy() > 0) { lots += 1; state.rocks[0].stores.greyline = 0; }
  expect(lots * 5).toBe(ODO.stock);
  until(state, 'docked');
  expect(buy()).toBe(0);
  until(state, 'undocked');
  expect(buy()).toBe(1);
});

describe('a deep drill', () => {
  /** A belt with two working mines, and money. */
  function mining(): { state: GameState; cells: readonly number[] } {
    const state = belt(), [anvil] = state.rocks, cells = anvil.site.seams.flatMap((seam, cell) => (seam !== null && seam !== 'ice' ? [cell] : [])).slice(0, 2);
    cells.forEach((cell, n) => { anvil.buildings.push({ ...newBuilding(100 + n, 'mine', cell, BUILD_TICKS), on: true }); });
    state.credits = 5000;
    return { state, cells };
  }
  it('digs one more crate a day, once for each mine, and costs more each time', () => {
    const { state, cells: [first = 0, second = 0] } = mining(), before = digging(state, state.rocks[0]), cost = drillCost(state);
    expect(apply(state, { type: 'drill', rock: 0, cell: first })).toEqual([{ type: 'drilled', rock: 0, cell: first }]);
    expect(state.credits).toBe(5000 - cost);
    expect(digging(state, state.rocks[0])).toBe(before + DRILL.crates);
    expect(apply(state, { type: 'drill', rock: 0, cell: first })).toEqual([]);
    expect(drillCost(state)).toBe(cost + DRILL.more);
    state.credits = drillCost(state) - 1;
    expect(apply(state, { type: 'drill', rock: 0, cell: second })).toEqual([]);
  });
  it('needs a sound mine with ore under it, and goes when the mine is scrapped', () => {
    const { state, cells: [first = 0, second = 0] } = mining(), [anvil] = state.rocks, [, one, two] = anvil.buildings;
    if (one === undefined || two === undefined) throw new Error('No mines');
    one.hurt = true;
    expect(apply(state, { type: 'drill', rock: 0, cell: first })).toEqual([]);
    one.hurt = false;
    const { seams } = anvil.site;
    anvil.site = { ...anvil.site, seams: seams.map((seam, cell) => (cell === second ? null : seam)) };
    expect(apply(state, { type: 'drill', rock: 0, cell: second })).toEqual([]);
    expect(state.credits).toBe(5000);
    anvil.site = { ...anvil.site, seams };
    const before = digging(state, anvil), cost = drillCost(state);
    apply(state, { type: 'drill', rock: 0, cell: first });
    apply(state, { type: 'scrap', rock: 0, cell: first });
    expect(digging(state, anvil)).toBeLessThan(before);
    // The next one is as cheap as the first was.
    expect(drillCost(state)).toBe(cost);
  });
  it('is free when Helion gave it, and unknown in a contract', () => {
    const { state, cells: [first = 0] } = mining();
    state.quick.gifts = [{ type: 'drills', n: 1 }];
    apply(state, { type: 'gift', choice: 0 });
    expect(drillCost(state)).toBe(0);
    apply(state, { type: 'drill', rock: 0, cell: first });
    expect(state).toMatchObject({ credits: 5000, quick: { freeDrills: 0 } });
    expect(drillCost(state)).toBeGreaterThan(0);
    const charter = newGame('2', 4);
    charter.rocks[0].buildings.push(newBuilding(100, 'mine', 3, BUILD_TICKS));
    charter.credits = 5000;
    expect(apply(charter, { type: 'drill', rock: 0, cell: 3 })).toEqual([]);
    expect(charter.credits).toBe(5000);
  });
});

it('late haulers ask for much more than one more than the last', () => {
  for (const shape of SHAPES) {
    const state = belt(9, { shape }), more = (n: number): number => askOf(state, n + 1).crates - askOf(state, n).crates;
    expect(more(3)).toBeLessThan(12);
    expect(more(11)).toBeGreaterThan(3 * more(3));
    // The long drift, with its slower haulers, gets there sooner than the others.
    expect(more(6) > 2 * more(4)).toBe(shape === 'drift');
  }
});

it('late gifts are bigger, and are deep drills instead of a building', () => {
  const people: number[] = [], sorts = new Set<string>(), early = new Set<string>();
  for (const seed of [5, 6, 7, 8, 9, 10]) {
    const state = belt(seed, { shape: 'orbit' });
    for (let n = 1; n <= 10; n += 1) {
      fill(state);
      until(state, 'undocked');
      state.raid.coming = [];
      for (const { type } of state.quick.gifts) (n >= 8 ? sorts : early).add(type);
      if (n >= 8) people.push(...state.quick.gifts.flatMap((gift) => (gift.type === 'people' ? [gift.n] : [])));
      state.quick.gifts = [];
    }
  }
  expect(people.length).toBeGreaterThan(0);
  expect(people.every((n) => n === 10)).toBe(true);
  expect([sorts.has('drills'), sorts.has('building'), early.has('drills'), early.has('building')]).toEqual([true, false, false, true]);
});
