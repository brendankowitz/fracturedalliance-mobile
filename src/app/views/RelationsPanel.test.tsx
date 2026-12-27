import { fireEvent, render } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState, Rival } from '@game/state';
import { apply } from '@game/step';
import { NEW_TALE } from '@game/tale';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { RelationsPanel } from './RelationsPanel';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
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
