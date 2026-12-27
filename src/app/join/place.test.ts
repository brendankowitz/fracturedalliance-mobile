import { expect, it } from 'vitest';
import { parseProfile } from '@progress/profile';
import { trialStore } from './place';

it.each(['asked', 'pushed', 'asked-after', 'pushed-after'])('deals a trial for %s that the game can read', async (asked) => {
  const run = parseProfile((await trialStore(asked)).read())?.run;
  expect(run?.joining.run === null).toBe(asked.endsWith('after'));
  expect(run?.joining.pieces).toHaveLength(asked.endsWith('after') ? 1 : 0);
});
it.each([['dock-gate', 'gate', undefined], ['dock', 'push', 0], ['dock-3', 'push', 2]])('deals a trial for %s beside the harbour', async (asked, phase, deck) => {
  const run = parseProfile((await trialStore(asked)).read())?.run;
  expect([run?.harbour.phase, run?.harbour.push?.deck, run?.joining.pieces.length]).toEqual([phase, deck, 1]);
});
