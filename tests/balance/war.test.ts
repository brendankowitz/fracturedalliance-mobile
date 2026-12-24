/** Contracts 5a and 5b, played by somebody who has understood them and by somebody who has not. */
import { describe, expect, it } from 'vitest';
import type { Warhead } from '@game/barrage';
import { DAY, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { readRun } from '@progress/check';
import { admiral, COLONY, gunner, SILOS, strategist, type Order } from './captain';
import { besides, play } from './player';

const SEEDS = Array.from({ length: 12 }, (_, n) => n + 1);
const RACKED: Order = ['fighter', ['gun', 'rack']];
const wins = (days: readonly number[]): number => days.filter((day) => day < Infinity).length;

describe('5a, Dry dock', () => {
  const played = (list: readonly Kind[], orders: readonly Order[], after: number, every = 0.5): number[] => SEEDS.map((seed) => {
    const { state, day } = play(newGame('5a', seed), list, every, true, Infinity, besides(admiral(orders, { after, minds: orders.length > 0 })));
    return state.result === 'won' ? day : Infinity;
  });
  const MINES = ['mine', 'mine', 'solar'] as const, five = (order: Order): Order[] => Array.from({ length: 5 }, () => order);
  it('is won by a colony that earns well and flies a whole fleet, with a month to spare', () => {
    const days = played(COLONY, five(RACKED), 9).sort((a, b) => a - b);
    expect(wins(days)).toBeGreaterThanOrEqual(9);
    expect(days[5]).toBeLessThanOrEqual(115);
  }, 90_000);
  it.each([['two mines', MINES, 3], ['a colony', COLONY, 9]] as const)('is not won with racks alone, from %s', (_, list, after) => {
    for (const order of [['scout', ['rack']], ['fighter', ['rack', 'rack']]] as const) expect(wins(played(list, five(order), after))).toBeLessThanOrEqual(2);
  }, 120_000);
  it('is lost by two ships, and by whoever leaves it to Late Fee and the turrets', () => {
    expect(wins(played(['mine', 'mine', 'solar'], [RACKED, RACKED], 3))).toBeLessThanOrEqual(1);
    expect(wins(played(COLONY, [], 6))).toBeLessThanOrEqual(1);
  }, 90_000);
  /** A colony with this many turrets, and the power for them. */
  const guarded = (turrets: number): Kind[] => [...COLONY.filter((kind) => kind !== 'turret'), ...Array.from({ length: turrets }, () => ['turret', 'solar'] as const).flat()];
  it.each([2, 4, 8])('is not won by %i turrets without a fleet', (turrets) => {
    for (const every of [1, 2]) expect(wins(played(guarded(turrets), [], 6, every))).toBeLessThanOrEqual(2);
  }, 120_000);
  it.each([['one turret', 1], ['eight turrets', 8]] as const)('is not won by drill rams alone, over %s', (_, turrets) => {
    for (const every of [1, 2]) expect(wins(played(guarded(turrets), five(['scout', ['ram']]), 9, every))).toBeLessThanOrEqual(2);
  }, 120_000);
  it('is a gamble for three ships and no colony behind them', () => {
    expect(wins(played(['mine', 'mine', 'solar'], [RACKED, RACKED, RACKED], 3))).toBeLessThanOrEqual(6);
  }, 90_000);
});

describe('5b, Answering fire', () => {
  const answered = (list: readonly Kind[], also: () => (state: GameState) => void): number[] => SEEDS.map((seed) => {
    const { state, day } = play(newGame('5b', seed), list, 0.5, true, Infinity, besides(also()));
    return state.result === 'won' ? day : Infinity;
  });
  it('is won with days to spare by whoever sends decoys into the great shield, then scatter, then blasts', () => {
    const days = answered(SILOS, strategist);
    expect(wins(days)).toBeGreaterThanOrEqual(10);
    for (const day of days) if (day < Infinity) expect(day).toBeLessThan(130);
  }, 90_000);
  it('is hardly ever won with blasts alone', () => {
    expect(wins(answered(SILOS, () => gunner(['blast'], ['blast'], { waits: 12 })))).toBeLessThanOrEqual(3);
  }, 90_000);
  // Every way to put all the money into missiles on the first day.
  const RUSHES: readonly (readonly [string, readonly Kind[], Warhead[], Warhead[]])[] = [
    ['one silo, scatter and then blasts', ['silo'], ['scatter'], ['blast']],
    ['one silo, blasts', ['silo'], ['blast'], ['blast']],
    ['one silo, breakers', ['silo'], ['breaker'], ['breaker']],
    ['one silo, a bit of everything', ['silo'], ['decoy', 'scatter', 'burner'], ['blast', 'breaker', 'scatter']],
    ['two silos, scatter and then blasts', ['silo', 'solar', 'silo'], ['scatter'], ['blast']],
    ['two silos behind decoys', ['silo', 'solar', 'silo'], ['decoy', 'scatter'], ['decoy', 'blast']],
    ['three silos behind decoys', ['silo', 'solar', 'silo', 'solar', 'silo'], ['decoy', 'decoy', 'scatter'], ['decoy', 'decoy', 'blast']],
    ['two mines and two silos', ['mine', 'mine', 'solar', 'silo', 'solar', 'silo'], ['decoy', 'scatter'], ['decoy', 'blast']],
  ];
  it.each(RUSHES)('is not won before day 45 by %s', (_, list, wide, hard) => {
    for (const waits of [1, 6, 12]) for (const seed of SEEDS) expect(play(newGame('5b', seed), list, 0.1, true, 44 * DAY, besides(gunner(wide, hard, { waits }))).state.result).not.toBe('won');
  }, 120_000);
  it('leaves whoever has lost the only silo time to build up again', () => {
    const won = SEEDS.filter((seed) => {
      const state = newGame('5b', seed);
      state.credits = 0;
      while (state.tick < 32 * DAY) step(state);
      state.credits = 0;
      apply(state, { type: 'loan' });
      return play(state, ['mine', 'solar', 'mine', 'habitat', 'mine', 'solar', 'turret', 'solar', 'silo', 'mine', 'silo', 'solar', 'shield'], 0.5, true, Infinity, besides(strategist())).state.result === 'won';
    });
    expect(won.length).toBeGreaterThanOrEqual(6);
  }, 90_000);
});

it('can be saved and read back at any moment of the war', () => {
  const saved = (contract: '5a' | '5b', list: readonly Kind[], also: ReturnType<typeof admiral>): void => {
    play(newGame(contract, 7), list, 0.5, true, 70 * DAY, besides((state) => {
      also(state);
      if (state.tick % 30 === 0 && state.result === null) { const text = JSON.stringify(state); expect(JSON.stringify(readRun(JSON.parse(text)))).toBe(text); }
    }));
  };
  saved('5a', COLONY, admiral([RACKED, ['bastion', ['gun', 'shield', 'ram']]]));
  saved('5b', SILOS, gunner(['scatter'], ['blast'], { waits: 12 }));
}, 60_000);
