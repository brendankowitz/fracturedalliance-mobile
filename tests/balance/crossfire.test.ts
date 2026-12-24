/** Every road through contract 6 has to be open: to whoever knows what they are doing nearly always, and to whoever does not now and then. */
import { describe, expect, it } from 'vitest';
import { travel, type Hand, type Road } from './crossfire';

const SEEDS = [1, 2, 3, 4, 5, 6];
/** The days it was won on, the first one first. */
const won = (road: Road, hand: Hand, seeds = SEEDS): number[] => seeds.map((seed) => travel(road, hand, seed)).filter(({ state }) => state.result === 'won').map(({ day }) => day).sort((a, b) => a - b);

describe('contract 6', () => {
  it.each([['ram', 5, 100], ['barrage', 5, 100], ['peace', 5, 100], ['fleet', 4, 125]] as const)('is won with time to spare by %s', (road, wins, middle) => {
    const days = won(road, 'steady');
    expect(days.length).toBeGreaterThanOrEqual(wins);
    expect(days[Math.floor(days.length / 2)]).toBeLessThanOrEqual(middle);
  }, 240_000);
  it.each(['ram', 'barrage', 'peace', 'fleet'] as const)('is not given away by %s', (road) => {
    expect(won(road, 'careless').length).toBeLessThanOrEqual(4);
  }, 240_000);
});
