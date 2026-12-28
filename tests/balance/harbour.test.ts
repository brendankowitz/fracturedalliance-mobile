import { describe, expect, it } from 'vitest';
import { harbourRock, STREETS } from '@game/harbour';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { taleFrom } from '@progress/address';
import { parseProfile } from '@progress/profile';
import type { Hand } from './crossfire';
import { pushIn, reach, ROADS, type Road } from './harbour';

const ROAD_NAMES = Object.keys(ROADS) as Road[];

const SEEDS = [1, 2, 3, 4, 5, 6] as const;
/** At the gate with nothing but the command centre, which is as bare as anybody can be. */
function atGate(seed: number): GameState {
  const state = newGame('7', seed, { ...PLAIN, tale: { kept: [], burned: [1, 2, 3, 4], vex: 'stormed', elder: 'pushed' } }), there = harbourRock(state), [anvil] = state.belt.map;
  Object.assign(anvil ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(state);
  apply(state, { type: 'playEvidence' });
  return state;
}
const choose = (state: GameState): GameState => { apply(state, { type: 'chooseEnd', end: 'force' }); return state; };

describe('the harbour pushed in', () => {
  it.each(SEEDS)('a steady hand does it at once, in under two minutes: %i', (seed) => {
    const { state, seconds } = pushIn(choose(atGate(seed)), 'steady', seed);
    expect(state.harbour.push).toMatchObject({ phase: 'resting', deck: STREETS });
    expect(state.harbour.push?.edge).toBeGreaterThanOrEqual(5);
    expect(seconds).toBeLessThan(120);
  });
  it.each(SEEDS)('a clumsy one does it at the fourth time at the latest: %i', (seed) => {
    const state = atGate(seed);
    for (let n = 0; n < 4 && state.harbour.push === undefined; n += 1) pushIn(choose(state), 'clumsy', seed + n);
    expect(state.harbour.push?.phase).toBe('resting');
  });
  it.each(SEEDS)('a careless one finds themselves at the gate again: %i', (seed) => {
    const { state } = pushIn(choose(atGate(seed)), 'careless', seed);
    expect([state.result, state.harbour.phase, state.harbour.tries]).toEqual([null, 'gate', 1]);
  });
});

/** All of it from the first day, and the days it was won on. Ringing Wren is played in its own way, and tested where that is. */
const wins = (road: Road, hand: Hand): readonly number[] => Array.from({ length: 12 }, (_, n) => reach(road, hand, n + 1)).filter(({ state }) => state.result === 'won').map(({ day }) => day).sort((a, b) => a - b);
describe('the last contract, to its end by force', () => {
  it.each(ROAD_NAMES)('is won by whoever knows what they are doing, whoever stands with them: %s', (road) => {
    const days = wins(road, 'steady');
    expect(days.length).toBeGreaterThanOrEqual(10);
    expect(days[5]).toBeLessThanOrEqual(60);
  }, 240_000);
  it.each(ROAD_NAMES)('is not given away, and not out of reach of a careless hand: %s', (road) => {
    const { length } = wins(road, 'careless');
    expect(length).toBeGreaterThanOrEqual(3);
    expect(length).toBeLessThanOrEqual(9);
  }, 240_000);
  it('a save from any part of it goes on just the same', () => {
    const texts = new Map<string, string>(), profile = taleFrom(new URLSearchParams('tale=7'), 2);
    reach('both', 'steady', 2, (state) => { const { phase, push } = state.harbour, at = push?.phase ?? phase; if (!texts.has(at)) texts.set(at, JSON.stringify({ ...profile, captain: state.captain, run: state })); });
    expect([...texts.keys()]).toEqual(expect.arrayContaining(['away', 'gate', 'closing', 'siren', 'clearing', 'pushing', 'quiet', 'resting']));
    for (const [at, text] of texts) {
      const live = (JSON.parse(text) as { run: GameState }).run, back = parseProfile(text)?.run;
      expect(back, at).toEqual(live);
      if (back === null || back === undefined) return;
      for (let n = 0; n < 200; n += 1) { step(live); step(back); }
      expect(back, at).toEqual(live);
    }
  }, 120_000);
});
