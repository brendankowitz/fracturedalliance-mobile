import { fireEvent, render } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { homeOf } from '@game/relations';
import { createRng } from '@game/rng';
import { PLAIN } from '@game/rules';
import type { GameState, Rival } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE } from '@game/tale';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { relationsTells } from '../tells/relations';
import { commsView } from './CommsView';
import { RelationsPanel } from './RelationsPanel';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name, seamArt: (ore: string) => ore }));
beforeAll(loadTale);
const war = (change: (state: GameState) => void = () => undefined): GameState => {
  const state = newGame('6', 3);
  apply(state, { type: 'side', ally: 'grund' });
  state.rocks[0].stores.ember = 20;
  Object.assign(state.relations.trust, { hollum: 3, grund: 3 });
  change(state);
  return state;
};
/** What an offer says once it has been tapped, before anything is given. */
function asked(state: GameState, who: Rival, offer: string): string {
  const { getByText, unmount } = render(<RelationsPanel session={new Session(state, [], true)} talking={{ who, about: 'all' }} talk={() => undefined} />);
  const button = getByText(offer).closest('button');
  if (button === null) throw new Error(`No ${offer}`);
  fireEvent.click(button);
  const said = button.textContent;
  unmount();
  return said;
}

it('says of a deal in a war both what a miss costs, and what keeping it does', () => {
  const said = asked(war(({ relations }) => { relations.truce.hollum = 0; }), 'hollum', 'Standing deal');
  expect(said).toContain('A miss costs 1 trust');
  expect(said).toContain('with the Elder');
});
it('promises for a gift what it will really bring', () => {
  expect(asked(war(), 'hollum', 'Send a gift')).toMatch(/\+1 trust, −1 with the Elder$/);
  expect(asked(war(({ relations }) => { relations.trust.grund = 0; }), 'hollum', 'Send a gift')).toMatch(/\+1 trust$/);
  const angry = asked(war(({ relations }) => { relations.grudge.hollum = 1; }), 'hollum', 'Send a gift');
  expect(angry).not.toContain('+1 trust');
  expect(angry).toContain('grudge');
  // Nothing is won, so nothing is lost with the other one either.
  expect(angry).not.toContain('the Elder');
});
it('wants no presents and no papers from a friend, who takes a standing deal without a truce', () => {
  const state = newGame('7', 3, { ...PLAIN, tale: { ...NEW_TALE, vex: 'asked', elder: 'pushed' } });
  expect(asked(state, 'kryll', 'Standing deal')).toMatch(/after two misses in a row$/);
  expect(apply(state, { type: 'deal', who: 'kryll' })).toContainEqual({ type: 'dealSigned', who: 'kryll' });
  expect(() => asked(state, 'kryll', 'Send a gift')).toThrow();
  expect(() => asked(state, 'kryll', 'Sign a truce')).toThrow();
  // Nobody is there to make a deal with.
  expect(() => asked(state, 'grund', 'Standing deal')).toThrow();
});
it('has nobody on the line at the court from the storm on, whatever Vex said last, and gives no presents there', () => {
  const state = newGame('5a', 3, { ...PLAIN, tale: NEW_TALE }), session = new Session(state, [], true);
  const read = (talking: { who: Rival; about: 'all' } | null): string => { const { container, unmount } = render(<RelationsPanel session={session} talking={talking} talk={() => undefined} />), words = container.textContent; unmount(); return words; };
  state.relations.said.kryll = { about: 'gift', line: 0 };
  expect(read({ who: 'kryll', about: 'all' })).toContain('Send a gift');
  state.storm.phase = 'choice';
  expect(apply(state, { type: 'stormCourt' })).toContainEqual({ type: 'courtStormed' });
  for (const [phase, words] of [['guard', 'The court has blown its whistle. Nobody answers.'], ['open', 'The court is empty. Nobody answers.']] as const) {
    state.storm.phase = phase;
    expect(read(null)).toContain(`Magistrate Vex${words}Gone`);
    const talk = read({ who: 'kryll', about: 'all' });
    expect(talk).toContain(words);
    expect(talk).not.toContain('Send a gift');
  }
});
it('shows both orders of one buyer, the big one first, and each button loads its own', () => {
  const state = newGame('6', 3, { ...PLAIN, tale: { ...NEW_TALE, vex: 'asked' } }), order = { who: 'grund', sent: 0, unpaid: 0, pay: 90, passed: false } as const, [{ stores }] = state.rocks;
  state.orders.open = [{ ...order, id: 1000, ore: 'verdite', crates: 7, due: 9 * DAY, small: true }, { ...order, id: 0, ore: 'greyline', crates: 25, due: 30 * DAY }];
  Object.assign(stores, { greyline: 40, verdite: 0 });
  const session = new Session(state, [], true), sent = (): number[] => state.orders.open.map((each) => each.sent);
  for (const talking of [null, { who: 'grund', about: 'all' }] as const) {
    Object.assign(stores, { greyline: 40, verdite: 0 });
    for (const each of state.orders.open) each.sent = 0;
    const { getAllByRole, rerender, unmount } = render(<RelationsPanel session={session} talking={talking} talk={() => undefined} />), loads = (): HTMLElement[] => getAllByRole('button', { name: /^Load/ });
    expect(loads().map((button) => button.getAttribute('aria-label'))).toEqual(['Load Greyline for the Elder', talking === null ? 'Load Verdite for the Elder. No verdite' : 'Load Verdite for the Elder. No verdite in store']);
    fireEvent.click(loads()[0] as HTMLElement, { detail: 0 });
    expect(sent()).toEqual([0, 1]);
    stores.verdite = 3;
    rerender(<RelationsPanel session={session} talking={talking} talk={() => undefined} />);
    fireEvent.click(loads()[1] as HTMLElement, { detail: 0 });
    expect(sent()).toEqual([1, 1]);
    unmount();
  }
});
it('shows a dark screen without a button for whoever does not answer, and the others as ever', () => {
  const state = newGame('7', 3, { ...PLAIN, tale: { ...NEW_TALE, vex: 'stormed', elder: 'asked' } }), session = new Session(state, [], true);
  const list = render(<RelationsPanel session={session} talking={null} talk={() => undefined} />);
  for (const [who, there] of [['kryll', false], ['hollum', true], ['grund', true]] as const) {
    const card = list.getByTestId(`rival-${who}`);
    expect(card.querySelectorAll('button').length > 0).toBe(there);
    expect(card.querySelector('.figure') !== null).toBe(there);
    expect(card.querySelector('.unlit') !== null).toBe(!there);
  }
  list.unmount();
  const { container } = render(<RelationsPanel session={session} talking={{ who: 'kryll', about: 'all' }} talk={() => undefined} />);
  expect(container.querySelector('.figure')).toBeNull();
  expect(container.querySelector('.unlit')).not.toBeNull();
});
it('does not ring in a save where a call waits of somebody who is gone, and still does for everybody else', () => {
  const stormed = newGame('5a', 3, { ...PLAIN, tale: NEW_TALE }), pushed = newGame('7', 3, { ...PLAIN, tale: { ...NEW_TALE, vex: 'asked', elder: 'pushed' } });
  Object.assign(stormed.storm, { phase: 'guard', how: 'stormed' });
  for (const [state, gone, there] of [[stormed, 'kryll', 'hollum'], [pushed, 'grund', 'kryll']] as const) {
    const session = new Session(state, [], true), rings = (): readonly unknown[] => [commsView.rings?.(session), relationsTells.calm?.(state, state.rocks[0])];
    state.relations.calls = [{ id: 1, who: gone, about: 'agentCaught', line: 0 }];
    expect(rings()).toEqual([false, null]);
    state.relations.calls.push({ id: 2, who: there, about: 'agentCaught', line: 0 });
    expect(rings()).toEqual([true, expect.stringContaining('is calling')]);
  }
});
it('has an agent come back from whoever is gone with nothing done, and says so whatever the task was', () => {
  for (const task of ['look', 'meddle', 'frame'] as const) for (const gone of [false, true]) {
    const state = newGame('5a', 3, { ...PLAIN, tale: NEW_TALE }), { relations } = state, home = homeOf(state, 'kryll');
    state.credits = 5000;
    // Nobody is caught by whoever is gone, and the others must not catch this one either.
    state.rng = Array.from({ length: 99 }, (_, n) => n).find((n) => createRng(n).next() > 0.9) ?? 0;
    state.belt.journeys = [{ id: 900, kind: 'agent', side: 'us', from: 0, to: home?.rock ?? 0, left: 0, due: 1, load: { task } }];
    if (gone) Object.assign(state.storm, { phase: 'guard', how: 'stormed' });
    const done = step(state).find((event) => event.type === 'agentDone');
    if (done?.type !== 'agentDone') throw new Error('No agent came back');
    const says = relationsTells.notes?.agentDone?.(done, state), sleeps = home?.buildings.some((b) => b.restUntil > state.tick) === true;
    expect(says === 'Our agent is back. There was nobody left to work on.', task).toBe(gone);
    expect([relations.known.includes('kryll'), sleeps, relations.blame !== null], task).toEqual([!gone && task === 'look', !gone && task === 'meddle', !gone && task === 'frame']);
  }
});
