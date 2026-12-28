import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { flightPlan } from '@game/move';
import type { GameState } from '@game/state';
import { ready } from '../../../tests/balance/rammer';
import { Session } from '../Session';
import { MoveCard, RamWords } from './moving';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
const card = (state: GameState, y: number): string => {
  const { unmount } = render(<MoveCard session={new Session(state, [], true)} spot={{ x: 20, y, beside: null }} back={() => undefined} gone={() => undefined} />), text = screen.getByTestId('card').textContent;
  unmount();
  return text;
};

it('says how many haulers a flight misses', () => {
  const state = ready(3, { strength: 4, engines: 1 }), [anvil] = state.belt.map;
  if (anvil === undefined) throw new Error('No map');
  state.belt.map = [anvil];
  state.rocks[0].stores.ember = 90;
  anvil.x = 20;
  anvil.y = 130;
  const missed = [122, 90, 20].map((y) => flightPlan(state, { x: 20, y }, null).missed);
  expect(missed).toEqual([0, 1, 2]);
  expect(card(state, 122)).toContain('The hauler finds us');
  expect(card(state, 90)).toContain('We miss the next hauler.');
  expect(card(state, 20)).toContain('We miss the next 2 haulers.');
  state.plans.coming = [{ kind: 'turret', after: null }];
  expect(card(state, 122)).toContain('The hauler finds us');
  expect(card(state, 90)).toContain('We miss the next hauler, and the plans. The one after brings them.');
});

it('asks again when another place is picked after the first tap', () => {
  const state = ready(3, { strength: 4, engines: 1 }), session = new Session(state, [], true), to = (y: number): ReactElement => <MoveCard session={session} spot={{ x: 20, y, beside: null }} back={() => undefined} gone={() => undefined} />;
  const { rerender } = render(to(122)), fly = (): string | null => screen.getByTestId('fly').textContent;
  state.rocks[0].stores.ember = 90;
  rerender(to(122));
  fireEvent.click(screen.getByTestId('fly'));
  expect(fly()).toMatch(/^Really/);
  rerender(to(90));
  expect(fly()).toBe('Light the engines');
});

it('says before the second tap what ramming somebody does to all their trust', () => {
  const state = ready(3, { strength: 4, engines: 1 }), rock = state.rocks[1]?.rock ?? 0, words = (): string => render(<div>{RamWords({ state, rock })}</div>).container.textContent;
  Object.assign(state.relations.trust, { grund: 2, hollum: 4, kryll: 1 });
  expect(words()).toContain('Trust: the Elder 0 and a grudge, Odo −1.');
  state.relations.truce.grund = 0;
  expect(words()).toContain('Truce over. Trust: the Elder 0 and a grudge, Vex −1, Odo −2.');
  Object.assign(state.relations, { trust: { grund: 0, hollum: 0, kryll: 0 }, truce: { grund: null, hollum: null, kryll: null } });
  expect(words()).toMatch(/Trust: the Elder 0 and a grudge\.$/);
  Object.assign(state.relations, { trust: { grund: 4, hollum: 4, kryll: 4 }, truce: { grund: 0, hollum: null, kryll: null }, blame: { who: 'grund', on: 'kryll', until: null } });
  expect(words()).toMatch(/Vex gets the blame, so it costs no trust\.$/);
  // Reading the card starts nothing.
  expect(state.relations.blame?.until).toBeNull();
});
