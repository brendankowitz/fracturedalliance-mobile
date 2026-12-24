import { describe, expect, it } from 'vitest';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { FILLER, PLEASER, talker } from './people';
import { BALANCED, GUARDED, ONLY_MINES, play, type Manner, type Played } from './player';

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
const runs = (contract: ContractId, list: readonly Kind[], manner?: Manner): Played[] => seeds.map((seed) => play(newGame(contract, seed), list, 0.5, true, Infinity, manner));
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

describe('contract 4', () => {
  const payer = runs('4', BALANCED, talker(Infinity)), fighter = runs('4', GUARDED, talker(0));
  it('is won by paying Vex, and by refusing behind turrets, both with days to spare', () => {
    for (const played of [payer, fighter]) {
      expect(wins(played)).toBe(seeds.length);
      for (const p of played) { expect(p.day).toBeGreaterThan(60); expect(p.day).toBeLessThan(120); }
    }
  });
  it('lands far more hits on the same colony when it refuses', () => {
    expect(mean(fighter, (p) => p.hits)).toBeGreaterThan(1.5 * mean(runs('4', GUARDED, talker(Infinity)), (p) => p.hits));
  });
  it('is lost by refusing without turrets, and by never opening Comms', () => {
    expect(wins(runs('4', BALANCED, talker(0)))).toBeLessThan(seeds.length / 2);
    expect(wins(runs('4', BALANCED))).toBe(0);
  });
});
