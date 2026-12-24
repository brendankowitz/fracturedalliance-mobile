import { describe, expect, it } from 'vitest';
import { canVeer, secondsLeft } from '@game/ram';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { newProfile, parseProfile } from '@progress/profile';
import { CARELESS, NOBODY, STEADY, fly, ready, type Pilot } from './rammer';

const SEEDS = Array.from({ length: 12 }, (_, n) => n + 1);
const all = (strength: number, engines: number, pilot: Pilot): ReturnType<typeof fly>[] => SEEDS.map((seed) => fly(ready(seed, { strength, engines }), pilot));
const mean = (of: readonly number[]): number => of.reduce((sum, n) => sum + n, 0) / of.length;

describe('a ramming run', () => {
  it('is won by a steady pilot with two engines, who keeps most of Anvil', () => {
    const runs = all(4, 2, STEADY), share = mean(runs.map(({ left, before }) => (100 * left) / before));
    expect(runs.filter(({ fell }) => fell).length).toBeGreaterThanOrEqual(9);
    expect(share).toBeGreaterThan(54);
    expect(share).toBeLessThan(76);
  });
  it('is a gamble with one engine', () => {
    const won = all(4, 1, STEADY).filter(({ fell }) => fell).length;
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(8);
  });
  it('costs a careless pilot most of Anvil, and works only against the weak', () => {
    expect(mean(all(4, 2, CARELESS).map(({ left, before }) => (100 * left) / before))).toBeLessThan(40);
    expect(all(4, 2, CARELESS).filter(({ fell }) => fell).length).toBeLessThan(4);
    expect(all(1, 3, CARELESS).some(({ fell }) => fell)).toBe(true);
  });
  it('works now and then for a careless pilot with three engines, so that a beginner sees it once', () => {
    const won = Array.from({ length: 24 }, (_, n) => fly(ready(n + 1, { strength: 4, engines: 3 }), CARELESS)).filter(({ fell }) => fell).length;
    expect(won).toBeGreaterThanOrEqual(3);
    expect(won).toBeLessThanOrEqual(8);
  });
  it('says why it failed, and leaves a rock broken only when it did not', () => {
    const why = (engines: number, pilot: Pilot): unknown => fly(ready(3, { strength: 5, engines }), pilot).kept?.why;
    expect(why(1, NOBODY)).toBe('slow');
    expect(why(2, CARELESS)).toBe('burned');
    // Overburns to the end, and forgets to come back to the middle.
    expect(SEEDS.map((seed) => fly(ready(seed, { strength: 4, engines: 2 }), (state, run) => (secondsLeft(run) < 5 ? { across: 1, overburn: true } : STEADY(state, run))).kept?.why)).toContain('side');
    for (const { kept, state } of all(4, 1, STEADY)) { expect(kept?.why === null).toBe(kept?.breaks); expect(state.belt.map.some(({ broken }) => broken)).toBe(kept?.breaks); }
  });
  it('changes its mind only after half a second', () => {
    const state = ready(5, { strength: 4, engines: 2 });
    let says = 'holds', since = 0;
    apply(state, { type: 'ram', rock: 1 });
    // Swings from side to side as fast as it can, which makes what is likely change all the time.
    for (let run = state.burn.run; run?.phase === 'flying'; run = state.burn.run) {
      if (run.age % 5 === 0) apply(state, { type: 'steer', across: run.age % 10 === 0 ? 1 : -1 });
      if (secondsLeft(run) < 12 && !run.overburn) apply(state, { type: 'overburn', on: true });
      step(state);
      since += 1;
      if (run.says === says) continue;
      expect(since).toBeGreaterThanOrEqual(15);
      ({ says } = run);
      since = 0;
    }
  });
  it('lasts from 35 to 60 seconds, whatever the engines', () => {
    for (const engines of [1, 2, 3]) for (const pilot of [STEADY, CARELESS, NOBODY]) for (const { seconds } of all(4, engines, pilot)) { expect(seconds).toBeGreaterThan(33); expect(seconds).toBeLessThan(62); }
  });
  it('comes back from a save as it was', () => {
    const one = fly(ready(5, { strength: 4, engines: 2 }), STEADY, 700).state, two = JSON.parse(JSON.stringify(one)) as GameState;
    for (let n = 0; n < 300; n += 1) { step(one); step(two); }
    expect(two).toEqual(one);
  });
  it('stops everything else on the belt', () => {
    const state = ready(5, { strength: 4, engines: 2 }), before = { tick: state.tick, credits: state.credits };
    fly(state, STEADY);
    expect({ tick: state.tick, credits: state.credits }).toEqual(before);
    expect(state.burn.run).toBeNull();
  });
  it('can be left until the last seconds, and not after', () => {
    const early = fly(ready(5, { strength: 4, engines: 2 }), STEADY, 600).state;
    apply(early, { type: 'veer' });
    expect(early.burn.run?.phase).toBe('veered');
    const late = ready(5, { strength: 4, engines: 2 });
    fly(late, STEADY, 1);
    while (late.burn.run !== null && canVeer(late.burn.run)) step(late);
    apply(late, { type: 'veer' });
    expect(late.burn.run?.phase).toBe('flying');
  });
  it('takes our command centre only when it said so while there was time to turn away', () => {
    for (const strength of [4, 5]) for (const seed of SEEDS) {
      const state = ready(seed, { strength, engines: 1 });
      fly(state, NOBODY, 1);
      let said = false;
      for (let run = state.burn.run; run?.phase === 'flying'; run = state.burn.run) { if (canVeer(run)) said = run.says === 'deadly'; step(state); }
      if (!state.rocks[0].buildings.some(({ kind }) => kind === 'command')) expect(said).toBe(true);
    }
  });
});

/** A crash in a contract that breaking somebody wins, with the dust still up. Their command centre has gone only when they were weak. */
function crashed(strength: number): GameState {
  const state = ready(3, { strength, engines: 3 });
  Object.assign(state, { contract: '6' });
  state.relations.trust.hollum = 0;
  fly(state, STEADY, 5000);
  expect(state.burn.run?.phase).toBe('crash');
  return state;
}
const goHome = (state: GameState): string[] => [...apply(state, { type: 'hurry' }), ...apply(state, { type: 'home' })].map(({ type }) => type);
const loseCommand = (state: GameState): void => { state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind !== 'command'); };
describe('a contract that a crash decides', () => {
  it('is won only when the crash has been watched to its end, even if both command centres went', () => {
    for (const both of [false, true]) {
      const state = crashed(1);
      if (both) loseCommand(state);
      expect(state.relations.broken).toEqual(['grund']);
      expect(state.result).toBeNull();
      expect(goHome(state)).toEqual(['ramOver', 'won']);
      expect(state.result).toBe('won');
    }
  });
  it('is lost when only our command centre went', () => {
    const state = crashed(5);
    state.relations.broken = [];
    loseCommand(state);
    expect(goHome(state)).toEqual(['ramOver', 'lost']);
  });
  it('is kept in a save made while our command centre is gone and the dust still up', () => {
    const state = crashed(5), profile = { ...newProfile(3), contract: '3a' as const, flown: true, run: state };
    Object.assign(state, { contract: '3a' });
    loseCommand(state);
    expect(parseProfile(JSON.stringify(profile))?.run?.burn.run?.phase).toBe('crash');
    // Without a crash under way nothing explains it.
    state.burn.run = null;
    expect(parseProfile(JSON.stringify(profile))?.run).toBeNull();
  });
});
