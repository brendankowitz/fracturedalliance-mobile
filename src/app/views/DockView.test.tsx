import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { shutBecause } from '@game/harbour';
import type { Tale } from '@game/tale';
import { parseProfile } from '@progress/profile';
import { speech } from '../audio/speech';
import { trialStore } from '../join/place';
import { Session } from '../Session';
import { loadTale, taleWords } from '../story/told';
import { dockView } from './DockView';
import { HarbourCard } from './harbour';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
beforeAll(loadTale);

const ALL: Tale = { kept: [1, 2, 3, 4], burned: [], vex: 'asked', elder: 'asked' }, NOTHING: Tale = { kept: [], burned: [1, 2, 3, 4], vex: 'stormed', elder: 'pushed' };
async function at(where: string, tale?: Tale): Promise<Session> {
  const state = parseProfile((await trialStore(`dock${where}`)).read())?.run;
  if (state === null || state === undefined) throw new Error('There is no such trial');
  if (tale !== undefined) state.tale = tale;
  return new Session(state, [], false);
}
/** The panel follows the session, as it does in the game. */
function show(session: Session): { readonly tap: (id: string) => void; readonly text: () => string } {
  const { rerender, container } = render(<dockView.Panel session={session} />);
  return { tap: (id) => { const [first] = screen.getAllByTestId(id); if (first !== undefined) fireEvent.click(first); rerender(<dockView.Panel session={session} />); }, text: () => container.textContent };
}
/** Plays it all to them, and hears everybody out. */
function hear({ tap, text }: ReturnType<typeof show>): string[] {
  const said: string[] = [];
  tap('answer');
  while (screen.queryByTestId('next') !== null) { said.push(text()); tap('next'); }
  while (screen.queryByTestId('says') !== null) { said.push(text()); tap('answer'); }
  return said;
}

describe('at the gate', () => {
  it('plays what was kept, one after another, and lets the player choose', async () => {
    const session = await at('-gate', ALL), panel = show(session);
    expect([session.view, session.stopped]).toEqual(['dock', true]);
    const said = hear(panel);
    expect(said.filter((text) => text.startsWith('Recording'))).toHaveLength(6);
    expect(said.join()).not.toContain('missing');
    expect(screen.getByTestId('way-choice')).toHaveProperty('disabled', false);
    expect(screen.getByTestId('decide')).toHaveProperty('disabled', true);
    expect(panel.text()).toContain('20 days under raids');
    expect(panel.text()).toContain('It cannot be undone');
  });
  it('says what is missing, and shows the shut way with its reason', async () => {
    const session = await at('-gate', NOTHING), panel = show(session), said = hear(panel);
    expect(said.filter((text) => text.startsWith('Recording'))).toHaveLength(2);
    expect(said.join()).toContain('4 recordings are missing. We burned them.');
    expect(screen.getByTestId('way-choice')).toHaveProperty('disabled', true);
    expect(panel.text()).toContain(`Shut. ${shutBecause(session.state, 'choice') ?? '?'}.`);
    expect(screen.getByTestId('way-force')).toHaveProperty('disabled', false);
  });
  it.each([['choice', 'line', 'line'], ['force', 'push', 'dock']] as const)('asks a second time before anything begins: %s', async (end, phase, view) => {
    const session = await at('-gate', ALL), panel = show(session);
    hear(panel);
    panel.tap(`way-${end}`);
    panel.tap('decide');
    while (screen.queryByTestId('says') !== null) panel.tap('answer');
    expect(session.state.harbour.phase).toBe('gate');
    panel.tap('wait');
    expect(session.state.harbour.phase).toBe('gate');
    panel.tap(`way-${end}`);
    panel.tap('decide');
    while (screen.queryByTestId('says') !== null) panel.tap('answer');
    panel.tap('really');
    expect([session.state.harbour.phase, session.view]).toEqual([phase, view]);
  });
  it('can be left to build first. Then the days go on, and the evidence is not played twice', async () => {
    const session = await at('-gate', ALL), panel = show(session);
    hear(panel);
    panel.tap('not-yet');
    expect([session.view, session.atGate]).toEqual(['rock', false]);
    session.open('dock');
    expect(session.atGate).toBe(true);
    expect(screen.queryByTestId('next')).toBeNull();
    expect(screen.getByTestId('way-force')).toBeDefined();
  });
});

it.each([['-open', ALL, ['last-four', 'last-four'], 'Somebody rang. Somebody picked up.'], ['-open', NOTHING, ['last-four', 'last-four'], 'Somebody rang. Somebody picked up.'], ['-over', ALL, ['last-one'], 'Somebody rang. You ended the call.']] as const)('after %s everybody is heard among the chairs that are left, and then it is won', async (where, tale, chairs, last) => {
  const session = await at(where, tale), panel = show(session);
  expect([session.view, session.stopped]).toEqual(['dock', true]);
  const say = vi.spyOn(speech, 'say');
  say.mockClear();
  let recordings = '';
  const seen: string[] = [];
  while (screen.queryByTestId('answer') !== null) { if (screen.queryByTestId('recording') !== null) recordings += panel.text(); seen.push(...['last-four', 'last-one'].filter((id) => screen.queryByTestId(id) !== null)); panel.tap('answer'); }
  expect(seen).toEqual(chairs);
  // One recording, from its first page to its last, and every word of it.
  expect(recordings.match(/1 of \d/g)).toEqual(['1 of 6']);
  expect(recordings).toContain('6 of 6');
  const { heard, after } = taleWords().RECORDINGS[7], said = say.mock.calls.flat(2), { TALE_ENDINGS, voicesIn, voicesOn } = taleWords();
  expect(new Set(said).size).toBe(said.length);
  expect(said).toEqual(expect.arrayContaining([...voicesOn({ heard }), ...voicesIn([TALE_ENDINGS[where === '-open' ? 'choice' : 'force'].lastCall])]));
  for (const each of heard) expect(recordings).toContain('noise' in each ? each.noise : each.text);
  expect(recordings).toContain(after);
  expect(screen.getByTestId('last').textContent).toBe(last);
  panel.tap('close-story');
  expect(session.state.harbour.phase).toBe('over');
  // It stays down until the next screen is there.
  expect(screen.getByTestId('close-story').className).toContain('pressed');
});

it.each(['-open', '-over'] as const)('the last scene goes on where it was when the game is opened again in the middle of it: %s', async (where) => {
  let session = await at(where, ALL);
  const heard: string[] = [], whole: string[] = [], first = show(session);
  while (screen.queryByTestId('says') !== null || screen.queryByTestId('recording') !== null) { whole.push(first.text()); first.tap('answer'); }
  cleanup();
  session = await at(where, ALL);
  for (let taps = 0; taps < whole.length; taps += 1) {
    const panel = show(session), told = (): string => JSON.stringify(session.told), before = told();
    heard.push(panel.text());
    // What is said to an answer belongs to its step.
    do panel.tap('answer'); while (told() === before && screen.queryByTestId('last') === null);
    cleanup();
    session = new Session(session.state, session.heard, true);
    show(session);
    const over = screen.queryByTestId('last') !== null;
    cleanup();
    if (over) break;
  }
  expect(heard.filter((text) => /\d of 6/.test(text))).toHaveLength(6);
  expect(new Set(heard).size).toBe(heard.length);
  expect(whole.filter((text) => heard.includes(text))).toEqual(heard);
  show(session);
  expect(screen.getByTestId('last')).toBeDefined();
});

it('the card on the map leads to the gate once we lie there, and offers no flight', async () => {
  const session = await at('-gate', ALL), rock = session.state.belt.map.find(({ look }) => look === 'map-harbour')?.id ?? -1;
  session.open('scan');
  render(<HarbourCard session={session} rock={rock} close={() => undefined} />);
  expect(screen.queryByTestId('move')).toBeNull();
  fireEvent.click(screen.getByText('To the gate'));
  expect(session.view).toBe('dock');
});

it('says at the gate why we are there again, and promises only what is so', async () => {
  const session = await at('-gate'), { harbour } = session.state, Top = dockView.Top ?? (() => null), said = (): string => { const { unmount } = render(<Top session={session} />), { textContent } = screen.getByRole('status'); unmount(); return textContent; };
  expect(said()).toBe('At the harbour gate');
  Object.assign(harbour, { tries: 1, cutOff: true });
  expect(said()).toBe('He cut the call. Ring him again.');
  harbour.streets[0] = 'open';
  expect(said()).toBe('He cut the call. The deck that opened stays open. Ring him again.');
  harbour.streets[1] = 'open';
  expect(said()).toBe('He cut the call. The decks that opened stay open. Ring him again.');
  harbour.cutOff = false;
  expect(said()).toMatch(/^We are at the gate again/);
});

it('keeps on holding while an arrow steers', async () => {
  const session = await at(''), { push } = session.state.harbour;
  if (push === undefined) throw new Error('There is nothing to push');
  session.setSpeed(1);
  show(session);
  const button = screen.getByTestId('hold');
  fireEvent.keyDown(button, { key: ' ' });
  fireEvent.keyDown(button, { key: 'ArrowLeft' });
  fireEvent.keyUp(button, { key: 'ArrowLeft' });
  expect(push.on).toBe(true);
  fireEvent.keyUp(button, { key: ' ' });
  expect(push.on).toBe(false);
});
