import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL } from './board';
import { lacking, powerOf } from './colony';
import { BUILD_TICKS, BUILDINGS, DAY, type Kind } from './content';
import { CONTRACTS, type ContractId } from './contracts';
import { newGame } from './newGame';
import { canUpgrade, forSale, upgradeCost } from './plans';
import { newShip } from './hulls';
import { at, newBuilding, type Building, type GameState } from './state';
import { apply, step } from './step';
import { hasPlans, isTurret, plansCost, TURRETS } from './turrets';

const FREE = [0, 1, 2, 3].map((n) => n + 6);
/** A flat rock with money and people for anything, and power for as much as `solar` panels give. */
function rich(contract: ContractId = '2', solar = 4): GameState {
  const state = newGame(contract, 1), [anvil] = state.rocks;
  state.credits = 5000;
  anvil.people = 30;
  anvil.site = { craters: [], seams: Array.from({ length: CELLS }, () => null) };
  for (let n = 0; n < solar; n += 1) put(state, 'solar', 30 + n);
  return state;
}
function put(state: GameState, kind: Kind, cell: number): Building {
  const b = newBuilding(state.nextId, kind, cell, BUILD_TICKS);
  state.nextId += 1;
  state.rocks[0].buildings.push(b);
  return b;
}
const build = (state: GameState, kind: Kind, cell: number): boolean => { apply(state, { type: 'build', rock: 0, kind, cell }); return at(state.rocks[0], cell)?.kind === kind; };

describe('Plans', () => {
  it('are needed for a twin turret and a missile catcher, and not for a pop gun', () => {
    const state = rich('5b');
    expect(lacking(state, state.rocks[0], 'turret')).toBe('Needs the plans');
    expect((['popgun', 'turret', 'catcher'] as const).map((kind, n) => build(state, kind, FREE[n] ?? 0))).toEqual([true, false, false]);
  });
  it('are paid for once, and open every one after that', () => {
    const state = rich('5b'), before = state.credits;
    expect(apply(state, { type: 'buyPlans', kind: 'catcher' })).toEqual([{ type: 'planned', kind: 'catcher' }]);
    expect(apply(state, { type: 'buyPlans', kind: 'catcher' })).toEqual([]);
    expect(state.credits).toBe(before - plansCost('catcher'));
    expect([build(state, 'catcher', 6), build(state, 'catcher', 8), build(state, 'turret', 10)]).toEqual([true, true, false]);
  });
  it('cannot be had for too little money, for what needs none, or where they are of no use', () => {
    const poor = rich();
    poor.credits = plansCost('turret') - 1;
    for (const [state, kind] of [[poor, 'turret'], [rich(), 'popgun'], [rich(), 'mine'], [rich('5a'), 'catcher'], [rich('1'), 'turret']] as const) {
      expect(apply(state, { type: 'buyPlans', kind })).toEqual([]);
      expect(state.plans.owned).toEqual([]);
    }
  });
  it('for the catcher are for sale only where missiles come', () => {
    for (const id of Object.keys(CONTRACTS) as ContractId[]) if (CONTRACTS[id].ready) expect(forSale(newGame(id, 1), 'catcher'), id).toBe(newGame(id, 1).barrage.annex !== null);
  });
  it('come with a turret that Helion gives away, for that one', () => {
    const state = rich();
    state.quick.free = ['turret'];
    expect([build(state, 'turret', 6), build(state, 'turret', 8)]).toEqual([true, false]);
    expect(state.credits).toBe(5000);
  });
  it('go on to the next contract', () => {
    const state = rich();
    apply(state, { type: 'buyPlans', kind: 'turret' });
    const next = newGame('3a', 2, { captain: null, blueprints: [], friend: null, condition: null, terms: [], shape: null, carry: { trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, flagship: state.fleet.flagship, craters: [], unlocks: [], hints: 0, plans: state.plans.owned } });
    expect(hasPlans(next, 'turret')).toBe(true);
  });
});

describe('A pop gun made into a twin turret', () => {
  const planned = (solar = 4): GameState => { const state = rich('2', solar); state.plans.owned = ['turret']; return state; };
  it('stays where it is, costs the difference, and is a building site for a day', () => {
    const state = planned(), old = put(state, 'popgun', 6), before = state.credits;
    expect(canUpgrade(state, old)).toBe(true);
    expect(apply(state, { type: 'upgrade', rock: 0, cell: 6 })).toContainEqual({ type: 'placed', rock: 0, cell: 6 });
    expect(state.credits).toBe(before - (BUILDINGS.turret.cost - BUILDINGS.popgun.cost));
    state.rocks[0].ships.push(newShip(state, 'kryll', 'raider', { x: 0, y: -100, heading: Math.PI / 2 }, 9, COMMAND_CELL));
    for (let n = 0; n < DAY - 1; n += 1) expect(step(state).some((event) => event.type === 'fired' && event.building !== null)).toBe(false);
    expect(at(state.rocks[0], 6)).toMatchObject({ kind: 'turret', on: false });
    step(state);
    step(state);
    expect(at(state.rocks[0], 6)).toMatchObject({ kind: 'turret', on: true });
  });
  it('needs the plans, the money, the power, and a gun that is whole', () => {
    const refused = (state: GameState): void => { expect(apply(state, { type: 'upgrade', rock: 0, cell: 6 })).toEqual([]); expect(at(state.rocks[0], 6)?.kind).toBe('popgun'); };
    const unplanned = rich(), poor = planned(), dark = planned(0), hurt = planned();
    for (const state of [unplanned, poor, dark, hurt]) put(state, 'popgun', 6);
    poor.credits = upgradeCost(poor) - 1;
    for (const cell of [7, 8]) put(dark, 'refinery', cell);
    for (const b of hurt.rocks[0].buildings) b.hurt = true;
    for (const state of [unplanned, poor, dark, hurt]) refused(state);
  });
  it('pays nothing back when the pop gun was a present', () => {
    const state = planned();
    state.quick.free = ['popgun'];
    build(state, 'popgun', 6);
    for (let n = 0; n <= DAY; n += 1) step(state);
    apply(state, { type: 'upgrade', rock: 0, cell: 6 });
    const before = state.credits;
    apply(state, { type: 'scrap', rock: 0, cell: 6 });
    expect(state.credits).toBe(before);
  });
});

describe('What shoots from the ground', () => {
  it('needs no power with hungry guns, whatever its kind', () => {
    const state = rich();
    state.rules = { ...state.rules, turretsNeedAlert: true };
    for (const kind of Object.keys(TURRETS) as Kind[]) { expect(isTurret({ kind })).toBe(true); expect(powerOf(state, kind)).toBe(0); }
    expect(powerOf(state, 'mine')).toBe(BUILDINGS.mine.power);
  });
  it.each([['popgun', true], ['turret', true], ['catcher', false]] as const)('a %s shoots at ships: %s', (kind, does) => {
    const state = rich();
    put(state, kind, 6);
    state.rocks[0].ships.push(newShip(state, 'kryll', 'raider', { x: 0, y: -100, heading: Math.PI / 2 }, 9, COMMAND_CELL));
    let fired = false;
    for (let n = 0; n < DAY; n += 1) if (step(state).some((event) => event.type === 'fired' && event.building !== null)) fired = true;
    expect(fired).toBe(does);
  });
});
