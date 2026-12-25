import { describe, expect, it } from 'vitest';
import { CONTRACT_STORY } from '../story/contracts';
import { FINDS } from '../story/finds';
import { addColony, siteOf } from '@game/belt';
import { hasBerth } from '@game/fleet';
import { newGame } from '@game/newGame';
import { newColony, type GameState } from '@game/state';
import { apply } from '@game/step';
import { Session } from './Session';
import { useless } from './story/call';

/** Everything that people say in the contracts by themselves. */
const ALL = Object.values(CONTRACT_STORY).flatMap(({ opening, mid }) => [...opening, ...mid].map(({ id }) => id));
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
  const state = newGame('3a', 3), session = new Session(state, HEARD, true, { truth: 'vote', path: [], before: null }), heard = new Set<string>(), { credits } = state;
  for (let n = 0; n < 4; n += 1) {
    state.finds.open = null;
    session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
    session.call = null;
    const next = new Session(state, HEARD, true, { truth: 'vote', path: [], before: null });
    heard.add(next.call?.lines[0] ?? '');
    next.answer();
    expect(state.finds.hinting).toBe(false);
  }
  expect(heard.size).toBe(4);
  session.send({ type: 'effect', rock: 0, effect: { plateHint: true } });
  expect(state.credits).toBe(credits + 40);
});

describe('a find that sells a ship', () => {
  const sales = FINDS.flatMap(({ id, choices }) => choices.flatMap(({ text, effects }, n) => effects.flatMap((effect) => ('ship' in effect ? [{ id, text, n, hull: effect.ship }] : []))));
  const opened = (contract: '3a' | '5a' | '5b', id: string, full = false): Session => {
    const state = newGame(contract, 3);
    state.credits = 5000;
    while (full && hasBerth(state)) apply(state, { type: 'effect', rock: 0, effect: { ship: 'scout' } });
    state.finds.open = { id, rock: 3 };
    return new Session(state, ALL, true);
  };
  it('brings it where there is a dock, and cannot be taken up when every berth is taken', () => {
    expect(sales.length).toBeGreaterThan(3);
    for (const { id, text, hull } of sales) for (const full of [false, true]) {
      const session = opened('5a', id, full), { state, call } = session, before = state.fleet.ships.length, reply = call?.replies.find((other) => other.text === text);
      if (call === null || reply === undefined) throw new Error(`Nobody offers ${id}`);
      expect(session.canGive(reply), id).toBe(!full);
      expect(useless(state, reply)).toBe(full ? 'Every berth is taken.' : null);
      // There is always something else to say.
      expect(call.replies.some((other) => session.canGive(other)), id).toBe(true);
      session.answer(reply);
      expect(state.fleet.ships.length - before, id).toBe(full ? 0 : 1);
      if (!full) expect(state.fleet.ships.at(-1)?.hull).toBe(hull);
    }
  });
  it.each(['3a', '5b'] as const)('leaves it out where nobody could see it, and still knows which answer was given: %s', (contract) => {
    for (const { id, text } of sales) {
      const { call } = opened(contract, id), choices = FINDS.find((find) => find.id === id)?.choices ?? [];
      expect(call?.replies.map((reply) => reply.text), id).not.toContain(text);
      expect(call?.replies.length, id).toBeGreaterThan(0);
      for (const reply of call?.replies ?? []) expect(reply.then.at(-1), id).toEqual({ type: 'found', choice: choices.findIndex((choice) => choice.text === reply.text) });
    }
  });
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

it.each([
  ['a call', (session: Session) => { const wave = session.call; if (wave === null) throw new Error('Nobody rings'); return () => { while (session.call !== null) session.answer(); }; }],
  ['the menu', (session: Session) => { while (session.call !== null) session.answer(); session.setMenu(true); return () => { session.setMenu(false); }; }],
  ['the money sheet', (session: Session) => { while (session.call !== null) session.answer(); session.setMoney(true); return () => { session.setMoney(false); }; }],
] as const)('keeps a note until it could be read when %s lies over the game', (_, cover) => {
  const session = new Session(newGame('1', 3), [], true), uncover = cover(session);
  session.say('Somebody has left the kettle on.');
  for (let n = 0; n < 100; n += 1) session.advance(0.1);
  expect([session.covered, session.note]).toEqual([true, 'Somebody has left the kettle on.']);
  uncover();
  session.advance(3);
  expect([session.covered, session.note]).toEqual([false, 'Somebody has left the kettle on.']);
  session.advance(0.3);
  expect(session.note).toBe('');
});
