import { expect, it } from 'vitest';
import { step } from '@game/step';
import { taleFrom } from './address';
import { deal, parseProfile } from './profile';

it('a joined rock that loses its command is no part of our place any more, and the save can still be read', () => {
  const profile = taleFrom(new URLSearchParams('tale=7'), 3), run = deal(profile), [piece] = run.joining.pieces, there = run.rocks.find(({ rock }) => rock === piece?.rock);
  if (there === undefined) throw new Error('Nothing has joined us');
  there.buildings = there.buildings.filter(({ kind }) => kind !== 'command');
  step(run);
  expect(run.joining.pieces).toEqual([]);
  expect(run.rocks).not.toContain(there);
  for (let n = 0; n < 50; n += 1) step(run);
  expect(parseProfile(JSON.stringify({ ...profile, run }))?.run).toEqual(run);
});
