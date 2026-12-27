import { describe, expect, it } from 'vitest';
import { crossing, HOT, SIDE } from './approach';
import { beltRock, moveTrip } from './belt';
import { cellOf } from './board';
import { fits, storeSize } from './colony';
import { BUILD_TICKS, DAY } from './content';
import { freightTrip } from './freight';
import { beginJoin, CROSSING, EVERY, isJoined, joining, type Joined } from './joining';
import { newWarship } from './hulls';
import { flightPlan } from './move';
import { isKept } from './pieces';
import { newGame } from './newGame';
import { launch } from './raid';
import { homeOf, isBroken } from './relations';
import { runLacks } from './ram';
import { PLAIN } from './rules';
import { colonyAt, newBuilding, type Colony, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';

type How = Joined['how'];
/** The old war between the two has both rocks on its map, and nothing else is asked of it here. */
const war = (): GameState => newGame('6', 5);
const elder = (state: GameState): number => homeOf(state, 'grund')?.rock ?? -1;
/** Flies it to the end, well or badly. */
function arrive(state: GameState, hand: 'steady' | 'wild' = 'steady'): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < 30 * 240 && state.joining.run !== null; n += 1) {
    const { run } = state.joining, steady = hand === 'steady';
    apply(state, { type: 'line', across: steady ? (run.theirs + run.theirDrift * 1.5) / SIDE : -1 });
    apply(state, { type: 'lean', on: run.phase === 'pressing' ? !steady || run.heat < (run.pushing ? HOT + 0.1 : 0.2) : steady && (crossing(run) !== undefined || (run.gap < 120 && run.speed > 8)) });
    apply(state, { type: 'landed' });
    events.push(...step(state));
  }
  return events;
}
function pair(how: How, hand: 'steady' | 'wild' = 'steady'): { state: GameState; there: Colony; events: GameEvent[] } {
  const state = war(), rock = elder(state), began: GameEvent[] = [];
  beginJoin(state, rock, 'grund', how, began);
  const events = [...began, ...arrive(state, hand)], there = colonyAt(state, rock);
  if (there === undefined) throw new Error('it is gone');
  return { state, there, events };
}
const again = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;

describe('the way together', () => {
  it('takes no days, and nothing else can be done meanwhile', () => {
    const state = war(), rock = elder(state);
    beginJoin(state, rock, 'grund', 'asked', []);
    const { tick } = state, before = state.rocks[0].buildings.length;
    apply(state, { type: 'build', rock: 0, kind: 'solar', cell: cellOf(1, 1) });
    for (let n = 0; n < 200; n += 1) step(state);
    expect([state.tick, state.rocks[0].buildings.length]).toEqual([tick, before]);
    expect(state.joining.run?.age).toBeGreaterThan(6);
  });
  it('goes on from a save as if nothing had happened', () => {
    const state = war();
    beginJoin(state, elder(state), 'grund', 'pushed', []);
    for (let n = 0; n < 400; n += 1) step(state);
    expect(joining.slice?.whole(again(state).joining)).toBe(true);
    const other = again(state);
    arrive(state, 'wild');
    arrive(other, 'wild');
    expect(other).toEqual(state);
  });
  it('leaves everything standing on our side when it is flown well, and costs both sides when it is not', () => {
    const count = (hand: 'steady' | 'wild'): number => {
      const state = war(), [anvil] = state.rocks;
      [0, 1, 2, 3].forEach((i) => anvil.buildings.push(newBuilding(900 + i, 'solar', cellOf(i, 1), BUILD_TICKS)));
      state.nextId = 1000;
      const before = anvil.buildings.length;
      beginJoin(state, elder(state), 'grund', 'pushed', []);
      arrive(state, hand);
      expect(anvil.buildings.some(({ kind }) => kind === 'command')).toBe(true);
      return before - anvil.buildings.length;
    };
    expect(count('steady')).toBe(0);
    expect(count('wild')).toBeGreaterThan(1);
  });
});

describe('two rocks that are one place', () => {
  it('asked: their people stay, and trust rises. Nobody is left to talk to, or to come for us', () => {
    const { state, there, events } = pair('asked'), before = war().relations.trust;
    expect(events.map(({ type }) => type)).toContain('joined');
    expect(there.owner).toBe('us');
    expect(beltRock(state, there.rock)?.owner).toBe('us');
    expect(there.people).toBeGreaterThan(3);
    expect(state.relations.trust.grund).toBeGreaterThan(before.grund);
    expect(state.relations.trust.hollum).toBe(before.hollum);
    expect(isBroken(state, 'grund')).toBe(true);
  });
  it('pushed: their people are gone, and everybody trusts us less', () => {
    const { state, there } = pair('pushed'), before = war().relations.trust;
    expect(there.people).toBe(0);
    expect(state.relations.trust).toEqual({ kryll: Math.max(0, before.kryll - 1), hollum: Math.max(0, before.hollum - 1), grund: 0 });
  });
  it('tells the new story how it was done, and leaves the old one alone', () => {
    const { state } = pair('asked');
    expect(state.tale).toBeNull();
    const told = newGame('6', 5, { ...PLAIN, tale: { kept: [], burned: [], vex: null, elder: null } });
    beginJoin(told, elder(told), 'grund', 'pushed', []);
    arrive(told);
    expect(told.tale?.elder).toBe('pushed');
  });
  it.each(['asked', 'pushed'] as const)('%s: what is dug there comes over by itself, dearest first, and two carts keep their distance', (how) => {
    const { state, there } = pair(how), [anvil] = state.rocks;
    for (const colony of [anvil, there]) for (const b of colony.buildings) b.hurt = b.kind === 'mine';
    anvil.stores = { greyline: 0, ember: 0, verdite: 0, nightglass: 0 };
    there.stores = { greyline: 5, ember: 0, verdite: 6, nightglass: 0 };
    const came: string[] = [];
    let nearest = Infinity;
    for (let n = 0; n < 6 * DAY; n += 1) {
      for (const event of step(state)) if (event.type === 'carted') came.push(`${event.crates} ${event.ore}`);
      const left = state.joining.pieces[0]?.carts.map((cart) => cart.left) ?? [];
      for (let k = 1; k < left.length; k += 1) nearest = Math.min(nearest, (left[k] ?? 0) - (left[k - 1] ?? 0));
    }
    expect(came).toEqual(['4 verdite', '2 verdite', '4 greyline', '1 greyline']);
    expect(anvil.stores).toMatchObject({ greyline: 5, verdite: 6 });
    expect(nearest).toBeGreaterThanOrEqual(EVERY);
  });
  it('sends nothing that Anvil has no room for', () => {
    const { state, there } = pair('asked'), [anvil] = state.rocks;
    anvil.stores = { greyline: storeSize(anvil) - 1, ember: 0, verdite: 0, nightglass: 0 };
    for (const b of [...anvil.buildings, ...there.buildings]) b.hurt = b.kind === 'mine';
    there.stores = { greyline: 0, ember: 0, verdite: 6, nightglass: 0 };
    for (let n = 0; n < EVERY * 3 + CROSSING.asked; n += 1) step(state);
    expect([anvil.stores.verdite, there.stores.verdite]).toEqual([1, 5]);
  });
  it('people walk over for nothing, and nobody buys a freighter for the way', () => {
    const { state, there } = pair('pushed');
    expect(moveTrip(state, 0, there.rock)).toMatchObject({ credits: 0, days: 1, risk: null, trouble: null });
    expect(freightTrip(state, there.rock, 0, 'ore').trouble).toBe('Carts go across by themselves');
  });
  it('keeps the ground free where the way comes down, and moves what stood there', () => {
    const state = war(), [anvil] = state.rocks, rock = elder(state), there = colonyAt(state, rock);
    anvil.site = { ...anvil.site, seams: anvil.site.seams.map(() => null) };
    anvil.buildings.push(newBuilding(900, 'solar', cellOf(4, 0), BUILD_TICKS));
    if (there !== undefined) there.site = { ...there.site, seams: there.site.seams.map(() => null), craters: [] };
    state.nextId = 1000;
    expect(fits(state, anvil, 'vault', cellOf(4, 1))).toBe(true);
    beginJoin(state, rock, 'grund', 'asked', []);
    arrive(state);
    const moved = anvil.buildings.find(({ id }) => id === 900);
    expect(moved?.kind).toBe('solar');
    expect(moved?.cell).not.toBe(cellOf(4, 0));
    expect(fits(state, anvil, 'vault', cellOf(4, 0))).toBe(false);
    if (there !== undefined) for (const cell of [cellOf(4, 5), cellOf(0, 5)]) { expect(there.buildings.some((b) => b.cell === cell)).toBe(false); expect(fits(state, there, 'vault', cell)).toBe(false); }
  });
  it('flies as one: the other rock goes wherever Anvil goes, and is in nobody’s way', () => {
    const { state, there } = pair('asked'), [anvil] = state.rocks;
    anvil.buildings.push(newBuilding(9000, 'engine', cellOf(2, 5), BUILD_TICKS));
    state.nextId = 9001;
    anvil.stores.ember = 20;
    step(state);
    const lies = (): readonly number[] => { const a = beltRock(state, 0), b = beltRock(state, there.rock); return [(b?.x ?? 0) - (a?.x ?? 0), (b?.y ?? 0) - (a?.y ?? 0)].map(Math.round); };
    expect(lies()).toEqual([5, -5]);
    expect(flightPlan(state, { x: 0, y: 0 }, there.rock).trouble).toBe('It lies beside us already');
    expect(runLacks(state, there.rock)).not.toBeNull();
    const from = { ...beltRock(state, 0) };
    const target = homeOf(state, 'hollum')?.rock ?? 0;
    apply(state, { type: 'fly', x: 0, y: 0, beside: target });
    expect(state.burn.flight).not.toBeNull();
    for (let n = 0; n < 2 * DAY; n += 1) step(state);
    expect(beltRock(state, 0)?.x).not.toBe(from.x);
    expect(lies()).toEqual([5, -5]);
  });
  it('a raid on either comes for Anvil, and the turrets of both shoot at it', () => {
    const { state, there } = pair('asked'), [anvil] = state.rocks;
    anvil.buildings = anvil.buildings.filter(({ kind }) => kind === 'command');
    there.buildings = [...there.buildings.filter(({ kind }) => kind === 'command'), newBuilding(9000, 'turret', cellOf(1, 1), BUILD_TICKS)];
    state.nextId = 9001;
    launch(state, anvil, { who: 'kryll', ships: 2, volleys: 2 }, []);
    let fired = 0;
    for (let n = 0; n < 20 * 30; n += 1) for (const event of step(state)) if (event.type === 'fired' && event.building === 9000) { fired += 1; expect(event.rock).toBe(0); expect(event.at.x).toBeGreaterThan(100); }
    expect(fired).toBeGreaterThan(3);
  });
  it('an alert on either calls up the guns of both, and sends all of them home', () => {
    const { state, there } = pair('asked'), [anvil] = state.rocks, crossed = there.crossUntil;
    there.buildings = there.buildings.filter(({ kind }) => kind === 'command');
    apply(state, { type: 'alert', rock: 0 });
    // Nobody is called up where there is nothing to shoot with.
    expect([anvil.alert, there.alert, there.crossUntil]).toEqual([true, false, crossed]);
    apply(state, { type: 'alert', rock: 0 });
    there.buildings.push(newBuilding(9000, 'turret', cellOf(1, 1), BUILD_TICKS));
    apply(state, { type: 'alert', rock: 0 });
    expect([anvil.alert, there.alert]).toEqual([true, true]);
    apply(state, { type: 'alert', rock: there.rock });
    expect([anvil.alert, there.alert]).toEqual([false, false]);
  });
});

it('a raid is held off when one building fell in it at the most, whoever sent it', () => {
  const state = newGame('6', 5, { ...PLAIN, tale: { kept: [], burned: [], vex: 'asked', elder: null } }), after = (...events: GameEvent[]): number => { joining.step(state, events); return state.joining.held; };
  expect(after({ type: 'raid', rock: 0, who: 'hollum' }, { type: 'raidOver', rock: 0 })).toBe(1);
  expect(after({ type: 'raid', rock: 0, who: 'grund' }, { type: 'raidOver', rock: 0 })).toBe(2);
  const fallen = { type: 'destroyed', rock: 0, cell: 3, at: { x: 0, y: 0 } } as const, over: GameEvent[] = [{ type: 'raid', rock: 0, who: 'hollum' }, fallen, fallen, { type: 'raidOver', rock: 0 }];
  expect(after({ type: 'raid', rock: 0, who: 'hollum' }, fallen, { type: 'raidOver', rock: 0 })).toBe(3);
  joining.step(state, over);
  expect(state.joining.held).toBe(3);
  expect(over).toContainEqual({ type: 'raidMissed', fell: 2 });
});

it('counts what falls for as long as anybody is overhead, and nothing that falls between two raids', () => {
  const state = newGame('6', 5, { ...PLAIN, tale: { kept: [], burned: [], vex: 'asked', elder: null } }), [anvil] = state.rocks, over = { type: 'raidOver', rock: 0 } as const;
  const tick = (...events: GameEvent[]): GameEvent[] => { joining.step(state, events); return events; }, fallen = { type: 'destroyed', rock: 0, cell: 3, at: { x: 0, y: 0 } } as const, raid = { type: 'raid', rock: 0, who: 'hollum' } as const;
  anvil.ships.push(newWarship(state, 'hollum', 'raider', { x: 0, y: 0, heading: 0 }));
  tick(raid);
  tick(fallen, fallen);
  // A second raid comes while the first is still here.
  tick(raid);
  tick(fallen);
  anvil.ships = [];
  expect(tick(over)).toContainEqual({ type: 'raidMissed', fell: 3 });
  expect(state.joining.held).toBe(0);
  tick(fallen, fallen);
  anvil.ships.push(newWarship(state, 'hollum', 'raider', { x: 0, y: 0, heading: 0 }));
  tick(raid);
  anvil.ships = [];
  expect(tick(over)).toContainEqual({ type: 'raidHeld', held: 1 });
});

describe('from one contract to the next', () => {
  const next = (joined: readonly Joined[]): GameState => newGame('7', 9, { ...PLAIN, carry: { trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, refused: null, flagship: { name: 'Late Fee', parts: ['gun'] } as never, craters: [], plans: [], copied: false, joined, unlocks: [], hints: 0 } });
  it('lies beside us again, with its people and buildings as we left them', () => {
    const { state, there } = pair('asked', 'wild'), left = joining.carryOut?.(state).joined ?? [];
    expect(left).toHaveLength(1);
    expect((JSON.parse(JSON.stringify(left)) as unknown[]).every(isJoined)).toBe(true);
    const then = next(left), [piece] = then.joining.pieces, home = colonyAt(then, piece?.rock ?? -1), look = ({ buildings, people, site }: Colony): object => ({ people, site, buildings: buildings.map(({ kind, cell, hurt }) => [kind, cell, hurt]) });
    expect(home?.owner).toBe('us');
    expect(piece?.at).toEqual(state.joining.pieces[0]?.at);
    if (home !== undefined) expect(look(home)).toEqual(look(there));
    expect(joining.carryOut?.(then).joined).toEqual(left);
    for (let n = 0; n < DAY; n += 1) step(then);
    expect(then.joining.pieces).toHaveLength(1);
  });
  it.each(['asked', 'pushed'] as const)('%s: one that nobody has seen join is a usual one', (how) => {
    const joined: Joined = { who: 'grund', how };
    expect(isJoined(joined)).toBe(true);
    const then = next([joined]), home = colonyAt(then, then.joining.pieces[0]?.rock ?? -1);
    expect(home?.buildings.length).toBeGreaterThan(4);
    expect((home?.people ?? 0) > 0).toBe(how === 'asked');
  });
  it('has room for two, one to each side, and takes both along', () => {
    const then = next([{ who: 'grund', how: 'pushed' }, { who: 'hollum', how: 'pushed' }]), [anvil] = then.belt.map, spots = then.joining.pieces.map(({ rock }) => beltRock(then, rock));
    expect(then.joining.pieces.map(({ who, at }) => [who, Math.sign(at.x)])).toEqual([['grund', 1], ['hollum', -1]]);
    expect(spots.map((spot) => Math.sign((spot?.x ?? 0) - (anvil?.x ?? 0)))).toEqual([1, -1]);
    // Each keeps the ground free where the way comes down, on the side where that is.
    const kept = [...then.joining.pieces].map(({ rock }) => Array.from({ length: 36 }, (_, cell) => cell).filter((cell) => isKept(then, rock, cell)));
    expect(kept[0]).not.toEqual(kept[1]);
    expect(Array.from({ length: 36 }, (_, cell) => cell).filter((cell) => isKept(then, 0, cell))).toHaveLength(2);
    expect(joining.carryOut?.(then).joined?.map(({ who }) => who)).toEqual(['grund', 'hollum']);
    expect(next(joining.carryOut?.(then).joined ?? []).joining.pieces.map(({ at }) => at)).toEqual(then.joining.pieces.map(({ at }) => at));
  });
  it('knows a damaged one', () => {
    for (const bad of [null, {}, { who: 'kryll', how: 'asked' }, { who: 'grund', how: 'asked', rock: {} }, { who: 'grund', how: 'asked', rock: { name: 'x', at: { x: 1, y: 1 }, site: { seams: [], craters: [] }, people: 1, buildings: [] } }]) expect(isJoined(bad)).toBe(false);
  });
});
