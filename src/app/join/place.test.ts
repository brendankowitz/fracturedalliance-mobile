import { expect, it } from 'vitest';
import { parseProfile } from '@progress/profile';
import { trialStore } from './place';

it.each(['asked', 'pushed', 'asked-after', 'pushed-after'])('deals a trial for %s that the game can read', async (asked) => {
  const run = parseProfile((await trialStore(asked)).read())?.run;
  expect(run?.joining.run === null).toBe(asked.endsWith('after'));
  expect(run?.joining.pieces).toHaveLength(asked.endsWith('after') ? 1 : 0);
});
