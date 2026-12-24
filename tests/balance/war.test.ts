/** Contracts 5a and 5b, played by somebody who has understood them and by somebody who has not. */
import { describe, expect, it } from 'vitest';
import type { Warhead } from '@game/barrage';
import { DAY, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import { readRun } from '@progress/check';
import { admiral, gunner, type Order } from './captain';
import { play } from './player';

const SEEDS = [1, 2, 3, 4, 5, 6];
const HOME: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'solar', 'mine', 'water', 'life', 'turret', 'habitat', 'solar', 'mine', 'solar', 'refinery', 'habitat', 'mine', 'solar', 'turret', 'vault'];
const SILOS: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'solar', 'mine', 'water', 'life', 'turret', 'habitat', 'solar', 'mine', 'solar', 'refinery', 'turret', 'solar', 'silo', 'silo', 'shield', 'solar', 'habitat', 'mine', 'turret'];
const RACKED: Order = ['fighter', ['gun', 'rack']], GUNS: Order = ['fighter', ['gun', 'gun']];

describe('5a, Dry dock', () => {
  const played = (orders: readonly Order[]): readonly (readonly [string | null, number])[] => SEEDS.map((seed) => {
    const { state, day } = play(newGame('5a', seed), HOME, 0.5, true, Infinity, admiral(orders, { minds: orders.length > 0 }));
    return [state.result, day];
  });
  it('is won with days to spare by a fleet that waits for the vents', () => {
    for (const [result, day] of played([RACKED, RACKED, GUNS, RACKED, RACKED])) { expect(result).toBe('won'); expect(day).toBeLessThan(140); }
  }, 60_000);
  it('is lost by whoever leaves it to Late Fee and the turrets', () => {
    expect(played([]).filter(([result]) => result === 'lost').length).toBeGreaterThanOrEqual(5);
  }, 60_000);
});

describe('5b, Answering fire', () => {
  const answered = (wide: Warhead[], hard: Warhead[], options: Parameters<typeof gunner>[2]): readonly (readonly [string | null, number])[] => SEEDS.map((seed) => {
    const { state, day } = play(newGame('5b', seed), SILOS, 0.5, true, Infinity, gunner(wide, hard, options));
    return [state.result, day];
  });
  it('is won with days to spare by two full silos, along a good line', () => {
    const won = answered(['decoy', 'scatter', 'scatter', 'scatter'], ['decoy', 'blast', 'blast', 'scatter'], { waits: 12 }).filter(([result]) => result === 'won');
    expect(won.length).toBeGreaterThanOrEqual(5);
    for (const [, day] of won) expect(day).toBeLessThan(130);
  }, 60_000);
  it('is lost by whoever fires blasts across the middle and hopes', () => {
    for (const [result] of answered(['blast'], ['blast'], { looks: false })) expect(result).toBe('lost');
  }, 60_000);
  it('is at best a gamble for whoever puts everything into one silo on the first day', () => {
    const lucky = SEEDS.filter((seed) => play(newGame('5b', seed), ['silo'], 0.1, true, 30 * DAY, gunner(['blast'], ['blast'])).state.result === 'won');
    expect(lucky.length).toBeLessThanOrEqual(1);
  });
});

it('can be saved and read back at any moment of the war', () => {
  const saved = (contract: '5a' | '5b', list: readonly Kind[], also: ReturnType<typeof admiral>): void => {
    play(newGame(contract, 7), list, 0.5, true, 70 * DAY, (state) => {
      also(state);
      if (state.tick % 30 === 0 && state.result === null) { const text = JSON.stringify(state); expect(JSON.stringify(readRun(JSON.parse(text)))).toBe(text); }
    });
  };
  saved('5a', HOME, admiral([RACKED, GUNS]));
  saved('5b', SILOS, gunner(['scatter'], ['blast'], { waits: 12 }));
}, 60_000);
