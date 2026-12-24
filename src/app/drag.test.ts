import { beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { newProfile } from '@progress/profile';
import { Game } from './Game';

vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
/** A picture on which a finger is always over Anvil. */
const scene = { rockAt: () => 0, events: () => undefined, draw: () => undefined };
vi.mock('@render/Stage', () => ({
  Stage: { create: () => Promise.resolve({ scene, flight: null, shown: 'map', show: () => undefined, onFrame: () => undefined, onGraphics: () => undefined, leave: () => undefined }) },
}));

let game: Game;
beforeEach(async () => {
  const profile = { ...newProfile(3), flown: true, contract: '3a' as const, heard: ['3a-hello', '3a-scout'], run: newGame('3a', 3) };
  game = new Game({ read: () => JSON.stringify(profile), write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); });
  game.play();
  game.session?.open('scan');
  game.press(1, { x: 100, y: 100 });
  game.move(1, { x: 160, y: 160 });
  expect(game.session?.looks.map.pull).not.toBeNull();
});

it('lets go of the line when a call comes in the middle of a drag', () => {
  const { session } = game;
  if (session === null) throw new Error('No session');
  session.state.finds.open = { id: 'ferry', rock: 3 };
  session.setSpeed(1);
  session.advance(0.1);
  expect(session.call).not.toBeNull();
  expect(session.looks.map.pull).toBeNull();
  // The rest of that drag is over too, also when the call has been answered by then.
  session.answer(session.call?.replies.at(-1));
  game.move(1, { x: 200, y: 200 });
  game.lift(1, { x: 200, y: 200 });
  expect(session.looks.map).toEqual({ rock: null, from: null, pull: null });
});
it('lets go of the line when the menu opens', () => {
  game.session?.setMenu(true);
  expect(game.session?.looks.map.pull).toBeNull();
});
