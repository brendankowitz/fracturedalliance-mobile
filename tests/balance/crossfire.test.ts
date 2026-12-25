/** Every road through contract 6 has to be open: to whoever knows what they are doing nearly always, and to whoever does not now and then. */
import { describe, expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { step } from '@game/step';
import { newProfile, parseProfile } from '@progress/profile';
import { travel, type Hand, type Road } from './crossfire';

const SEEDS = [1, 2, 3, 4, 5, 6];
/** The days it was won on, the first one first. */
const won = (road: Road, hand: Hand, seeds = SEEDS): number[] => seeds.map((seed) => travel(road, hand, seed)).filter(({ state }) => state.result === 'won').map(({ day }) => day).sort((a, b) => a - b);

describe('contract 6', () => {
  // Ram has the least to spare against a careless hand, below: it wins 15 of seeds 1 to 24, where 16 are allowed, and 11 of 25 to 48.
  it.each([['ram', 5, 100], ['barrage', 5, 100], ['peace', 5, 100], ['fleet', 4, 125]] as const)('is won with time to spare by %s', (road, wins, middle) => {
    const days = won(road, 'steady');
    expect(days.length).toBeGreaterThanOrEqual(wins);
    expect(days[Math.floor(days.length / 2)]).toBeLessThanOrEqual(middle);
  }, 240_000);
  it.each(['ram', 'barrage', 'fleet'] as const)('is as open against the Elder as against Odo, by %s', (road) => {
    for (const ally of ['hollum', 'grund'] as const) expect([1, 2, 3, 4].filter((seed) => travel(road, 'steady', seed, undefined, ally).state.result === 'won').length, ally).toBeGreaterThanOrEqual(3);
  }, 240_000);
  it.each(['ram', 'barrage', 'peace', 'fleet'] as const)('is not given away by %s', (road) => {
    // Two in three at the most. Half of them win at some roads, and six seeds are too few to tell that from most of them.
    expect(won(road, 'careless', Array.from({ length: 24 }, (_, n) => n + 1)).length).toBeLessThanOrEqual(16);
  }, 240_000);

  it.each([['during a run', 'ram', (s: GameState) => s.burn.run !== null], ['while the rock flies', 'ram', (s: GameState) => s.burn.flight !== null], ['with a silo on the way', 'barrage', (s: GameState) => s.sides.crated]] as const)('goes on from a save as if nothing had happened, %s', (_, road, is) => {
    const texts: string[] = [];
    travel(road, 'steady', 2, undefined, undefined, (state) => { if (texts.length === 0 && is(state)) texts.push(JSON.stringify({ ...newProfile(3), contract: '6', path: ['1', '2', '3a', '4', '5a'], flown: true, run: state })); });
    const [text = '{}'] = texts, live = (JSON.parse(text) as { run: GameState }).run, back = parseProfile(text)?.run;
    if (back === null || back === undefined) throw new Error('The save was not read');
    expect(back).toEqual(live);
    for (let n = 0; n < 900; n += 1) { step(live); step(back); }
    expect(back).toEqual(live);
  }, 120_000);
  it('opens a save from before there was a war as one that has not been decided yet', () => {
    const run = JSON.parse(JSON.stringify(newGame('6', 3))) as Record<string, unknown>;
    delete run['sides'];
    const back = parseProfile(JSON.stringify({ ...newProfile(3), contract: '6', path: ['1', '2', '3a', '4', '5a'], flown: true, run }))?.run;
    expect(back?.sides).toEqual(newGame('6', 3).sides);
  });
});
