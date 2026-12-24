/** The last contract. Whoever has come so far must be able to see an ending, however they play; the longer two still have to be fought for. */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@game/state';
import { step } from '@game/step';
import type { TurretKind } from '@game/turrets';
import { newProfile, parseProfile } from '@progress/profile';
import type { EndingId } from '../../src/story/endings';
import { tribunal, usual } from './court';
import type { Hand } from './crossfire';

const SEEDS = [1, 2, 3, 4, 5, 6];
const all = (hand: Hand, how: EndingId, plans: readonly TurretKind[] = []): ReturnType<typeof tribunal>[] => SEEDS.map((seed) => tribunal(hand, how, seed, { ...usual(seed), plans }));
const won = (runs: readonly ReturnType<typeof tribunal>[]): number => runs.filter(({ state }) => state.result === 'won').length;

describe('contract 7', () => {
  it.each(['steady', 'careless'] as const)('lets everybody through to the door in good time, and ends for everybody who flies into it: %s', (hand) => {
    const runs = all(hand, 'ram');
    for (const { reached } of runs) expect(reached ?? Infinity).toBeLessThanOrEqual(110);
    expect(won(runs)).toBe(SEEDS.length);
  }, 240_000);
  it.each([['tell', []], ['tell', ['turret']], ['sell', []], ['sell', ['turret']]] as const)('is won by whoever gets ready first, by %s, with plans for %j', (how, plans) => { expect(won(all('steady', how, plans))).toBeGreaterThanOrEqual(5); }, 240_000);
  it('makes selling it a fight that can be lost', () => { expect(won(all('careless', 'sell'))).toBeLessThanOrEqual(4); }, 240_000);

  it.each([['with the guard out', 'tell', (s: GameState) => s.court.phase === 'guard'], ['on the air', 'tell', (s: GameState) => s.court.phase === 'tell'], ['on the way to Helion', 'sell', (s: GameState) => s.court.phase === 'sell' && s.burn.flight !== null], ['in the last run', 'ram', (s: GameState) => s.court.phase === 'ram' && s.burn.run !== null]] as const)('goes on from a save %s as if nothing had happened', (_, how, is) => {
    const texts: string[] = [];
    tribunal('steady', how, 1, usual(1), (state) => { if (texts.length === 0 && is(state)) texts.push(JSON.stringify({ ...newProfile(3), contract: '7', path: ['1', '2', '3a', '4', '5a', '6'], flown: true, named: 'nobody', run: state })); });
    const [text = '{}'] = texts, live = (JSON.parse(text) as { run: GameState }).run, back = parseProfile(text)?.run;
    if (back === null || back === undefined) throw new Error('The save was not read');
    expect(back).toEqual(live);
    for (let n = 0; n < 900 && live.result === null; n += 1) { step(live); step(back); }
    expect(back).toEqual(live);
  }, 120_000);
});
