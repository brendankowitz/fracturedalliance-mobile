import { expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { CLUES } from './clues';

it('speaks of rocks to scan only where there is a map to scan them on', () => {
  const due = (contract: '3a' | '3b', id: string): boolean => { const state = newGame(contract, 3); state.tick = 20 * DAY; return CLUES[id]?.(state, {} as never) === true; };
  for (const id of ['prospectus-false-0', 'family-false-1']) expect([due('3a', id), due('3b', id)]).toEqual([true, false]);
});
