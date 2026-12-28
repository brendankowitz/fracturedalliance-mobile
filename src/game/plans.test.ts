import { describe, expect, it } from 'vitest';
import { CELLS, COMMAND_CELL } from './board';
import { lacking, openTo, powerOf } from './colony';
import { BUILD_TICKS, BUILDINGS, DAY, type Kind } from './content';
import { carryFrom, type Carry } from './carry';
import { CONTRACTS, type ContractId } from './contracts';
import { newGame } from './newGame';
import { canUpgrade, copyCost, forSale, landsIn, sellsCopy, upgradeCost } from './plans';
import { newShip } from './hulls';
import { flightLeft } from './move';
import { at, dayOf, newBuilding, type Building, type GameState } from './state';
import { apply, step } from './step';
import { hauler } from './trade';
import { hasPlans, isTurret, plansCost, TURRETS } from './turrets';

const NOTHING: Carry = { trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, flagship: newGame('1', 1).fleet.flagship, craters: [], refused: null, unlocks: [], hints: 0, plans: [], copied: false, joined: null };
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
const order = (state: GameState, kind: Kind): void => { expect(apply(state, { type: 'buyPlans', kind })).toEqual([{ type: 'plansOrdered', kind }]); };
/** Goes on until plans land, and gives the day and what they were for. */
function land(state: GameState): [number, readonly Kind[]] {
  for (let n = 0; n < 60 * DAY; n += 1) for (const event of step(state)) if (event.type === 'plansLanded') return [dayOf(state), event.kinds];
  throw new Error('No plans came');
}
const until = (state: GameState, day: number): void => { while (dayOf(state) < day) step(state); };
const build = (state: GameState, kind: Kind, cell: number): boolean => { apply(state, { type: 'build', rock: 0, kind, cell }); return at(state.rocks[0], cell)?.kind === kind; };

describe('An order', () => {
  it('comes with the next hauler, and says from the start on which day', () => {
    const state = rich();
    until(state, 3);
    const wait = landsIn(state, 'turret');
    order(state, 'turret');
    expect(landsIn(state, 'turret')).toBe(wait);
    const from = state.tick;
    expect(land(state)).toEqual([8, ['turret']]);
    expect(state.tick - from).toBe(wait);
    expect([hasPlans(state, 'turret'), state.plans.coming]).toEqual([true, []]);
  });
  it('waits for the one after when a hauler is tied up here', () => {
    const state = rich('5b');
    until(state, 5);
    order(state, 'turret');
    until(state, 9);
    expect(state.plans.owned).toEqual(['turret']);
    const wait = landsIn(state, 'catcher'), from = state.tick;
    order(state, 'catcher');
    expect(land(state)).toEqual([20, ['catcher']]);
    expect(state.tick - from).toBe(wait);
  });
  it('comes later when a battle keeps the hauler out, and not with one that only comes back after it', () => {
    const away = (state: GameState, from: number, back: number): void => { state.fleet.away = { from: (from - 1) * DAY, back: (back - 1) * DAY }; };
    const held = rich(), broken = rich();
    order(held, 'turret');
    away(held, 7, 10);
    until(held, 9);
    expect(landsIn(held, 'turret')).toBe(DAY);
    expect(land(held)[0]).toBe(10);
    until(broken, 9);
    order(broken, 'turret');
    away(broken, 10, 11);
    until(broken, 10);
    expect([hauler(broken).docked, landsIn(broken, 'turret')]).toEqual([false, 10 * DAY]);
    expect(land(broken)[0]).toBe(20);
  });
  it('misses a rock that is under way', () => {
    const state = rich('5a');
    order(state, 'turret');
    state.burn.flight = { x: 0, y: 0, beside: null, since: state.tick, pace: 1, stalled: null };
    const left = flightLeft(state);
    expect(landsIn(state, 'turret') > left && (landsIn(state, 'turret') - 7 * DAY) % (12 * DAY) === 0).toBe(true);
  });
  it('for both kinds can be on its way at once', () => {
    const state = rich('5b');
    order(state, 'turret');
    order(state, 'catcher');
    expect(land(state)).toEqual([8, ['turret', 'catcher']]);
  });
});

describe('A copy from Odo', () => {
  it('costs more, can be used at once, and changes nobody’s trust', () => {
    const state = rich('4'), before = { credits: state.credits, trust: { ...state.relations.trust } };
    expect(copyCost('turret')).toBeGreaterThan(plansCost('turret'));
    expect(apply(state, { type: 'copyPlans', kind: 'turret' })).toEqual([{ type: 'plansCopied', kind: 'turret' }]);
    expect(state.credits).toBe(before.credits - copyCost('turret'));
    expect(state.relations.trust).toEqual(before.trust);
    expect(build(state, 'turret', 6)).toBe(true);
    expect([apply(state, { type: 'copyPlans', kind: 'turret' }), apply(state, { type: 'buyPlans', kind: 'turret' })]).toEqual([[], []]);
  });
  it('is only for sale where he can be called, trusts us, and has a command, and not while an order is on its way', () => {
    const sells = (contract: ContractId, change: (state: GameState) => void = () => undefined): boolean => { const state = rich(contract); change(state); return sellsCopy(state, 'turret'); };
    expect((['1', '2', '3a', '3b', '4', '5a', '5b', '6'] as const).filter((id) => sells(id))).toEqual(['3b', '4', '5a', '5b']);
    expect(sells('4', (s) => { s.relations.trust.hollum = 0; })).toBe(false);
    expect(sells('4', (s) => { s.relations.broken = ['hollum']; })).toBe(false);
    expect(sells('4', (s) => { order(s, 'turret'); })).toBe(false);
    const refused = rich('2');
    expect([apply(refused, { type: 'copyPlans', kind: 'turret' }), refused.plans.owned]).toEqual([[], []]);
  });
});

describe('Plans', () => {
  it('are needed for a twin turret and a missile catcher, and not for a pop gun', () => {
    const state = rich('5b');
    expect(lacking(state, state.rocks[0], 'turret')).toBe('Needs the plans');
    expect((['popgun', 'turret', 'catcher'] as const).map((kind, n) => build(state, kind, FREE[n] ?? 0))).toEqual([true, false, false]);
  });
  it('come before the ground, so no square is open to a kind without them', () => {
    const state = newGame('2', 4), [anvil] = state.rocks;
    expect(openTo(state, anvil, 'popgun').length).toBeGreaterThan(0);
    expect(openTo(state, anvil, 'turret')).toEqual([]);
    state.plans.owned = ['turret'];
    expect(openTo(state, anvil, 'turret')).toEqual(openTo(state, anvil, 'popgun'));
  });
  it('are paid for once, and open every one after that', () => {
    const state = rich('5b'), before = state.credits;
    order(state, 'catcher');
    expect(apply(state, { type: 'buyPlans', kind: 'catcher' })).toEqual([]);
    expect(state.credits).toBe(before - plansCost('catcher'));
    expect(build(state, 'catcher', 6)).toBe(false);
    expect(land(state)).toEqual([8, ['catcher']]);
    expect(apply(state, { type: 'buyPlans', kind: 'catcher' })).toEqual([]);
    state.credits = before;
    expect([build(state, 'catcher', 6), build(state, 'catcher', 8), build(state, 'turret', 10)]).toEqual([true, true, false]);
  });
  it('cannot be had for too little money, for what needs none, or where they are of no use', () => {
    const poor = rich();
    poor.credits = plansCost('turret') - 1;
    for (const [state, kind] of [[poor, 'turret'], [rich(), 'popgun'], [rich(), 'mine'], [rich('5a'), 'catcher'], [rich('1'), 'turret']] as const) {
      expect(apply(state, { type: 'buyPlans', kind })).toEqual([]);
      expect(state.plans).toEqual({ owned: [], coming: [], copied: null });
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
    const state = rich('5b');
    state.plans.owned = ['turret'];
    order(state, 'catcher');
    // The contract is over before they land.
    const { plans } = carryFrom(state, NOTHING);
    expect(plans).toEqual(['turret', 'catcher']);
    const next = newGame('3a', 2, { captain: null, blueprints: [], friend: null, condition: null, terms: [], shape: null, scenario: null, carry: { ...NOTHING, plans }, tale: null });
    expect(hasPlans(next, 'turret')).toBe(true);
    expect(next.plans).toEqual({ owned: ['turret', 'catcher'], coming: [], copied: null });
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
