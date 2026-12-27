import { describe, expect, it } from 'vitest';
import { harbourRock, STREETS } from '@game/harbour';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { pushIn } from './harbour';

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
