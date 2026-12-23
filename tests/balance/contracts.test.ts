import { describe, expect, it } from 'vitest';
import type { Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { BALANCED, GUARDED, ONLY_MINES, play, type Played } from './player';

const seeds = [1, 2, 3, 4, 5, 6];
const runs = (contract: ContractId, list: readonly Kind[], alert = true): Played[] =>
  seeds.map((seed) => play(newGame(contract, seed), list, 0.5, alert));
const wins = (list: readonly Played[]): number => list.filter((p) => p.state.result === 'won').length;
const total = (list: readonly Played[]): number => list.reduce((sum, p) => sum + p.hits, 0);

describe('contract 1', () => {
  it('is lost by a player who only builds mines', () => { expect(wins(runs('1', ONLY_MINES))).toBe(0); });
  it('is won, with days to spare but not many, by a colony that grows', () => {
    const played = runs('1', BALANCED);
    expect(wins(played)).toBe(seeds.length);
    for (const p of played) { expect(p.day).toBeGreaterThan(60); expect(p.day).toBeLessThan(95); }
  });
});

describe('contract 2', () => {
  it('is won by a colony with turrets, with days to spare', () => { expect(wins(runs('2', GUARDED))).toBe(seeds.length); });
  it('is lost by the colony that won contract 1, because it has no turrets', () => { expect(wins(runs('2', BALANCED))).toBe(0); });
  it('leaves a guarded colony far less damaged', () => { expect(total(runs('2', GUARDED))).toBeLessThan(0.6 * total(runs('2', BALANCED))); });
});
