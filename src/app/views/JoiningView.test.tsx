import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Approach, Boat } from '@game/approach';
import { parseProfile } from '@progress/profile';
import { trialStore } from '../join/place';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { joiningView } from './JoiningView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
beforeAll(loadTale);

/** Two rocks on their way to each other, and what has become of that so far. */
async function coming(mood: string, now: Partial<Approach>): Promise<Session> {
  const state = parseProfile((await trialStore(mood)).read())?.run;
  if (state?.joining.run === null || state === null || state === undefined) throw new Error('Nothing is coming');
  Object.assign(state.joining.run, now);
  return new Session(state, [], false);
}
const boats = (...states: Boat['state'][]): Boat[] => states.map((state) => ({ at: 100, state, age: 9 })), landed = { speed: 9, off: 0, ours: 0, theirs: 0 };

describe('a game that is opened again', () => {
  it.each([['asked', 'closing'], ['asked', 'pressing'], ['asked', 'bridging'], ['asked', 'leaving'], ['pushed', 'pressing'], ['pushed', 'bridging']] as const)('can be carried on, %s and %s', async (mood, phase) => {
    const session = await coming(mood, { phase, landed });
    expect(session.view).toBe('joining');
    session.setSpeed(0);
    render(<joiningView.Panel session={session} />);
    fireEvent.click(screen.getByTestId('go-on'));
    expect(session.speed).toBe(1);
  });
  it('goes on from the card with one tap', async () => {
    const session = await coming('asked', { phase: 'resting', landed });
    session.setSpeed(0);
    render(<joiningView.Panel session={session} />);
    fireEvent.click(screen.getByTestId('look'));
    for (let n = 0; n < 30; n += 1) session.advance(0.1);
    expect([session.view, session.state.joining.pieces.length]).toEqual(['rock', 1]);
  });
});
it.each([
  [boats('over', 'over', 'over'), 'All 3 of their ferries got over.'], [boats('back', 'over', 'back'), '1 of 3 ferries got over. The others turned back.'], [boats('back', 'back', 'back'), 'None of their ferries got over. They come by the bridge.'],
])('the card says of their ferries what became of them: %#', async (all, words) => {
  render(<joiningView.Panel session={await coming('asked', { phase: 'resting', landed, boats: all })} />);
  expect(screen.getByRole('status').textContent).toContain(words);
});
it('the card names what fell on both sides', async () => {
  const session = await coming('pushed', { phase: 'resting', landed });
  if (session.state.joining.run !== null) session.state.joining.run.lost = { ours: [], theirs: [9] };
  render(<joiningView.Panel session={session} />);
  expect(screen.getByRole('status').textContent).toContain('We lost no building. They lost 1 building, and it was empty.');
});
