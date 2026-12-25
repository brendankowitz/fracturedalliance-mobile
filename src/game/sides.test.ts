import { describe, expect, it } from 'vitest';
import { grounded, siloRoom, WARHEADS } from './barrage';
import { CELLS } from './board';
import { fits, lacking } from './colony';
import { newWarship } from './hulls';
import { BUILD_TICKS, DAY } from './content';
import { MOST_SHIPS, stuck } from './fleet';
import { newGame } from './newGame';
import { ramCosts, runLacks } from './ram';
import { atPeace, homeOf, raidsBy } from './relations';
import { strike } from './raid';
import { garrison } from './rival';
import { PLAIN } from './rules';
import { LENT, enemyOf, refusedBy, stands, type Loan, type Party } from './sides';
import { contractOf, dayOf, newBuilding, type Colony, type GameState } from './state';
import { apply, step } from './step';
import { shootsShips } from './turrets';

const cells = Array.from({ length: CELLS }, (_, cell) => cell);
const war = (ally: Party | 'nobody' | null, loan: Loan = 'ships', seed = 3): GameState => {
  const state = newGame('6', seed, PLAIN);
  state.sides.loan = loan;
  if (ally !== null) apply(state, { type: 'side', ally });
  return state;
};
const pass = (state: GameState, days: number, each: (state: GameState) => void = () => undefined): void => { for (let n = 0; n < days * DAY && state.result === null; n += 1) { step(state); each(state); } };

describe('The rock of whoever we stand with', () => {
  it('costs no trust with them when we ram the other for them, while Vex still minds', () => {
    const state = war('grund'), rock = homeOf(state, 'hollum')?.rock ?? -1;
    Object.assign(state.relations.trust, { kryll: 3, hollum: 2, grund: 4 });
    expect(ramCosts(state, rock).lost).toEqual({ kryll: 1, hollum: 2, grund: 0 });
  });
  it.each([['grund', true], ['hollum', false]] as const)('turns a fleet round that set out for the Elder before we stood with %s: %s', (ally, turned) => {
    const state = war(null), home = homeOf(state, 'grund');
    if (home === undefined) throw new Error('Nobody home');
    state.fleet.ships.push({ id: 901, name: 'Early', hull: 'fighter', parts: ['gun', 'gun'], whole: 1, at: 0, ready: 0, stays: false, flown: false });
    apply(state, { type: 'sendFleet', from: 0, to: home.rock });
    apply(state, { type: 'side', ally });
    let round = false;
    for (let n = 0; n < 60 * DAY && !round && home.ships.length === 0; n += 1) round = step(state).some(({ type }) => type === 'fleetTurned');
    expect(round).toBe(turned);
    expect(home.ships.length > 0).toBe(!turned);
  });
  it('has turrets that leave us alone, and still shoot at anybody else who comes there to fight', () => {
    const state = war('grund'), home = homeOf(state, 'grund');
    if (home === undefined) throw new Error('Nobody home');
    home.buildings.push({ ...newBuilding(900, 'turret', cells.find((cell) => fits(state, home, 'turret', cell)) ?? 0, BUILD_TICKS), on: true });
    const [ours, other] = (['us', 'hollum'] as const).map((side, n) => newWarship(state, side, 'raider', { x: n * 90 - 45, y: -60, heading: 0 }, { hp: 999 })), hit = new Set<number>();
    if (ours === undefined || other === undefined) throw new Error('No ships');
    home.ships.push(ours, other);
    for (let n = 0; n < DAY; n += 1) {
      step(state);
      for (const { side, kind, target } of home.shots) if (side === 'grund' && kind === 'turret') hit.add(target);
    }
    expect([...hit]).toEqual([other.id]);
  });
});

describe('Whom we stand with', () => {
  it('is decided once, and only where two are at war over us', () => {
    const state = war('grund');
    apply(state, { type: 'side', ally: 'hollum' });
    expect([state.sides.ally, refusedBy(state)]).toEqual(['grund', 'hollum']);
    const other = newGame('4', 3, PLAIN);
    apply(other, { type: 'side', ally: 'grund' });
    expect(other.sides.ally).toBeNull();
  });
  it.each(['hollum', 'grund', 'nobody'] as const)('brings ships two days later from %s', (ally) => {
    const state = war(ally), before = state.fleet.ships.length;
    pass(state, 1.9);
    expect(state.fleet.ships.length).toBe(before);
    pass(state, 0.2);
    expect(state.fleet.ships.length).toBe(before + LENT.ships[ally].length);
  });
  it('brings a silo that costs nothing, and its missiles once it stands', () => {
    const state = war('hollum', 'missiles'), [anvil] = state.rocks;
    pass(state, 2.1);
    expect(state.quick.free).toContain('silo');
    const { credits } = state, cell = cells.find((spot) => fits(state, anvil, 'silo', spot)) ?? 0;
    apply(state, { type: 'build', rock: 0, kind: 'silo', cell });
    expect(state.credits).toBe(credits);
    expect(state.quick.free).not.toContain('silo');
    pass(state, 12);
    expect(Object.values(state.barrage.stock).reduce((a, b) => a + b, 0)).toBe(Math.min(siloRoom(state), LENT.missiles.length));
    expect(state.sides.crated).toBe(false);
  });
});

describe('What we are lent when there is no room for it', () => {
  const total = (state: GameState): number => Object.values(state.barrage.stock).reduce((a, b) => a + b, 0);
  it('are ships that wait for a berth each', () => {
    const state = war('hollum'), { ships } = state.fleet, spare = (n: number): GameState['fleet']['ships'][number] => ({ id: 900 + n, name: `Spare ${n}`, hull: 'scout', parts: ['gun'], whole: 1, at: 0, ready: 0, stays: false, flown: false });
    state.nextId = 1000;
    while (ships.length < MOST_SHIPS - 1) ships.push(spare(ships.length));
    pass(state, 2.1);
    expect([ships.length, state.sides.waits.ships.length]).toEqual([MOST_SHIPS, 2]);
    state.fleet.ships = ships.filter(({ name }) => !name.startsWith('Spare'));
    pass(state, 0.1);
    expect([state.fleet.ships.filter(({ hull }) => hull === 'fighter').length, state.sides.waits.ships.length]).toEqual([LENT.ships.hollum.length, 0]);
  });
  it('are missiles that a small silo does not hold, until some have been fired', () => {
    const state = war('hollum', 'missiles'), [anvil] = state.rocks;
    state.rules = { ...state.rules, siloHolds: 4 };
    pass(state, 2.1);
    anvil.buildings.push({ ...newBuilding(900, 'silo', cells.find((spot) => fits(state, anvil, 'silo', spot)) ?? 0, BUILD_TICKS), on: true });
    state.nextId = 1000;
    pass(state, 0.1);
    expect([total(state), state.sides.waits.missiles.length, state.sides.crated]).toEqual([4, 2, false]);
    for (const kind of WARHEADS) state.barrage.stock[kind] = 0;
    pass(state, 0.1);
    expect([total(state), state.sides.waits.missiles.length]).toEqual([2, 0]);
  });
});

describe('The war around us', () => {
  it('is never brought to us by the one we stand with, even when they do not trust us at all', () => {
    for (const ally of ['hollum', 'grund'] as const) {
      const state = war(ally);
      state.relations.trust[ally] = 0;
      let came = 0;
      pass(state, 60, (now) => { now.rocks[0].buildings.forEach((b) => { b.hurt = false; }); came += raidsBy(now, ally).length; });
      expect([ally, dayOf(state) > 40, came]).toEqual([ally, true, 0]);
    }
  });
  it('sends the one we refused, again and again, and never two raids within 8 days', () => {
    for (const ally of ['hollum', 'grund', 'nobody'] as const) {
      const state = war(ally), due = new Set<number>();
      // A third, who has a reason of their own.
      state.relations.trust.kryll = 0;
      state.credits = 99_999;
      pass(state, 120, (now) => { now.rocks[0].buildings.forEach((b) => { b.hurt = false; }); for (const who of ['kryll', 'hollum', 'grund'] as const) for (const tick of raidsBy(now, who)) due.add(tick); });
      const days = [...due].sort((a, b) => a - b);
      expect(days.length).toBeGreaterThan(4);
      for (const [n, tick] of days.entries()) if (n > 0) expect(tick - (days[n - 1] ?? 0)).toBeGreaterThanOrEqual(8 * DAY);
    }
  });
  it('holds what one of them is given against us with the other, until one of them is beaten', () => {
    const state = war('nobody'), { trust, broken } = state.relations;
    state.rocks[0].stores.ember = 10;
    apply(state, { type: 'present', who: 'hollum', ore: 'ember' });
    expect([trust.hollum, trust.grund]).toEqual([3, 1]);
    broken.push('grund');
    expect(enemyOf(state, 'hollum')).toBeNull();
    expect(enemyOf(newGame('4', 3, PLAIN), 'hollum')).toBeNull();
  });
  it.each([['a grudge takes it', 3, 1, [3, 2]], ['there is no grudge', 3, 0, [4, 1]]] as const)('costs the other one only what a gift really wins: %s', (_, had, grudge, now) => {
    const state = war('nobody'), { trust } = state.relations;
    Object.assign(trust, { hollum: had, grund: 2 });
    Object.assign(state.relations.grudge, { hollum: grudge });
    state.rocks[0].stores.ember = 10;
    apply(state, { type: 'present', who: 'hollum', ore: 'ember' });
    expect([trust.hollum, trust.grund]).toEqual(now);
  });
  it.each([['wins trust', 4, 0, [5, 1]], ['finds no more to win', 5, 0, [5, 2]], ['only eases a grudge', 4, 1, [4, 2]]] as const)('and so does a deal that was kept twice, when it %s', (_, had, grudge, now) => {
    const state = war('nobody'), { trust } = state.relations;
    Object.assign(trust, { hollum: had, grund: 2 });
    state.relations.truce.hollum = state.tick;
    apply(state, { type: 'deal', who: 'hollum' });
    const deal = state.relations.deals.find(({ who }) => who === 'hollum');
    if (deal === undefined) throw new Error('No deal');
    Object.assign(deal, { kept: 1, sent: 4, fresh: false });
    state.relations.grudge.hollum = grudge;
    for (let n = 0; n < 15 * DAY && deal.kept === 1; n += 1) step(state);
    expect(deal.kept).toBe(2);
    expect([trust.hollum, trust.grund]).toEqual(now);
  });
  it('comes from the other one while the first has signed a truce', () => {
    const state = war('nobody');
    Object.assign(state.relations.trust, { hollum: 3, grund: 2 });
    state.relations.truce.grund = 0;
    pass(state, 20);
    expect(atPeace(state, 'grund')).toBe(true);
    expect([raidsBy(state, 'hollum').length, raidsBy(state, 'grund').length]).toEqual([1, 0]);
  });
  it('is not won by breaking the one we stand with, but by breaking either from the middle', () => {
    const won = (ally: Party | 'nobody', broken: Party): boolean => { const state = war(ally); state.relations.broken.push(broken); step(state); return state.result === 'won'; };
    expect([won('grund', 'hollum'), won('hollum', 'grund'), won('nobody', 'hollum'), won('nobody', 'grund')]).toEqual([true, true, true, true]);
    expect([won('grund', 'grund'), won('hollum', 'hollum')]).toEqual([false, false]);
  });
  it('lets nothing of ours at the one we stand with', () => {
    const state = war('grund', 'missiles'), ally = homeOf(state, 'grund')?.rock ?? 0, foe = homeOf(state, 'hollum')?.rock ?? 0;
    pass(state, 3);
    for (const why of [stuck(state, 0, ally), grounded(state, ally), runLacks(state, ally)]) expect(why).toBe('They are on our side');
    for (const why of [stuck(state, 0, foe), grounded(state, foe), runLacks(state, foe)]) expect(why).not.toBe('They are on our side');
  });
  it('puts walls round each command, which every hit has to go through first', () => {
    const state = war('grund'), home = homeOf(state, 'hollum'), cell = home?.buildings.find(({ kind }) => kind === 'command')?.cell ?? 0, left = state.sides.walls.hollum;
    if (home === undefined) throw new Error('Odo lives nowhere');
    home.buildings = home.buildings.filter(({ kind }) => kind !== 'shield');
    const hit = (): void => { strike(state, home, cell, { x: 0, y: 0 }, []); };
    for (let n = 0; n < left; n += 1) hit();
    expect(state.sides.walls).toEqual({ hollum: 0, grund: contractOf(state).sides?.walls.grund });
    expect(home.buildings.some(({ kind, hurt }) => kind === 'command' && !hurt)).toBe(true);
    hit(); hit();
    expect(home.buildings.some(({ kind }) => kind === 'command')).toBe(false);
  });
});

describe('Engines in contract 6', () => {
  it('can be built from day 8, and until then the tray says so', () => {
    const state = war('grund'), [anvil] = state.rocks;
    state.credits = 9999;
    anvil.people = 20;
    for (const cell of cells.filter((spot) => fits(state, anvil, 'solar', spot)).slice(0, 4)) { anvil.buildings.push({ ...newBuilding(state.nextId, 'solar', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
    expect(lacking(state, anvil, 'engine')).toBe('From day 8');
    while (dayOf(state) < 8) step(state);
    expect(lacking(state, anvil, 'engine')).not.toBe('From day 8');
  });
});

describe('What contract 6 leaves behind', () => {
  it('makes a friend of trust 3, unless we stood against them, and an enemy of trust 0', () => {
    const trust = { kryll: 0, hollum: 4, grund: 2 };
    expect((['kryll', 'hollum', 'grund'] as const).map((who) => stands({ trust, refused: null }, who))).toEqual(['enemy', 'friend', 'neither']);
    expect(stands({ trust, refused: 'hollum' }, 'hollum')).toBe('enemy');
  });
});

describe('What the war adds to the raids', () => {
  it('the Elder pays back in one visit for every salvo up to then, and with two ships at most', () => {
    const state = war('hollum'), owes = (hits: number): void => { state.relations.owed += hits; pass(state, 1); };
    owes(5);
    expect([...state.raid.coming, ...state.belt.journeys.flatMap(({ kind, load }) => (kind === 'raid' ? [load] : []))].map(({ ships }) => ships)).toEqual([2]);
    owes(4); owes(3);
    expect(raidsBy(state, 'grund')).toHaveLength(1);
    expect(state.relations.owed).toBe(7);
  });
  it('Odo has one more ship ready than in any other contract', () => {
    const state = war('grund'), odo = homeOf(state, 'hollum'), other = newGame('5a', 3, PLAIN);
    const usual = other.rocks.find(({ owner }) => owner === 'hollum' || owner === 'grund' || owner === 'kryll');
    if (odo === undefined || usual === undefined) throw new Error('No rival');
    const turrets = (colony: Colony): number => colony.buildings.filter((b) => shootsShips(b) && b.on).length;
    expect(garrison(state, odo)).toHaveLength(2 + Math.floor(turrets(odo) / 2));
    expect(garrison(other, usual)).toHaveLength(1 + Math.floor(turrets(usual) / 2));
  });
});
