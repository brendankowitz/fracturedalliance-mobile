import { describe, expect, it } from 'vitest';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN, type Setup } from '@game/rules';
import { EVERY, FILLER, GOOD_TURRETS, MIX, NO_TURRETS, PLEASER, SILENT, SOME_TURRETS, talker } from './people';
import { BALANCED, ONLY_MINES, play, type Manner, type Played } from './player';

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
const runs = (contract: ContractId, list: readonly Kind[], manner?: Manner, setup: Setup = PLAIN, on: readonly number[] = seeds): Played[] => on.map((seed) => play(newGame(contract, seed, setup), list, 0.5, true, Infinity, manner));
const wins = (list: readonly Played[]): number => list.filter((p) => p.state.result === 'won').length;
const mean = (list: readonly Played[], of: (p: Played) => number): number => list.reduce((sum, p) => sum + of(p), 0) / list.length;

describe('contract 3b', () => {
  it('is won, with days to spare, by filling one order at a time and letting somebody down', () => {
    const played = runs('3b', BALANCED, FILLER);
    expect(wins(played)).toBe(seeds.length);
    for (const p of played) { expect(p.day).toBeGreaterThan(60); expect(p.day).toBeLessThan(95); }
  });
  it('is lost by whoever tries to please everybody, sells it all to the hauler, or never grows', () => {
    expect(wins(runs('3b', BALANCED, PLEASER))).toBe(0);
    expect(wins(runs('3b', BALANCED))).toBe(0);
    expect(wins(runs('3b', ONLY_MINES, FILLER))).toBe(0);
  });
});

/** All of these were set by 40 seeds, and are checked here with as few as still tell them apart. */
describe('contract 4', () => {
  const mix = runs('4', GOOD_TURRETS, talker(MIX, true)), refuses = runs('4', GOOD_TURRETS, talker([], false));
  it('is won in good time by meeting some demands, refusing others, a truce and turrets', () => {
    expect(wins(mix)).toBeGreaterThanOrEqual(0.85 * seeds.length);
    const all = mix.map((p) => p.day).sort((a, b) => a - b), median = all[all.length >> 1] ?? 0;
    expect(median).toBeGreaterThanOrEqual(100);
    expect(median).toBeLessThanOrEqual(120);
    for (const { state } of mix) expect(state.relations.demands.made).toBeGreaterThanOrEqual(6);
  });
  it('can be lost or won by refusing everything behind good turrets, at the price of far more hits', () => {
    expect(wins(refuses)).toBeGreaterThan(0);
    expect(wins(refuses)).toBeLessThan(wins(mix));
    expect(mean(refuses, (p) => p.hits)).toBeGreaterThan(1.5 * mean(mix, (p) => p.hits));
  });
  it('is rarely won without ever opening Comms, however many turrets there are', () => {
    expect(wins(runs('4', GOOD_TURRETS, SILENT))).toBeLessThanOrEqual(seeds.length / 4);
    expect(wins(runs('4', NO_TURRETS, SILENT))).toBe(0);
  });
  it('is lost more often than not by paying whatever is asked, because that brings ships as well', () => {
    expect(wins(runs('4', GOOD_TURRETS, talker(EVERY, true)))).toBeLessThan(seeds.length / 2);
    expect(wins(runs('4', SOME_TURRETS, talker(EVERY, true)))).toBeLessThan(seeds.length / 2);
  });
});

/** The ones that came closest to losing. Every captain under every condition was played 40 times when these numbers were set, and 8 are too few to tell. */
describe.each([['racer', null], ['smuggler', 'frost'], ['cartographer', 'frost']] as const)('%s, condition %s', (captain, condition) => {
  const setup: Setup = { ...PLAIN, captain, condition }, twenty = Array.from({ length: 20 }, (_, n) => n + 1);
  it('can win contracts 3b and 4', () => {
    expect(wins(runs('3b', BALANCED, FILLER, setup, twenty))).toBeGreaterThanOrEqual(0.8 * twenty.length);
    // Somebody whom Vex does not trust to begin with has to give a little more.
    expect(wins(runs('4', GOOD_TURRETS, talker(captain === 'smuggler' ? [1, 2, 3, 5] : MIX, true), setup, twenty))).toBeGreaterThanOrEqual(0.8 * twenty.length);
  }, 60_000);
});
