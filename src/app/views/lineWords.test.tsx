/** What stands over the line has to be something that can be done just then. */
import { render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { TICKS_PER_SECOND } from '@game/content';
import { DARK, SAILS, WARNING, type LineState } from '@game/line';
import { parseProfile } from '@progress/profile';
import { trialStore } from '../join/place';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { lineView } from './LineView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
beforeAll(loadTale);

const UP = [0, 1, 4, 6, 9, 12, 15];
/** Past the first lesson, and laid as far as this, with nobody at the plugs for now. */
async function held(cord: number[]): Promise<{ session: Session; line: LineState; said: () => string }> {
  const state = parseProfile((await trialStore('dock-line')).read())?.run, line = state?.harbour.line, Top = lineView.Top ?? (() => null);
  if (state === null || state === undefined || line === null || line === undefined) throw new Error('There is no such trial');
  Object.assign(line, { cord, taught: true, plug: 1e6, raid: 1e6 });
  const session = new Session(state, [], false);
  return { session, line, said: () => { const { unmount } = render(<Top session={session} />), { textContent } = screen.getByTestId('said'); unmount(); return textContent; } };
}
/** Everything on the first deck but this one lamp is dark, so that there is no way round it. */
const only = (line: LineState, lit: number): void => { for (const n of [3, 5, 6, 7, 8, 17, 18, 19, 21]) if (n !== lit) line.dark[n] = DARK; };
const busy = (line: LineState): void => { for (const ferry of line.ferries) Object.assign(ferry, { state: 'hurt', left: 1e6 }); };

it('sends nobody round a lamp when there is no way round it', async () => {
  const { line, said } = await held([...UP]);
  line.threats = [{ lamp: 6, by: 'plug', left: WARNING, met: false }];
  expect(said()).toBe('He has his hand on a plug. Go round that lamp.');
  only(line, 6);
  expect(said()).toBe('He has his hand on a plug. Have a ferry ready: there is no way round that one.');
  busy(line);
  expect(said()).toBe('He has his hand on a plug, and there is no way round that one.');
});
it('offers a ferry for a dark lamp only while one is ready', async () => {
  const { line, said } = await held([0, 1, 4]);
  line.dark[6] = DARK;
  expect(said()).toBe('That lamp is out. Go round it, or send a ferry there.');
  busy(line);
  expect(said()).toBe('That lamp is out. Go round it.');
  only(line, -1);
  expect(said()).toBe('That lamp is out. It will shine again soon.');
  Object.assign(line.ferries[0] ?? {}, { state: 'home' });
  expect(said()).toBe('That lamp is out. Send a ferry there.');
  line.cord = [0];
  expect(said()).toBe('It is quiet on the line. Take it up again from the last lamp.');
});
it('says that a ferry holds the line only once it does', async () => {
  const { session, line, said } = await held([0, 1, 4]);
  line.dark[6] = DARK;
  session.send({ type: 'lay', path: [4, 6, 9] });
  expect(said()).toBe('A ferry is on its way up there.');
  for (let ticks = 0; ticks <= SAILS + 2; ticks += 1) {
    const there = line.ferries.some(({ state }) => state === 'there');
    expect(said()).toBe(there ? 'A ferry holds the line up there.' : 'A ferry is on its way up there.');
    session.advance(1 / TICKS_PER_SECOND);
  }
  expect(line.ferries[0]?.state).toBe('there');
});
