import { expect, it } from 'vitest';
import { FINDS } from '../story/finds';
import { addColony, siteOf } from '@game/belt';
import { newGame } from '@game/newGame';
import { newColony, type GameState } from '@game/state';
import { Session } from './Session';

const HEARD = ['3a-hello', '3a-scout', '3a-found'];

it('never leaves a poor player without an answer to a find', () => {
  for (const { id } of FINDS) for (const dark of [true, false]) {
    const state = newGame('3a', 3);
    state.credits = 0;
    if (!dark) state.belt.map.forEach((rock) => { rock.seen = true; });
    state.belt.map.forEach((rock) => { rock.find = false; });
    state.finds.open = { id, rock: 3 };
    const session = new Session(state, HEARD, true), reply = session.call?.replies.find((other) => session.canGive(other));
    expect(session.call?.scene?.title, id).toBeTruthy();
    expect(reply, id).toBeDefined();
    session.answer(reply);
    expect(state.finds.open, id).toBeNull();
  }
});

it('does not sell a better map to somebody who has seen every rock', () => {
  const state = newGame('3a', 3), rich = new Session(state, HEARD, true);
  state.tick = 16 * 180 + 40 * 180;
  const wave = new Session(state, HEARD, true).call, [share, back] = wave?.replies ?? [];
  if (share === undefined || back === undefined) throw new Error('Odo did not call');
  expect([wave?.id, rich.canGive(share)]).toEqual(['3a-wave', true]);
  state.belt.map.forEach((rock) => { rock.seen = true; });
  expect([rich.canGive(share), rich.canGive(back)]).toEqual([false, true]);
});

it('reads out each hint of the truth of this charter once, and pays for any after the fourth', () => {
  const state = newGame('3a', 3), session = new Session(state, HEARD, true, { truth: 'vote', path: [] }), heard = new Set<string>(), { credits } = state;
  for (let n = 0; n < 4; n += 1) {
    state.finds.open = null;
    session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
    session.call = null;
    const next = new Session(state, HEARD, true, { truth: 'vote', path: [] });
    heard.add(next.call?.lines[0] ?? '');
    next.answer();
    expect(state.finds.hinting).toBe(false);
  }
  expect(heard.size).toBe(4);
  session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
  expect(state.credits).toBe(credits + 40);
});

it('sells no ship that nobody can fly yet, and still leaves something to choose', () => {
  for (const { id, choices } of FINDS.filter((find) => find.choices.some(({ effects }) => effects.some((effect) => 'ship' in effect)))) {
    const state = newGame('3a', 3), able = choices.filter(({ effects }) => !effects.some((effect) => 'ship' in effect));
    state.credits = 5000;
    state.finds.open = { id, rock: 3 };
    expect(new Session(state, HEARD, true).call?.replies.filter(({ text }) => text !== 'Not today').map(({ text }) => text), id).toEqual(able.map(({ text }) => text));
    expect(able.length, id).toBeGreaterThan(0);
  }
});

it('puts down what it held over a rock that is lost, and does not take it to Anvil', () => {
  const state = newGame('3a', 3), session = new Session(state, [...HEARD, '3a-settled'], false), rock = state.belt.map.find(({ id, owner }) => id !== 0 && owner === null);
  if (rock === undefined) throw new Error('No free rock');
  addColony(state, newColony(rock.id, 'us', siteOf(state, rock), 4, state.nextId));
  state.nextId += 1;
  session.visit(rock.id);
  session.looks.board = { kind: 'mine', cell: null };
  state.rocks = state.rocks.filter((colony) => colony.rock !== rock.id) as GameState['rocks'];
  session.advance(0.1);
  expect([session.rock, session.looks.board]).toEqual([0, { kind: null, cell: null }]);
});
