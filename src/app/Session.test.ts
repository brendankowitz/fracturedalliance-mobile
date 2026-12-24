import { expect, it } from 'vitest';
import { CONTRACT_STORY } from '../story/contracts';
import { FINDS } from '../story/finds';
import { hasBerth } from '@game/fleet';
import { newGame } from '@game/newGame';
import { launch } from '@game/raid';
import { apply, step } from '@game/step';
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

it('brings every ship that a find sells, and will not sell one when every berth is taken', () => {
  for (const { id, choices } of FINDS) for (const { text, effects } of choices.filter((choice) => choice.effects.some((effect) => 'ship' in effect))) {
    for (const contract of ['3a', '5a'] as const) for (const full of [false, true]) {
      const state = newGame(contract, 3);
      state.credits = 5000;
      while (full && hasBerth(state)) apply(state, { type: 'effect', rock: 0, effect: { ship: 'scout' } });
      state.finds.open = { id, rock: 3 };
      const session = new Session(state, ALL, true), before = state.fleet.ships.length, call = session.call, reply = call?.replies.find((other) => other.text === text);
      if (call === null || reply === undefined) throw new Error(`Nobody offers ${id}`);
      expect(session.canGive(reply), id).toBe(!full);
      expect(useless(state, reply)).toBe(full ? 'Every berth is taken.' : null);
      // There is always something else to say.
      expect(call.replies.some((other) => session.canGive(other)), id).toBe(true);
      session.answer(reply);
      expect(state.fleet.ships.length - before, id).toBe(full ? 0 : 1);
      if (!full) expect(state.fleet.ships.at(-1)?.hull).toBe(effects.flatMap((effect) => ('ship' in effect ? [effect.ship] : []))[0]);
    }
  }
});
it('flies a ship that was bought in every raid until it is lost, though there is no dock to see it in', () => {
  const state = newGame('3a', 3), [anvil] = state.rocks;
  apply(state, { type: 'effect', rock: 0, effect: { ship: 'fighter' } });
  const [own] = state.fleet.ships, up = (): number => anvil.ships.filter(({ id }) => id === own?.id).length;
  for (let n = 0; n < 2; n += 1) launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
  expect(up()).toBe(1);
  anvil.ships = [];
  launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
  expect(up()).toBe(1);
  const ship = anvil.ships.find(({ id }) => id === own?.id);
  if (ship === undefined) throw new Error('No fighter');
  anvil.shots.push({ side: 'kryll', kind: 'ship', sky: true, damage: 99, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, target: ship.id, life: 1, age: 0 });
  step(state);
  expect(state.fleet.ships).toEqual([]);
});
