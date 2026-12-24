import { describe, expect, it } from 'vitest';
import { costOf, lacking, powerOf, supply } from './colony';
import { BUILD_TICKS, DAY, HAULER, REPAIR, type Kind } from './content';
import { CONTRACTS, type ContractId } from './contracts';
import { goalLine, goalOf } from './goal';
import { newGame } from './newGame';
import { nextRaid } from './raid';
import { PLAIN, rulesFor, STANDARD, type Setup } from './rules';
import { newBuilding, newColony, type Colony, type GameState } from './state';
import { apply, step } from './step';
import { SYSTEMS } from './systems';
import { hauler } from './trade';

const IDS = Object.keys(CONTRACTS) as ContractId[];
const game = (setup: Partial<Setup> = {}, contract: ContractId = '2'): GameState => newGame(contract, 4, { ...PLAIN, ...setup });
function put(state: GameState, colony: Colony, kind: Kind, cell: number): void {
  colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
  state.nextId += 1;
}
/** A game with a second rock of ours, and one of the Hollum's. */
function belt(): { state: GameState; anvil: Colony; second: Colony; theirs: Colony } {
  const state = game(), [anvil] = state.rocks;
  const second = newColony(3, 'us', anvil.site, 4, 100), theirs = newColony(5, 'hollum', anvil.site, 0, 101);
  state.rocks.push(second, theirs);
  state.nextId = 102;
  return { state, anvil, second, theirs };
}

describe('every system', () => {
  it('starts each contract with a whole slice of its own, and survives a save', () => {
    const names = SYSTEMS.flatMap(({ slice }) => slice?.name ?? []);
    expect(new Set(names).size).toBe(names.length);
    for (const id of IDS) {
      const state = game({}, id);
      for (const { slice } of SYSTEMS) if (slice !== undefined) expect(slice.whole(state[slice.name]), slice.name).toBe(true);
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    }
  });
});

describe('goals', () => {
  it('are not met at the start of any contract, and can be put in words', () => {
    for (const id of IDS) {
      const { done, of, text } = goalOf(game({}, id));
      expect(done, id).toBeLessThan(of);
      expect(text).not.toBe('');
    }
    expect(goalLine(CONTRACTS['1'].goal)).toBe('Ship 240 crates');
  });
  it('win the contract as soon as they are met', () => {
    const state = game({}, '3b');
    state.orders.filled = 3;
    expect(step(state)).toContainEqual({ type: 'won' });
    expect(state.result).toBe('won');
  });
});

describe('rules', () => {
  it('are the usual ones when nothing changes them', () => { expect(rulesFor(PLAIN)).toEqual(STANDARD); });
  it('are changed by captains, blueprints, conditions and terms', () => {
    const debtor = game({ captain: 'debtor' });
    expect(debtor.credits).toBe(STANDARD.startCredits + 600);
    debtor.tick = (HAULER.first - 1) * DAY;
    debtor.rocks[0].stores.ember = 10;
    expect(apply(debtor, { type: 'load', rock: 0, ore: 'ember', crates: 10 }).map((e) => e.type === 'sold' && e.credits > 0)).toEqual([...Array<boolean>(9).fill(true), false]);

    const paper = game({ blueprints: ['paper', 'hungry'] });
    expect(costOf(paper, 'solar')).toBe(costOf(game(), 'solar') / 2);
    expect(powerOf(paper, 'turret')).toBe(0);
    // Being insured changes what is paid back, and leaves repairs at the captain's price.
    expect(game({ captain: 'racer', blueprints: ['insured'] }).rules).toMatchObject({ repairCost: REPAIR * 1.5, payback: 1.5 });

    const dust = game({ condition: 'dust' }), [anvil] = dust.rocks;
    put(dust, anvil, 'solar', 0);
    expect(supply(dust, anvil).power).toBe(supply(game(), game().rocks[0]).power + 3);

    const hold = game({ blueprints: ['hold'] });
    hold.tick = (HAULER.first - 1 + 9) * DAY;
    expect(hauler(hold).docked).toBe(true);

    const short = game({ terms: ['short'] });
    short.tick = 96 * DAY;
    step(short);
    expect(short.result).toBe('lost');
  });
});

describe('effects', () => {
  it('give and take what a reply says, and never what is not there', () => {
    const state = game(), [anvil] = state.rocks;
    state.credits = 100;
    expect(apply(state, { type: 'effect', rock: 0, effect: { credits: -120 } })).toEqual([]);
    expect(state.credits).toBe(100);
    expect(apply(state, { type: 'effect', rock: 0, effect: { credits: -80 } })).toHaveLength(1);
    expect(state.credits).toBe(20);
    apply(state, { type: 'effect', rock: 0, effect: { crates: { ore: 'ember', n: 3 } } });
    apply(state, { type: 'effect', rock: 0, effect: { crates: { ore: 'ember', n: -4 } } });
    expect(anvil.stores.ember).toBe(3);
    expect(apply(state, { type: 'effect', rock: 0, effect: { people: -99 } })).toEqual([]);
    expect(anvil.people).toBe(4);
    apply(state, { type: 'effect', rock: 0, effect: { tank: 'air' } });
    expect(anvil.tanks.air).toBeGreaterThan(state.tick);
  });
  it('can send a raid, but never without warning', () => {
    const state = game({}, '1'), [anvil] = state.rocks;
    apply(state, { type: 'effect', rock: 0, effect: { raid: { who: 'hollum', ships: 2 } } });
    const due = nextRaid(state) ?? 0;
    expect(due).toBeGreaterThanOrEqual(STANDARD.raidWarningDays * DAY);
    for (let n = 0; n < due; n += 1) step(state);
    expect(anvil.ships.filter((ship) => ship.side === 'hollum')).toHaveLength(2);
    expect(nextRaid(state)).toBeNull();
  });
});

describe('more rocks than one', () => {
  it('are built on, lit and raided apart from each other', () => {
    const { state, anvil, second } = belt();
    const cell = anvil.site.seams.findIndex((seam, c) => seam === null && c !== anvil.buildings[0]?.cell && !anvil.site.craters.includes(c));
    apply(state, { type: 'build', rock: 3, kind: 'solar', cell });
    expect([anvil.buildings.length, second.buildings.length]).toEqual([1, 2]);
    state.raid.coming.push({ due: 5, rock: 3, who: 'grund', ships: 1, volleys: 2 });
    for (let n = 0; n < 5; n += 1) step(state);
    expect([anvil.ships.length, second.ships.length]).toEqual([0, 2]);
  });
  it('leave effects on rocks that are not ours to the systems they belong to', () => {
    const { state } = belt();
    expect(apply(state, { type: 'effect', rock: 5, effect: { raid: { who: 'kryll', ships: 1 } } })).toHaveLength(1);
    expect(apply(state, { type: 'effect', rock: 5, effect: { credits: 50 } })).toEqual([]);
  });
  it('take no orders from us when they are not ours', () => {
    const { state, theirs } = belt();
    expect(lacking(state, theirs, 'solar')).toBeNull();
    expect(apply(state, { type: 'alert', rock: 5 })).toEqual([]);
    expect(apply(state, { type: 'alert', rock: 99 })).toEqual([]);
    expect(theirs.alert).toBe(false);
  });
});
