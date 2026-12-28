import { expect, it, describe } from 'vitest';
import { roomIn, supply } from './colony';
import { BUILDINGS, DAY } from './content';
import { newGame } from './newGame';
import { crewOf, goAnyway, goersOf, stayCost, wantOut } from './owned';
import { FULL_PAY, INSTEAD, isPressing, PATIENCE, PEOPLES, SUPPER, staysHome, type People } from './patches';
import { canUpgrade } from './plans';
import { nextRaid } from './raid';
import { raise } from './raise';
import { scenarioSetup, scoreOf } from './quick';
import type { Scenario } from './rules';
import { at, finished, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { buyer, canBorrow, paidHere, priceOf } from './trade';

const begin = (scenario: Scenario, seed = 5): GameState => newGame('2', seed, scenarioSetup(scenario), 'quick');
function until(state: GameState, type: GameEvent['type']): GameEvent[] {
  for (let n = 0; n < 60 * DAY; n += 1) { const events = step(state); if (events.some((event) => event.type === type)) return events; }
  throw new Error(`No ${type}`);
}
/** Lets the ships land, gives both all they want, or nothing, and lets them go. */
function visit(state: GameState, fill: boolean): GameEvent[] {
  until(state, 'docked');
  if (fill) state.patches.orders.forEach(({ ore, crates }, n) => { state.rocks[0].stores[ore] = crates; apply(state, { type: 'fillShip', order: n }); });
  return until(state, 'undocked');
}
/** Whoever is asked for by name is the one that comes next. */
const nextIs = (state: GameState, who: People): void => { const [order] = state.patches.orders; if (order === undefined) throw new Error('Nobody comes'); state.patches.orders = [{ ...order, who, dearer: false }]; };
const newsOf = (events: readonly GameEvent[]): unknown => events.flatMap((event) => (event.type === 'shipsLeft' ? event.news : []));

describe('Concord in patches', () => {
  it('sends two peoples at a time, each for an ore of its own, and all of them in every two visits', () => {
    for (let seed = 1; seed < 30; seed += 1) {
      const state = begin('patches', seed);
      step(state);
      for (const n of [1, 3]) {
        const pairs = [n, n + 1].map(() => { const { orders } = state.patches; expect(new Set(orders.map(({ ore }) => ore)).size).toBe(2); visit(state, true); return orders.map(({ who }) => who); });
        expect(new Set(pairs.flat()).size).toBe(PEOPLES.length);
      }
      expect(state.patches.orders).toMatchObject([{ who: null, ore: 'verdite' }]);
    }
  });
  it('takes only what was ordered, pays for it, and says how it went in one event', () => {
    const state = begin('patches');
    until(state, 'docked');
    const [first] = state.patches.orders, { credits } = state;
    if (first === undefined) throw new Error('Nobody came');
    state.rocks[0].stores[first.ore] = first.crates + 5;
    expect(apply(state, { type: 'fillShip', order: 0 }).some(({ type }) => type === 'shipFull')).toBe(true);
    expect(state.rocks[0].stores[first.ore]).toBe(5);
    expect(state.credits).toBeGreaterThan(credits + FULL_PAY);
    expect(apply(state, { type: 'fillShip', order: 0 })).toEqual([]);
    expect(buyer(state, state.rocks[0])).toBe('odo');
    expect(newsOf(until(state, 'undocked'))).toMatchObject([{ what: 'help' }, { what: 'short' }]);
    expect(scoreOf(state)).toBe(1);
  });
  it('keeps whoever was left short twice at home until a dearer order is filled, and ends when there are two', () => {
    const state = begin('patches');
    step(state);
    nextIs(state, 'grund');
    state.patches.short.grund = PATIENCE - 1;
    const [order] = state.patches.orders;
    expect(order !== undefined && isPressing(state, order)).toBe(true);
    expect(newsOf(visit(state, false))).toEqual([{ who: 'grund', what: 'home' }]);
    expect(staysHome(state, 'grund')).toBe(true);
    // Every time from now on a ferry brings their order.
    expect(state.patches.orders.map(({ who, dearer }) => [who, dearer])).toContainEqual(['grund', true]);
    expect(newsOf(visit(state, true))).toContainEqual(expect.objectContaining({ who: 'grund', what: 'again' }));
    expect(staysHome(state, 'grund')).toBe(false);
    Object.assign(state.patches.short, { grund: PATIENCE, us: PATIENCE - 1 });
    nextIs(state, 'us');
    until(state, 'lost');
    expect(state.result).toBe('lost');
  });
  it('is never over without having said so one visit before', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const state = begin('patches', seed);
      step(state);
      let warned = false;
      while (state.result === null) { warned = state.patches.orders.some((order) => isPressing(state, order)) && !PEOPLES.every((who) => !staysHome(state, who) && state.patches.short[who] === 0); visit(state, false); }
      expect(warned).toBe(true);
    }
  });
  it('holds a supper every fifth time, which makes everybody patient again, and hurts nobody when it fails', () => {
    const state = begin('patches');
    while (state.patches.visit < SUPPER) visit(state, true);
    Object.assign(state.patches.short, { kryll: PATIENCE, us: 1 });
    const failed = JSON.parse(JSON.stringify(state)) as GameState;
    expect(visit(failed, false)).toContainEqual({ type: 'supperOver', held: false });
    expect(failed.patches.short).toEqual(state.patches.short);
    expect(visit(state, true)).toContainEqual({ type: 'supperOver', held: true });
    expect(Object.values(state.patches.short)).toEqual([0, 0, 0, 0]);
    expect(scoreOf(state)).toBeGreaterThan(1000);
  });

  const helped = (who: People, change: (state: GameState) => void = () => undefined): { state: GameState; events: GameEvent[]; people: number; buildings: number } => {
    const state = begin('patches');
    step(state);
    nextIs(state, who);
    change(state);
    const { people, buildings } = state.rocks[0], before = { people, buildings: buildings.length };
    return { state, events: visit(state, true), ...before };
  };
  it('brings people with the Hollum while there is room for them, and credits when there is none', () => {
    const { state, events, people } = helped('hollum');
    expect(newsOf(events)).toEqual([{ who: 'hollum', what: 'help', help: { credits: INSTEAD } }]);
    expect(state.rocks[0].people).toBe(people);
    const roomy = helped('hollum', ({ rocks: [anvil] }) => { anvil.people = 1; });
    expect(newsOf(roomy.events)).toEqual([{ who: 'hollum', what: 'help', help: { people: 3 } }]);
    expect(roomIn(supply(roomy.state, roomy.state.rocks[0]))).toBeGreaterThanOrEqual(roomy.state.rocks[0].people);
  });
  it('fills up a seam that has run dry, and says which', () => {
    let cell = -1;
    const { state, events } = helped('grund', (now) => {
      const [anvil] = now.rocks;
      cell = anvil.site.seams.indexOf('ember');
      anvil.site = { ...anvil.site, seams: anvil.site.seams.map((seam, n) => (n === cell ? null : seam)) };
      now.patches.dry = [{ cell, ore: 'ember' }];
    });
    expect(newsOf(events)).toEqual([{ who: 'grund', what: 'help', help: { cell } }]);
    expect(state.rocks[0].site.seams[cell]).toBe('ember');
    expect(state.patches.dry).toEqual([]);
    expect(newsOf(helped('grund').events)).toEqual([{ who: 'grund', what: 'help', help: { credits: INSTEAD } }]);
  });
  it('puts up a finished building for nothing, and says where', () => {
    const { state, events, buildings } = helped('us'), [news] = newsOf(events) as { help: { cell: number } }[], built = at(state.rocks[0], news?.help.cell ?? -1);
    expect(state.rocks[0].buildings).toHaveLength(buildings + 1);
    expect(built !== undefined && finished(built) && built.gift).toBe(true);
  });
  it('sends ships of the Chelk to the next raid, which only hired raiders fly', () => {
    const { state } = helped('kryll');
    expect(state.patches.guard).toBe(true);
    while (nextRaid(state) === null) visit(state, true);
    expect(state.raid.coming.map(({ who }) => who)).toEqual(['helion']);
    state.patches.guard = true;
    until(state, 'raid');
    step(state);
    expect(state.rocks[0].ships.filter(({ side, flagship }) => side === 'us' && !flagship).map(({ colours }) => colours)).toEqual(['kryll', 'kryll']);
    expect(state.patches.guard).toBe(false);
  });
});

describe('Concord owned', () => {
  it('begins rich, with every plan and with all of it running', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const state = begin('owned', seed);
      step(state);
      expect(state.credits).toBeGreaterThanOrEqual(2900);
      expect(state.rocks[0].buildings.filter((b) => !b.on).map(({ kind }) => kind)).toEqual([]);
      const { housing, air, water } = supply(state, state.rocks[0]);
      expect(Math.min(housing, air, water)).toBeGreaterThanOrEqual(state.rocks[0].people);
      expect(paidHere(state, state.rocks[0], 'ember')).toBeCloseTo(2 * priceOf(state, 'ember'));
      expect(canBorrow({ ...state, credits: 0 })).toBe(false);
    }
  });
  it('takes as many away as it said, and nobody once they are paid, though half of them ask again, for more', () => {
    const state = begin('owned');
    step(state);
    const each = stayCost(state) / wantOut(state);
    for (let n = 0; n < 4; n += 1) { const many = wantOut(state), { people } = state.rocks[0]; until(state, 'undocked'); expect(state.rocks[0].people).toBe(people - many); }
    // Waiting makes it dearer too, or whoever pays only for the last few would never lose them.
    expect(stayCost(state) / wantOut(state)).toBeGreaterThan(1.5 * each);
    const cost = stayCost(state), many = wantOut(state), { people } = state.rocks[0], { credits } = state;
    expect(apply(state, { type: 'keepPeople' })).toEqual([{ type: 'peoplePaid' }]);
    expect(state.credits).toBe(credits - cost);
    expect(apply(state, { type: 'keepPeople' })).toEqual([]);
    expect(apply(state, { type: 'closeDown' })).toEqual([]);
    until(state, 'undocked');
    expect(state.rocks[0].people).toBe(people);
    expect(state.owned.answer).toBe(null);
    expect(wantOut(state)).toBeGreaterThan(Math.ceil(many / 2));
    expect(stayCost(state) / wantOut(state)).toBeGreaterThan(cost / many);
    expect(scoreOf(state)).toBe(5);
  });
  it('closes what the next to leave work in, for good, and keeps most of them', () => {
    const state = begin('owned');
    step(state);
    const crew = crewOf(state), many = wantOut(state), { people } = state.rocks[0];
    if (crew === undefined) throw new Error('Nobody works');
    expect(apply(state, { type: 'closeDown' })).toEqual([{ type: 'closeDown', rock: 0, cell: crew.cell }]);
    expect(apply(state, { type: 'shut', rock: 0, cell: crew.cell })).toEqual([]);
    expect([crew.on, goersOf(state)]).toEqual([false, goAnyway(many)]);
    until(state, 'undocked');
    expect(state.rocks[0].people).toBe(people - goAnyway(many));
    expect(crewOf(state)).not.toBe(crew);
  });
  it('loses at least one of them however few there are, and never runs again as something else', () => {
    expect([0, 1, 2, 3, 4, 8].map(goAnyway)).toEqual([0, 1, 1, 1, 1, 2]);
    const state = begin('owned'), [anvil] = state.rocks;
    step(state);
    const cell = raise(state, anvil, 'popgun'), gun = cell === null ? undefined : at(anvil, cell);
    if (gun === undefined) throw new Error('No pop gun');
    expect(canUpgrade(state, gun)).toBe(true);
    state.owned.crew = gun.id;
    apply(state, { type: 'closeDown' });
    expect(canUpgrade(state, gun)).toBe(false);
    expect(apply(state, { type: 'upgrade', rock: 0, cell: gun.cell })).toEqual([]);
    expect(at(anvil, gun.cell)).toBe(gun);
  });
  it('is not the same crew every time, nor in every belt', () => {
    const met = [1, 2, 3, 4].map((seed) => { const state = begin('owned', seed); step(state); return Array.from({ length: 5 }, () => { const kind = crewOf(state)?.kind; until(state, 'undocked'); return kind; }).join(' '); });
    expect(new Set(met).size).toBe(4);
    for (const kinds of met) expect(new Set(kinds.split(' ')).size).toBeGreaterThan(1);
  });
  it('shows a light on an empty rock, and gives something back only to who has people to send', () => {
    const found = new Set<string>();
    for (let seed = 1; seed < 9; seed += 1) {
      const state = begin('owned', seed), [anvil] = state.rocks;
      for (const { kind, cell } of [...anvil.buildings]) if (BUILDINGS[kind].workers > 0 && kind !== 'turret') apply(state, { type: 'shut', rock: 0, cell });
      while (state.owned.light === null) { until(state, 'undocked'); anvil.people = 20; state.raid.coming = []; }
      const { light } = state.owned;
      anvil.people = supply(state, anvil).workersUsed + light.needs - 1;
      expect(apply(state, { type: 'sendOut' })).toEqual([]);
      anvil.people = 20;
      expect(apply(state, { type: 'sendOut' })).toEqual([{ type: 'sentOut' }]);
      expect(anvil.people).toBe(20 - light.needs);
      expect(apply(state, { type: 'sendOut' })).toEqual([]);
      until(state, 'undocked');
      state.raid.coming = [];
      expect(state.owned.light).toBe(light);
      const want = wantOut(state), { people } = anvil;
      until(state, 'broughtBack');
      expect(anvil.people).toBe(people - want + light.needs + (light.is === 'people' ? light.brings : 0));
      expect(state.owned.light).toBeNull();
      found.add(light.is);
    }
    expect(found.size).toBe(2);
  });
  it('lets a building be shut and opened for nothing, and gives its workers to the next one', () => {
    const state = begin('owned');
    step(state);
    const [anvil] = state.rocks, mine = anvil.buildings.find(({ kind }) => kind === 'mine');
    if (mine === undefined) throw new Error('No mine');
    const before = supply(state, anvil).workersUsed, { credits } = state;
    expect(apply(state, { type: 'shut', rock: 0, cell: mine.cell })).toEqual([{ type: 'shut', rock: 0, cell: mine.cell, frees: true }]);
    expect(mine.on).toBe(false);
    expect(supply(state, anvil).workersUsed).toBeLessThan(before);
    apply(state, { type: 'shut', rock: 0, cell: mine.cell });
    expect(mine.on).toBe(true);
    expect(state.credits).toBe(credits);
    expect(apply(begin('patches'), { type: 'shut', rock: 0, cell: 14 })).toEqual([]);
  });
  it('is raided after every second hauler, with the usual warning, and not always from the same side', () => {
    const state = begin('owned'), from: string[] = [];
    state.rocks[0].people = 60;
    for (let n = 0; n < 3; n += 1) {
      until(state, 'undocked');
      expect(nextRaid(state)).toBeNull();
      until(state, 'undocked');
      expect(nextRaid(state)).toBeGreaterThanOrEqual(3 * DAY);
      until(state, 'raid');
      const [ship] = state.rocks[0].ships.filter(({ side }) => side !== 'us');
      if (ship === undefined) throw new Error('No raider');
      from.push(Math.abs(ship.x) > Math.abs(ship.y) ? (ship.x > 0 ? 'right' : 'left') : ship.y > 0 ? 'front' : 'back');
      state.rocks[0].ships = [];
    }
    expect(new Set(from).size).toBe(3);
    expect(from).not.toContain('front');
  });
  it('ends when nobody is left', () => {
    const state = begin('owned');
    state.rocks[0].people = 1;
    until(state, 'lost');
    expect([state.rocks[0].people, scoreOf(state)]).toEqual([0, 1]);
  });
});
