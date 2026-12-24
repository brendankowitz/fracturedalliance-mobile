import { describe, expect, it } from 'vitest';
import { promise } from '@game/belt';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN, type Setup } from '@game/rules';
import { EVERY, FILLER, GOOD_TURRETS, MIX, NO_TURRETS, PLEASER, REFINERY_FIRST, SILENT, SOME_TURRETS, talker, tendSecond } from './people';
import { BALANCED, ONLY_MINES, play, type Manner, type Played } from './player';

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
const runs = (contract: ContractId, list: readonly Kind[], manner?: Manner, setup: Setup = PLAIN, on: readonly number[] = seeds): Played[] => on.map((seed) => play(newGame(contract, seed, setup), list, 0.5, true, Infinity, manner));
const wins = (list: readonly Played[]): number => list.filter((p) => p.state.result === 'won').length;
const mean = (list: readonly Played[], of: (p: Played) => number): number => list.reduce((sum, p) => sum + of(p), 0) / list.length;

describe('contract 3b', () => {
  it('is won, with days to spare, by filling one order at a time and letting somebody down', () => {
    const played = runs('3b', BALANCED, FILLER);
    expect(wins(played)).toBeGreaterThanOrEqual(0.8 * seeds.length);
    for (const p of played) if (p.state.result === 'won') { expect(p.day).toBeGreaterThan(60); expect(p.day).toBeLessThan(115); }
  });
  it('is mostly lost by whoever tries to please everybody, and always by selling it all to the hauler', () => {
    expect(wins(runs('3b', BALANCED, PLEASER))).toBeLessThanOrEqual(seeds.length / 2);
    expect(wins(runs('3b', BALANCED))).toBe(0);
    expect(wins(runs('3b', ONLY_MINES, FILLER))).toBeLessThanOrEqual(seeds.length / 4);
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
  it('is mostly lost by paying whatever is asked, unless a truce puts a stop to it', () => {
    expect(wins(runs('4', GOOD_TURRETS, talker(EVERY, false)))).toBeLessThan(seeds.length / 2);
    expect(wins(runs('4', SOME_TURRETS, talker(EVERY, true)))).toBe(0);
  });
  it('is no easier with the rock and the freighter that head office lends', () => {
    const lent = seeds.map((seed) => { const state = newGame('4', seed); promise(state); const manner = talker(MIX, true); return play(state, GOOD_TURRETS, 0.5, true, Infinity, { ...manner, manage(now) { manner.manage(now); tendSecond(now); } }); });
    expect(wins(lent)).toBeGreaterThanOrEqual(0.85 * seeds.length);
    expect(Math.min(...lent.map((p) => p.day))).toBeGreaterThan(90);
    for (const { state } of lent) expect(state.belt.routes.some((route) => route.lent)).toBe(true);
  });
});

/** The ones that came closest to losing. Every captain under every sky was played 20 times when these numbers were set, and 8 are too few to tell. */
describe.each([['racer', 'festival'], ['racer', 'frost'], ['smuggler', 'frost'], ['cartographer', 'festival']] as const)('%s, condition %s', (captain, condition) => {
  const setup: Setup = { ...PLAIN, captain, condition }, twenty = Array.from({ length: 20 }, (_, n) => n + 1);
  it('can win contracts 3b and 4', () => {
    expect(wins(runs('3b', BALANCED, FILLER, setup, twenty))).toBeGreaterThanOrEqual(0.7 * twenty.length);
    // Somebody whom Vex does not trust to begin with sends the first greyline as a gift, and dear repairs are worth a fourth payment.
    expect(wins(runs('4', captain === 'racer' ? REFINERY_FIRST : GOOD_TURRETS, talker(captain === 'racer' ? [1, 3, 5, 7] : MIX, true, false, captain === 'smuggler'), setup, twenty))).toBeGreaterThanOrEqual(0.65 * twenty.length);
  }, 60_000);
});
