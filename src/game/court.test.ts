import { describe, expect, it } from 'vitest';
import { ready } from '../../tests/balance/courthouse';
import { courtRock, endingDone, whoComes, type Phase } from './court';
import { distance } from './board';
import { DAY } from './content';
import { deadlineOf, isEnemy, type GameState } from './state';
import { outOfReach } from './goal';
import { flightPlan, lieBeside } from './move';
import { newGame } from './newGame';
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
it('lies near enough to fly there in good time, on every belt', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const state = newGame('7', seed), [anvil] = state.belt.map, court = courtRock(state);
    const far = anvil === undefined || court === undefined ? NaN : distance(anvil, court);
    expect(far, `seed ${seed}, ${state.belt.shape}`).toBeGreaterThan(50);
    expect(far, `seed ${seed}, ${state.belt.shape}`).toBeLessThan(95);
  }
});
