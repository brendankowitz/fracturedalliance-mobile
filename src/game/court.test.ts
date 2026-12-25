import { describe, expect, it } from 'vitest';
import { ready } from '../../tests/balance/courthouse';
import { courtRock, endingDone, whoComes, type Phase } from './court';
import { distance, ENGINE_CELLS, type Point } from './board';
import { DAY } from './content';
import { dayOf, deadlineOf, isEnemy, newBuilding, type GameState } from './state';
import { goalOf, outOfReach } from './goal';
import { canDodge, flightPlan, lieBeside } from './move';
import { newGame } from './newGame';
import { launch } from './raid';
import { apply, step } from './step';

const there = (seed = 3): GameState => { const state = ready(seed); lieBeside(state, courtRock(state)?.id ?? -1); return state; };
const at = (phase: Phase): GameState => { const state = there(); state.court.phase = phase; state.court.since = state.tick; return state; };
/** Goes on until something is so, and says whether it ever was. */
function until(state: GameState, is: () => boolean, days: number, each: () => void = () => undefined): boolean {
  for (let n = 0; n < days * DAY && state.result === null; n += 1) { if (is()) return true; each(); step(state); }
  return is();
}
/** Nobody hurts us, so that only the story is looked at. */
const safe = (state: GameState) => (): void => { const [anvil] = state.rocks; anvil.ships = anvil.ships.filter((ship) => !isEnemy(anvil, ship)); };

describe('the way to the courthouse', () => {
  it('is patrolled, and everybody can see a patrol coming', () => {
    const state = newGame('7', 3);
    expect(until(state, () => state.raid.coming.length > 0, 18)).toBe(true);
    expect(state.raid.coming[0]?.due).toBeGreaterThan(state.tick);
  });
  it('ends beside it, where the guard rises, the clock stops, and whoever was after us is part of the guard', () => {
    const state = there();
    expect(deadlineOf(state)).toBe(120);
    step(state);
    expect(state.court.phase).toBe('guard');
    expect(deadlineOf(state)).toBe(Infinity);
    expect(state.raid.coming).toEqual([]);
  });
});

/** The last tick before the deadline, beside the courthouse, with a raider overhead that nobody can bring down. */
function justInTime(): GameState {
  const state = there(), [anvil] = state.rocks;
  state.tick = deadlineOf(state) * DAY - 2;
  state.raid.coming = [];
  launch(state, anvil, { who: 'kryll', ships: 1, volleys: 3 }, []);
  return state;
}
describe('arriving on the very last day, with a raid overhead', () => {
  it('counts, and the guard waits until the raid is gone', () => {
    const state = justInTime(), [anvil] = state.rocks, [raider] = anvil.ships;
    step(state);
    expect(deadlineOf(state)).toBe(Infinity);
    until(state, () => false, 3, () => { if (raider !== undefined && !anvil.ships.includes(raider)) anvil.ships.push(raider); });
    expect([state.result, state.court.phase]).toEqual([null, 'way']);
    expect(goalOf(state).text).toBe('At Tribunal. First the raid has to go');
    safe(state)();
    step(state);
    expect(state.court.phase).toBe('guard');
  });
  it('is not needed any more, wherever the slow orbits carry us meanwhile', () => {
    const state = justInTime();
    step(state);
    lieBeside(state, state.belt.map.find(({ id }) => id !== 0 && id !== courtRock(state)?.id)?.id ?? -1);
    until(state, () => false, 1);
    expect(state.result).toBeNull();
  });
  /** Beside the courthouse on this day, once the raid is gone and the slow orbits have carried us off. */
  function adrift(day: number): { state: GameState; other: number; tribunal: number } {
    const state = justInTime(), court = courtRock(state), tribunal = court?.id ?? -1, away = (rock: Point): number => (court === undefined ? 0 : distance(rock, court));
    state.tick = day * DAY;
    step(state);
    safe(state)();
    const [far, other] = state.belt.map.filter(({ id }) => id !== 0 && id !== tribunal).sort((a, b) => away(b) - away(a));
    lieBeside(state, far?.id ?? -1);
    step(state);
    expect([state.court.phase, deadlineOf(state)]).toEqual(['way', Infinity]);
    return { state, other: other?.id ?? -1, tribunal };
  }
  it('lets the days count again for whoever flies away, but not on the way back to it', () => {
    const { state, other, tribunal } = adrift(100), back = JSON.parse(JSON.stringify(state)) as GameState;
    apply(state, { type: 'fly', x: 0, y: 0, beside: other });
    expect([state.burn.flight?.beside, deadlineOf(state)]).toEqual([other, 120]);
    until(state, () => false, 40);
    expect([state.result, dayOf(state)]).toEqual(['lost', 121]);
    apply(back, { type: 'fly', x: 0, y: 0, beside: tribunal });
    expect([back.burn.flight?.beside, deadlineOf(back)]).toEqual([tribunal, Infinity]);
  });
  it('does not let anybody lose with one tap, and says why', () => {
    const { state, other, tribunal } = adrift(140), trouble = (rock: number): string | null => flightPlan(state, { x: 0, y: 0 }, rock).trouble;
    expect([trouble(other), trouble(tribunal), canDodge(state)]).toEqual(['Too late to leave the courthouse', null, null]);
    apply(state, { type: 'fly', x: 0, y: 0, beside: other });
    until(state, () => false, 1);
    expect([state.burn.flight, state.result]).toEqual([null, null]);
  });
  it('counts the way back as well, so that whoever may leave can still be back in time', () => {
    const { state, other, tribunal } = adrift(100), may = (): boolean => flightPlan(state, { x: 0, y: 0 }, other).trouble === null;
    const [{ stores }] = state.rocks, there = flightPlan(state, { x: 0, y: 0 }, other).flown;
    stores.ember = 1000;
    // No hauler, which would keep us where we are.
    state.rules = { ...state.rules, haulerStays: 0 };
    while (may()) state.tick += 1;
    // It would get there before the last day is over, but no further.
    expect(state.tick + there).toBeLessThan(120 * DAY);
    state.tick -= 1;
    const quiet = safe(state);
    apply(state, { type: 'fly', x: 0, y: 0, beside: other });
    expect(until(state, () => state.burn.flight === null, 20, () => { quiet(); stores.ember = 1000; })).toBe(true);
    apply(state, { type: 'fly', x: 0, y: 0, beside: tribunal });
    expect(state.burn.flight?.beside).toBe(tribunal);
    until(state, () => state.court.phase === 'guard', 20, () => { quiet(); stores.ember = 1000; });
    expect([state.result, state.court.phase]).toEqual([null, 'guard']);
  });
  it('does not help whoever is still on the way', () => {
    const state = newGame('7', 3);
    state.tick = deadlineOf(state) * DAY - 2;
    until(state, () => false, 1);
    expect(state.result).toBe('lost');
  });
});

describe('the guard', () => {
  it('is met by friends, and joined by whoever we stood against', () => {
    const state = there(), { trust } = state.relations;
    Object.assign(trust, { hollum: 4, grund: 0 });
    expect(whoComes(state)).toMatchObject({ beside: ['hollum'] });
    expect(whoComes(state).against).toContain('grund');
    expect(until(state, () => state.rocks[0].ships.some(({ side }) => side === 'us'), 3)).toBe(true);
  });
  it.each(['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'] as const)('lets us through to the door in the end, if it was the %s', (truth) => {
    const state = there(), clear = safe(state);
    state.court.truth = truth;
    expect(until(state, () => state.court.phase === 'door', 40, () => { if (state.tick % 60 === 0) clear(); })).toBe(true);
    expect(state.court.rang).toBe(true);
  });
  it('holds the rock where it is until the choice is made', () => {
    for (const phase of ['guard', 'door', 'tell'] as const) expect(flightPlan(at(phase), { x: 50, y: 70 }, null).trouble, phase).not.toBeNull();
  });
});

describe('the end', () => {
  it.each([['straight', 0, 3], ['as far off as it can', 1, 1], ['with no engine left', 0, 0], ['with no engine left, as far off as it can', 1, 0]] as const)('comes by ramming, however it is flown: %s', (_, across, engines) => {
    const state = at('door');
    state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }, n, all) => kind !== 'engine' || all.slice(0, n).filter((b) => b.kind === 'engine').length < engines);
    apply(state, { type: 'finish', how: 'ram' });
    expect(state.burn.run).not.toBeNull();
    apply(state, { type: 'steer', across });
    until(state, () => false, 30);
    expect(state.result).toBe('won');
  });
  it('can be put off by veering away, and is still there', () => {
    const state = at('door');
    apply(state, { type: 'finish', how: 'ram' });
    apply(state, { type: 'veer' });
    expect(until(state, () => state.court.phase === 'door', 3)).toBe(true);
    expect(state.result).toBeNull();
  });
  it('comes by reading it all out, on the twentieth day and not before', () => {
    const state = at('door'), begun = state.tick;
    apply(state, { type: 'finish', how: 'tell' });
    until(state, () => false, 30, safe(state));
    expect(state.result).toBe('won');
    expect((state.tick - begun) / DAY).toBeCloseTo(20, 1);
  });
  it('comes by bringing it to Helion, and not before we lie beside them', () => {
    const state = at('door');
    apply(state, { type: 'finish', how: 'sell' });
    until(state, () => false, 2, safe(state));
    expect(endingDone(state)).toBe(0);
    lieBeside(state, state.court.buyer ?? -1);
    step(state);
    expect(state.result).toBe('won');
  });
  it('is never left alone on the way to Helion, however long we wait', () => {
    const state = at('door'), begun = state.tick;
    apply(state, { type: 'finish', how: 'sell' });
    let last = 0;
    until(state, () => false, 120, () => { safe(state)(); if (state.belt.journeys.some(({ kind, side, to }) => kind === 'raid' && side !== 'us' && to === 0)) last = state.tick; });
    expect(state.result).toBeNull();
    expect((last - begun) / DAY).toBeGreaterThan(110);
    expect(state.raid.coming.length + state.belt.journeys.length).toBeLessThan(16);
  });
  it('cannot be chosen before the door is reached', () => {
    const state = ready(3);
    apply(state, { type: 'finish', how: 'tell' });
    expect(state.court.phase).toBe('way');
  });
});

it('is given up on only when three engines would come too late, and never on slow orbits', () => {
  const state = newGame('7', 3), left = (days: number): string | null => { state.tick = Math.round((deadlineOf(state) - days) * DAY); return outOfReach(state); };
  state.belt.shape = 'ring';
  expect([left(30), left(12)]).toEqual([null, null]);
  expect(left(3)).toContain('three engines');
  state.belt.shape = 'orbit';
  expect(left(3)).toBeNull();
});
it('is not given up on for a whole day of building when an engine is nearly done, or only broken', () => {
  const state = newGame('7', 3), [anvil] = state.rocks;
  state.belt.shape = 'ring';
  const says = (days: number): string | null => { state.tick = Math.round((deadlineOf(state) - days) * DAY); return outOfReach(state); };
  // The shortest time that is enough without any engine, a day of which goes into building one.
  let days = 1;
  while (says(days) !== null) days += 0.05;
  const engine = newBuilding(900, 'engine', ENGINE_CELLS[0] ?? 0);
  expect(says(days - 0.5)).not.toBeNull();
  anvil.buildings.push(engine);
  expect(says(days - 0.5)).not.toBeNull();
  engine.built = 0.6 * DAY;
  expect(says(days - 0.5)).toBeNull();
  Object.assign(engine, { built: DAY, hurt: true, on: false });
  expect(says(days - 0.9)).toBeNull();
  expect(says(days - 1.2)).not.toBeNull();
});
it('lies near enough to fly there in good time, on every belt', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const state = newGame('7', seed), [anvil] = state.belt.map, court = courtRock(state);
    const far = anvil === undefined || court === undefined ? NaN : distance(anvil, court);
    expect(far, `seed ${seed}, ${state.belt.shape}`).toBeGreaterThan(50);
    expect(far, `seed ${seed}, ${state.belt.shape}`).toBeLessThan(95);
  }
});
