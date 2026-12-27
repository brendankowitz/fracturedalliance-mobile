/** Contract 6 of the new story. Whoever knows what they are doing wins the Elder by either road, and whoever does not, now and then. */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@game/state';
import { step } from '@game/step';
import { newProfile, parseProfile } from '@progress/profile';
import type { Hand } from './crossfire';
import { DISLIKED, LIKED, WAYS, win, type Way } from './elder';

const seeds = (many: number): number[] => Array.from({ length: many }, (_, n) => n + 1);
/** The days it was won on, the first one first. */
const won = (way: Way, hand: Hand, many: number, trust = LIKED): number[] => seeds(many).map((seed) => win(way, hand, seed, undefined, trust)).filter(({ state }) => state.result === 'won').map(({ day }) => day).sort((a, b) => a - b);

describe('the Elder', () => {
  it.each([['asked', 75], ['pushed', 60]] as const)('is won with time to spare, %s', (way, middle) => {
    const days = won(way, 'steady', 6);
    expect(days).toHaveLength(6);
    expect(days[3]).toBeLessThanOrEqual(middle);
  }, 240_000);
  it.each(WAYS)('can still be won by somebody whom nobody likes, %s', (way) => {
    expect(won(way, 'steady', 8, DISLIKED).length).toBeGreaterThanOrEqual(6);
  }, 240_000);
  // One building may fall in a raid that counts, so whoever asks gets there without much care. Whoever pushes has to look after two engines and the ember.
  it.each([['asked', 4, 23], ['pushed', 8, 14]] as const)('is not given away, %s, and not out of reach of a careless hand', (way, least, most) => {
    const wins = won(way, 'careless', 24).length;
    expect(wins).toBeGreaterThanOrEqual(least);
    expect(wins).toBeLessThanOrEqual(most);
  }, 240_000);
  it('stays with us, and so do their people, when they were asked. Pushed, nobody is left there', () => {
    const there = (way: Way): readonly [number, string | undefined, number] => { const { state } = win(way, 'steady', 2), [piece] = state.joining.pieces, colony = state.rocks.find(({ rock }) => rock === piece?.rock); return [state.joining.pieces.length, piece?.how, colony?.people ?? -1]; };
    expect(there('asked')).toEqual([1, 'asked', expect.toSatisfy((people: number) => people > 0) as number]);
    expect(there('pushed')).toEqual([1, 'pushed', 0]);
  }, 120_000);
  it('is lost for good on the last day by whoever only waits', () => {
    const { state, day } = win('asked', 'steady', 2, (now) => { now.relations.trust.grund = 1; });
    expect([state.result, day]).toEqual(['lost', 111]);
  }, 120_000);
});
it.each(WAYS)('a save from the middle of the last minute goes on just the same, %s', (way) => {
  const texts: string[] = [];
  win(way, 'steady', 2, (state: GameState) => { if (texts.length === 0 && state.joining.run?.phase === 'pressing') texts.push(JSON.stringify({ ...newProfile(3), tale: state.tale, contract: '6', path: ['1', '2', '3a', '4', '5a'], flown: true, run: state })); });
  const [text = '{}'] = texts, live = (JSON.parse(text) as { run: GameState }).run, back = parseProfile(text)?.run;
  if (back === null || back === undefined) throw new Error('The save was not read');
  expect(back).toEqual(live);
  for (let n = 0; n < 900; n += 1) { step(live); step(back); }
  expect(back).toEqual(live);
}, 120_000);
