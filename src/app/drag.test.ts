import { beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { newProfile } from '@progress/profile';
import { Game } from './Game';

vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
/** A picture on which a finger is always over Anvil. */
const over: { rock: number; shown: string; frame: (seconds: number) => void } = { rock: 0, shown: 'map', frame: () => undefined };
const scene = { rockAt: () => { if (over.shown !== 'map') throw new Error('Not the map'); return over.rock; }, events: () => undefined, draw: () => undefined };
vi.mock('@render/Stage', () => ({
  Stage: { create: () => Promise.resolve({ scene, flight: null, finale: null, get shown() { return over.shown; }, show: (name: string) => { over.shown = name; }, onFrame: (frame: (seconds: number) => void) => { over.frame = frame; }, onGraphics: () => undefined, hurry: () => undefined, leave: () => undefined, warm: () => undefined }) },
}));

let game: Game;
beforeEach(async () => {
  over.rock = 0;
  const profile = { ...newProfile(3), flown: true, contract: '3a' as const, heard: ['3a-hello', '3a-scout'], run: newGame('3a', 3) };
  game = new Game({ read: () => JSON.stringify(profile), write: () => undefined });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  game.play();
  game.session?.open('scan');
  over.frame(0.016);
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
  expect(session.looks.map).toEqual({ rock: null, from: null, pull: null, spot: null });
});
it('lets go of the line when the menu opens', () => {
  game.session?.setMenu(true);
  expect(game.session?.looks.map.pull).toBeNull();
});
it('goes on with the first finger, whatever a second one does', () => {
  const { session } = game;
  game.press(2, { x: 300, y: 300 });
  game.move(2, { x: 340, y: 340 });
  game.lift(2, { x: 340, y: 340 });
  expect(session?.looks.map.pull?.finger).toEqual({ x: 160, y: 160 });
  game.move(1, { x: 180, y: 180 });
  expect(session?.looks.map.pull?.finger).toEqual({ x: 180, y: 180 });
  game.cancel(1, { x: 180, y: 180 });
  expect(session?.looks.map.pull).toBeNull();
});
it('lets go of the line when the same finger comes down again without having been lifted, on the picture or on a button', () => {
  game.press(1, { x: 300, y: 300 });
  expect(game.session?.looks.map.pull).toBeNull();
  game.move(1, { x: 360, y: 360 });
  expect(game.session?.looks.map.pull).not.toBeNull();
  window.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 1 }));
  expect(game.session?.looks.map.pull).toBeNull();
});
it('lets go of the line when the game is put aside, or another view is opened', () => {
  game.hold();
  expect(game.session?.looks.map.pull).toBeNull();
  game.press(1, { x: 100, y: 100 });
  game.move(1, { x: 160, y: 160 });
  game.session?.open('rock');
  game.move(1, { x: 200, y: 200 });
  game.session?.open('scan');
  game.move(1, { x: 220, y: 220 });
  expect(game.session?.looks.map.pull).toBeNull();
});
it('starts a line where the finger went down, however the map moves under it', () => {
  game.cancel(1, { x: 0, y: 0 });
  game.press(1, { x: 100, y: 100 });
  // The rock slides away from under the finger, as it does when a card closes.
  over.rock = 4;
  game.move(1, { x: 160, y: 160 });
  expect(game.session?.looks.map.pull?.from).toBe(0);
});
it('sends to the rock that the line last said, and says another when the map moves under a still finger', () => {
  const { session } = game;
  if (session === null) throw new Error('No session');
  session.state.belt.mines = [];
  const [one = 0, other = 0] = session.state.belt.map.filter(({ seen }) => !seen).map(({ id }) => id);
  over.rock = one;
  over.frame(0.016);
  expect(session.looks.map.pull?.to).toBe(one);
  // It moves once more after the last picture, and just before the finger is lifted.
  over.rock = other;
  game.lift(1, { x: 160, y: 160 });
  expect(session.state.belt.journeys.map(({ to }) => to)).toEqual([one]);
});
it('takes a finger that comes down before the new picture is up for no harm', () => {
  const { session } = game;
  game.cancel(1, { x: 0, y: 0 });
  session?.open('rock');
  over.frame(0.016);
  session?.open('scan');
  expect(() => { game.press(1, { x: 100, y: 100 }); game.lift(1, { x: 100, y: 100 }); }).not.toThrow();
});
