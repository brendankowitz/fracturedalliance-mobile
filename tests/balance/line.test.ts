/** How long the last call takes: about four minutes for a good player, and never more than seven for a clumsy one, whatever we kept. */
import { describe, expect, it } from 'vitest';
import { harbourRock } from '@game/harbour';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { apply, step } from '@game/step';
import type { GameState } from '@game/state';
import type { Tale } from '@game/tale';
import { ASLEEP, CLUMSY, GOOD, hold } from './line';

/** Whoever kept everything has the shortest way, and whoever has just enough to make the call at all has the longest. */
const ALL: Tale = { kept: [1, 2, 3, 4], burned: [], vex: 'asked', elder: 'asked' }, LEAST: Tale = { kept: [], burned: [1, 2, 3, 4], vex: 'asked', elder: 'pushed' };
const SEEDS = Array.from({ length: 24 }, (_, n) => n + 1);
function onTheLine(seed: number, tale: Tale): GameState {
  const state = newGame('7', seed, { ...PLAIN, tale }), there = harbourRock(state);
  Object.assign(state.belt.map[0] ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(state);
  apply(state, { type: 'playEvidence' });
  apply(state, { type: 'chooseEnd', end: 'choice' });
  return state;
}

describe.each([['everything kept', ALL], ['nothing kept', LEAST]] as const)('with %s', (_, tale) => {
  it('a good player needs between three and a half and five minutes', () => {
    for (const seed of SEEDS) {
      const { seconds, state } = hold(onTheLine(seed, tale), GOOD);
      expect(state.harbour.settled, `seed ${String(seed)}`).toBe(true);
      expect(seconds, `seed ${String(seed)}`).toBeGreaterThan(210);
      expect(seconds, `seed ${String(seed)}`).toBeLessThan(300);
    }
  });
  it('a clumsy one gets there as well, at their first try, and in seven minutes at most', () => {
    for (const seed of SEEDS) {
      const { seconds, state } = hold(onTheLine(seed, tale), CLUMSY);
      expect(state.harbour, `seed ${String(seed)}`).toMatchObject({ settled: true, tries: 0 });
      expect(seconds, `seed ${String(seed)}`).toBeLessThanOrEqual(420);
    }
  });
  it('whoever does nothing at all does not win', () => { expect(hold(onTheLine(1, tale), ASLEEP, 12).state.harbour.settled).toBe(false); });
});
