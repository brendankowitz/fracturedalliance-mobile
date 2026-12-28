/** What captains, blueprints, local conditions and belt shapes do. Those of the fleet, missiles, engines and map are tested with those. */
import { describe, expect, it } from 'vitest';
import { ENGINE_CELLS, touches } from './board';
import { canBuild, costOf, daysLeft, digging, effectHere, fits, housesHere, isComfortable, lacking, daily, salvage, supply } from './colony';
import { BUILD_TICKS, BUILDINGS, DAY, HAULER, HOUSING, ODO, ORES, RUSH, type Kind } from './content';
import { PLAIN_FLAGSHIP } from './fleet';
import { newGame } from './newGame';
import { launch, nextRaid, pickTarget, planRaid, strike, warning } from './raid';
import { PLAIN, type Setup } from './rules';
import { newBuilding, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import { buyer, priceOf } from './trade';

const CARRY = { trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, flagship: PLAIN_FLAGSHIP, craters: [], refused: null, plans: [], copied: false, joined: null, unlocks: [], hints: 0 };
/** Contract 1, where no raid spoils the counting. */
const game = (setup: Partial<Setup> = {}): GameState => { const state = newGame('1', 4, { ...PLAIN, ...setup }); state.credits = 5000; return state; };
/** Puts one up on the first ground that takes it, already finished. */
function put(state: GameState, kind: Kind): number {
  const [anvil] = state.rocks, cell = Array.from({ length: 36 }, (_, c) => c).find((c) => fits(state, anvil, kind, c)) ?? -1;
  anvil.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
  state.nextId += 1;
  return cell;
}
const run = (state: GameState, ticks: number): GameEvent[] => Array.from({ length: ticks }, () => step(state)).flat();

describe('captains', () => {
  it('the union rep: nine to a hauler, and half the rent for ten days after an alert', () => {
    const state = game({ captain: 'union' }), [anvil] = state.rocks, usual = daily(state, anvil).rent;
    apply(state, { type: 'alert', rock: 0 });
    apply(state, { type: 'alert', rock: 0 });
    expect(daily(state, anvil).rent).toBe(Math.floor(usual / 2));
    state.tick += 10 * DAY;
    expect(daily(state, anvil).rent).toBe(usual);
    expect(state.rules.seats).toBe(9);
  });
  it('the smuggler: sells to Odo when no hauler is in, for less, and is trusted less by Vex', () => {
    const state = game({ captain: 'smuggler' }), [anvil] = state.rocks;
    anvil.stores.ember = 5;
    expect(state.relations.trust.kryll).toBe(0);
    expect(buyer(state, anvil)).toBe('odo');
    const [sold] = apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 1 }), before = priceOf(game(), 'ember');
    expect(sold).toMatchObject({ type: 'sold', credits: before * ODO.pays });
    expect(state.shipped).toBe(1);
    state.tick = (HAULER.first - 1) * DAY;
    expect(buyer(state, anvil)).toBe('hauler');
    expect(buyer(game(), game().rocks[0])).toBeNull();
  });
  it('the smuggler: Odo takes no part in what is owed to Marlow', () => {
    const state = game({ captain: 'smuggler' });
    state.rocks[0].stores.ember = 5;
    state.loan = { taken: true, owed: 3 };
    expect(apply(state, { type: 'load', rock: 0, ore: 'ember', crates: 1 })[0]).not.toMatchObject({ credits: 0 });
    expect(state.loan.owed).toBe(3);
  });
  it('the botanist: a life dome for 18', () => {
    const botanist = game({ captain: 'botanist' }), usual = game();
    for (const state of [botanist, usual]) { put(state, 'solar'); put(state, 'life'); }
    expect(supply(botanist, botanist.rocks[0], true).air - supply(usual, usual.rocks[0], true).air).toBe(6);
  });
});

describe('blueprints', () => {
  it('deep veins: twice as much for 40 days, and then the seam is dry', () => {
    const state = game({ blueprints: ['veins'] }), [anvil] = state.rocks, cell = put(state, 'mine');
    step(state);
    expect(digging(state, anvil)).toBe(2);
    expect(daysLeft(state, anvil, cell)).toBe(40);
    const events = Array.from({ length: 40 }, () => { anvil.stores.ember = 0; return run(state, DAY); }).flat();
    expect(events).toContainEqual({ type: 'dry', rock: 0, cell, ore: 'ember' });
    expect(anvil.site.seams[cell]).toBeNull();
    expect(digging(state, anvil)).toBe(0);
    expect(run(state, 3 * DAY).some((e) => e.type === 'dug')).toBe(false);
  });
  it('deep veins: the last seam of an ore only goes back to one crate a day, so that nobody can ask for what is not there', () => {
    const state = game({ blueprints: ['veins'] }), [anvil] = state.rocks, cell = put(state, 'mine'), ore = anvil.site.seams[cell];
    anvil.site = { ...anvil.site, seams: anvil.site.seams.map((seam, at) => (at !== cell && seam === ore ? null : seam)) };
    const events = Array.from({ length: 41 }, () => { anvil.stores.ember = 0; return run(state, DAY); }).flat();
    expect(events.some((e) => e.type === 'dry')).toBe(false);
    expect([anvil.site.seams[cell], digging(state, anvil), daysLeft(state, anvil, cell)]).toEqual([ore, 1, null]);
  });
  it('deep veins: a seam under a crater or an engine is no other place to dig, so the last one that can be dug stays', () => {
    const state = game({ blueprints: ['veins'] }), [anvil] = state.rocks, cell = put(state, 'mine'), ore = anvil.site.seams[cell] ?? null;
    const [crater = 0, under = 0] = ENGINE_CELLS.filter((at) => at !== cell);
    anvil.site = { seams: anvil.site.seams.map((seam, at) => (at === cell || at === crater || at === under ? ore : seam === ore ? null : seam)), craters: [...anvil.site.craters, crater] };
    anvil.buildings.push(newBuilding((state.nextId += 1) - 1, 'engine', under, DAY));
    const events = Array.from({ length: 41 }, () => { anvil.stores.ember = 0; return run(state, DAY); }).flat();
    expect(events.some((e) => e.type === 'dry')).toBe(false);
    expect(anvil.site.seams[cell]).toBe(ore);
  });
  it('salvage rights: three crates from every ship shot down, as far as there is room', () => {
    const state = game({ blueprints: ['salvage'] }), [anvil] = state.rocks, events: GameEvent[] = [];
    for (let n = 0; n < 40; n += 1) salvage(state, anvil, n, { x: 0, y: 0 }, events);
    expect(events[0]).toMatchObject({ type: 'salvaged', crates: 3 });
    expect(new Set(events.map((e) => e.type === 'salvaged' && e.ore)).size).toBe(ORES.length);
    expect(lacking(state, anvil, 'vault')).toBeNull();
    const plain: GameEvent[] = [], usual = game();
    salvage(usual, usual.rocks[0], 1, { x: 0, y: 0 }, plain);
    expect(plain).toEqual([]);
  });
  it('deep wells: anywhere, for eight', () => {
    const state = game({ blueprints: ['wells'] }), [anvil] = state.rocks;
    put(state, 'solar');
    put(state, 'solar');
    const dry = anvil.site.seams.findIndex((seam, c) => seam === null && fits(state, anvil, 'water', c));
    expect(canBuild(state, anvil, 'water', dry)).toBe(true);
    expect(effectHere(state, anvil, 'water', dry)).toContain('8');
  });
  it('hungry guns: no power, and not a shot before the red alert', () => {
    const shots = (blueprints: Setup['blueprints'], alert: boolean): number => {
      const state = game({ blueprints }), [anvil] = state.rocks;
      if (!blueprints.includes('hungry')) put(state, 'solar');
      put(state, 'turret');
      if (alert) apply(state, { type: 'alert', rock: 0 });
      launch(state, anvil, { who: 'kryll', ships: 2, volleys: 1 }, []);
      return run(state, 4 * DAY).filter((e) => e.type === 'fired' && e.side === 'us' && e.building !== null).length;
    };
    expect(shots(['hungry'], false)).toBe(0);
    expect(shots(['hungry'], true)).toBeGreaterThan(0);
    expect(shots([], false)).toBeGreaterThan(0);
  });
  it('buried vaults: raiders look for habitats, and pass the vaults by', () => {
    const aims = (blueprints: Setup['blueprints']): (Kind | undefined)[] => {
      const state = game({ blueprints }), [anvil] = state.rocks;
      for (const kind of ['solar', 'vault', 'habitat', 'vault', 'life'] as const) put(state, kind);
      return Array.from({ length: 12 }, () => { const cell = pickTarget(state, anvil, new Set()); return anvil.buildings.find((b) => b.cell === cell)?.kind; });
    };
    expect(new Set(aims([]))).toEqual(new Set(['vault']));
    expect(new Set(aims(['buried']))).toEqual(new Set(['habitat']));
  });
  it('well insured: the price and half again for what is destroyed, and the usual price for repairs', () => {
    const paid = (blueprints: Setup['blueprints']): number => {
      const state = game({ blueprints }), [anvil] = state.rocks, cell = put(state, 'refinery');
      strike(state, anvil, cell, { x: 0, y: 0 }, []);
      expect(state.credits).toBe(5000);
      strike(state, anvil, cell, { x: 0, y: 0 }, []);
      return state.credits - 5000;
    };
    expect(paid([])).toBe(0);
    expect(paid(['insured'])).toBe(1.5 * BUILDINGS.refinery.cost);
    expect(game({ blueprints: ['insured'] }).rules.repairCost).toBe(game().rules.repairCost);
  });
  it('paper walls: half the price, and one hit is enough', () => {
    const after = (blueprints: Setup['blueprints']): string[] => {
      const state = game({ blueprints }), events: GameEvent[] = [];
      strike(state, state.rocks[0], put(state, 'vault'), { x: 0, y: 0 }, events);
      return events.map((e) => e.type);
    };
    expect(after([])).toEqual(['hit']);
    expect(after(['paper'])).toEqual(['destroyed']);
    expect(costOf(game({ blueprints: ['paper'] }), 'vault')).toBe(BUILDINGS.vault.cost / 2);
  });
  it('loud neighbours: a habitat beside a mine houses as many as anywhere', () => {
    const houses = (blueprints: Setup['blueprints']): number => {
      const state = game({ blueprints }), [anvil] = state.rocks, mine = put(state, 'mine');
      const beside = Array.from({ length: 36 }, (_, c) => c).find((c) => touches(c, mine) && fits(state, anvil, 'habitat', c)) ?? -1;
      expect(beside).toBeGreaterThanOrEqual(0);
      return housesHere(state, anvil, beside);
    };
    expect(houses([])).toBeLessThan(HOUSING);
    expect(houses(['loud'])).toBe(HOUSING);
  });
  it.each([['loud neighbours', { blueprints: ['loud'] }], ['dust', { condition: 'dust' }]] as const)('%s: half the warning, but no raid comes sooner for it', (_, setup) => {
    const due = (state: GameState): number => { planRaid(state, { who: 'kryll', rock: 0, ships: 2 }, []); return (nextRaid(state) ?? 0); };
    expect(warning(game(setup))).toBe(Math.ceil(warning(game()) / 2));
    expect(due(game(setup))).toBe(due(game()));
  });
  it('old friends: the one that was chosen', () => {
    expect(game({ blueprints: ['friends'], friend: 'grund', carry: CARRY }).relations.trust).toMatchObject({ hollum: 2, grund: 3 });
    expect(game({ blueprints: ['friends'], friend: 'hollum', carry: CARRY }).relations.trust).toMatchObject({ hollum: 3, grund: 2 });
  });
});

describe('local conditions', () => {
  it('deep frost: more ice, and hungry habitats', () => {
    const ice = (state: GameState): number => state.rocks[0].site.seams.filter((seam) => seam === 'ice').length;
    expect(ice(game({ condition: 'frost' })) - ice(game())).toBe(4);
    expect(game({ condition: 'frost' }).rules.habitatPower).toBe(2 * game().rules.habitatPower);
  });
  it('an ore rush: high prices for 60 days, and then low ones', () => {
    const state = game({ condition: 'rush' }), average = (): number => ORES.reduce((sum, ore) => sum + state.prices[ore].level, 0) / ORES.length;
    expect(average()).toBe(RUSH.high);
    run(state, 50 * DAY);
    expect(average()).toBeGreaterThan(1.2);
    state.result = null;
    state.tick = 61 * DAY - 1;
    state.rocks[0].alert = true;
    for (let day = 0; day < 45; day += 1) { state.tick = (61 + day) * DAY - 1; step(state); }
    expect(average()).toBeLessThan(0.95);
  });
  it('a festival: twice the people, who pay half a credit in a crowd and three in comfort', () => {
    const state = game({ condition: 'festival' }), [anvil] = state.rocks;
    expect(state.rules.seats).toBe(2 * game().rules.seats);
    anvil.people = 60;
    expect(isComfortable(state, anvil)).toBe(false);
    expect(daily(state, anvil).rent).toBe(30);
    anvil.people = 2;
    expect(daily(state, anvil).rent).toBe(6);
  });
});

describe('belt shapes', () => {
  it('the core is richer, and the long drift has fewer haulers', () => {
    const seams = (setup: Partial<Setup>): number => game(setup).rocks[0].site.seams.filter((seam) => seam !== null).length;
    expect(seams({ shape: 'core' }) - seams({ shape: 'ring' })).toBe(3);
    expect(game({ shape: 'drift' }).rules.haulerEvery).toBeGreaterThan(game({ shape: 'ring' }).rules.haulerEvery);
  });
  it('the slow orbit takes prices up, and then down', () => {
    const state = game({ shape: 'orbit' }), at = (day: number): number => { while (state.tick < day * DAY) { state.result = null; step(state); } return ORES.reduce((sum, ore) => sum + state.prices[ore].level, 0) / ORES.length; };
    const high = at(18), low = at(42);
    expect(high).toBeGreaterThan(1.1);
    expect(low).toBeLessThan(0.9);
  });
});
