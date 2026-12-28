import { expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { scenarioSetup, setupOf } from '@game/quick';
import { step } from '@game/step';
import { readRun } from './check';

it.each(['patches', 'owned'] as const)('loads from a save, and goes on just as it would have: %s', (scenario) => {
  const state = newGame('2', 5, scenarioSetup(scenario), 'quick');
  for (let n = 0; n < 25 * DAY; n += 1) step(state);
  const read = readRun(JSON.parse(JSON.stringify(state)));
  expect(read).toEqual(state);
  if (read === null) return;
  for (let n = 0; n < 12 * DAY; n += 1) { step(state); step(read); }
  expect(read).toEqual(state);
});
it('leaves the belts there have always been alone, and a save from before these two loads', () => {
  const state = newGame('2', 5, setupOf(5), 'quick');
  for (let n = 0; n < 12 * DAY; n += 1) step(state);
  expect([state.quick.scenario, state.patches.orders, state.owned.seen]).toEqual([null, [], 0]);
  const old = JSON.parse(JSON.stringify(state)) as Record<string, Record<string, unknown>>;
  delete old['patches'];
  delete old['owned'];
  delete old['quick']?.['scenario'];
  expect(readRun(old)).toEqual(state);
});
