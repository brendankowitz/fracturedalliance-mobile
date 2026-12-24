import { expect, it } from 'vitest';
import { TAU, turnBetween } from '@game/board';
import { dayOf } from '@game/state';
import { CEILING, showcase, SHOWCASE_DAYS, stepShowcase } from './showcase';

it('ships behind the title keep below the name of the game, and never turn on the spot', () => {
  const state = showcase(), seen = new Set<number>(), headings = new Map<number, number>();
  while (dayOf(state) <= SHOWCASE_DAYS && state.result === null) {
    stepShowcase(state);
    for (const { id, y, heading, side } of state.rocks[0].ships) {
      if (side !== 'us') seen.add(id);
      expect(y).toBeGreaterThan(CEILING);
      expect(Math.abs(turnBetween(headings.get(id) ?? heading, heading))).toBeLessThan(TAU / 12);
      headings.set(id, heading);
    }
  }
  expect(seen.size).toBeGreaterThan(1);
});
