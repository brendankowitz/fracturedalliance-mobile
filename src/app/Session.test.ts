import { expect, it } from 'vitest';
import { FINDS } from '../story/finds';
import { newGame } from '@game/newGame';
import { Session } from './Session';

const HEARD = ['3a-hello', '3a-scout'];

it('never leaves a poor player without an answer to a find', () => {
  for (const { id } of FINDS) {
    const state = newGame('3a', 3);
    state.credits = 0;
    state.belt.map.forEach((rock) => { rock.find = false; });
    state.finds.open = { id, rock: 3 };
    const session = new Session(state, HEARD, true), reply = session.call?.replies.find((other) => session.canGive(other));
    expect(session.call?.scene?.title, id).toBeTruthy();
    expect(reply, id).toBeDefined();
    session.answer(reply);
    expect(state.finds.open, id).toBeNull();
  }
});

it('reads out each hint of the truth of this charter once, and pays for any after the fourth', () => {
  const state = newGame('3a', 3), session = new Session(state, HEARD, true, 'vote'), heard = new Set<string>(), { credits } = state;
  for (let n = 0; n < 4; n += 1) {
    state.finds.open = null;
    session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
    session.call = null;
    const next = new Session(state, HEARD, true, 'vote');
    heard.add(next.call?.lines[0] ?? '');
    next.answer();
    expect(state.finds.hinting).toBe(false);
  }
  expect(heard.size).toBe(4);
  session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
  expect(state.credits).toBe(credits + 40);
});
