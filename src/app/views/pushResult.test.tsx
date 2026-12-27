/** What the way in by force says of our own losses. */
import { render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { TICKS_PER_SECOND } from '@game/content';
import { colonyAt, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { parseProfile } from '@progress/profile';
import { trialStore } from '../join/place';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { harbourTells } from '../tells/harbour';
import { dockView } from './DockView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
beforeAll(loadTale);

async function begin(): Promise<GameState> {
  const run = parseProfile((await trialStore('dock')).read())?.run;
  if (run === null || run === undefined) throw new Error('There is no such trial');
  return run;
}
/** Holds the guns where nothing comes down until our edge has had enough. */
function driveBack(state: GameState): void {
  apply(state, { type: 'swing', across: 1 });
  for (let n = 0; n < 400 * TICKS_PER_SECOND && state.harbour.phase === 'push'; n += 1) step(state);
  expect(state.harbour.phase).toBe('gate');
}
function result(state: GameState): string {
  Object.assign(state.harbour.push ?? {}, { phase: 'resting' });
  render(<dockView.Panel session={new Session(state, [], false)} />);
  return screen.getByTestId('whole').textContent;
}
const standing = (state: GameState): number => colonyAt(state, 0)?.buildings.length ?? 0;

it('says how many of our buildings are gone and how many are damaged, over all tries, and leaves out what was damaged before', async () => {
  const state = await begin(), before = standing(state);
  driveBack(state);
  const gone = before - standing(state);
  expect(gone).toBeGreaterThan(0);
  const damaged = state.rocks[0].buildings.filter(({ hurt }) => hurt).length;
  apply(state, { type: 'chooseEnd', end: 'force' });
  const said = result(state);
  expect(said).toMatch(new RegExp(`${String(gone)} of our buildings (is|are) gone`));
  if (damaged > 0) expect(said).toMatch(new RegExp(`${String(damaged)} (is|are) damaged`));
});
it('does not count what somebody else had damaged, and says when all is well', async () => {
  const state = await begin(), [ours] = state.rocks, old = ours.buildings.find(({ kind }) => kind !== 'command');
  if (old === undefined) throw new Error('Nothing stands there');
  old.hurt = true;
  expect(result(state)).toContain('It has not cost us a single building');
});
it('says nothing about it in a save from before anybody counted', async () => {
  const state = await begin();
  delete state.harbour.toll;
  const profile = JSON.stringify({ ...parseProfile((await trialStore('dock')).read()), run: state }), back = parseProfile(profile)?.run;
  if (back === null || back === undefined) throw new Error('The save cannot be read');
  expect(result(back)).not.toContain('our buildings');
});
it('promises nothing at the gate that is not so', async () => {
  const state = await begin(), said = harbourTells.notes?.backAtTheGate?.({ type: 'backAtTheGate' }, state);
  expect(said).not.toContain('Nothing is lost');
  expect(said).toContain('can be built again');
});
