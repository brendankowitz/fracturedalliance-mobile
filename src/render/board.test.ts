import { Container, Texture, type Application } from 'pixi.js';
import { expect, it } from 'vitest';
import { step } from '@game/step';
import { newWarship } from '@game/hulls';
import { newGame } from '@game/newGame';
import { ALTITUDE, inPicture } from '@game/raid';
import type { Colony } from '@game/state';
import type { Art } from './art';
import { Board } from './Board';

const ART: Art = {
  still: () => Texture.WHITE, turning: () => [], strip: () => [], later: () => new Promise(() => undefined),
  boom: [], flame: [], glow: Texture.WHITE, ring: Texture.WHITE, bubble: Texture.WHITE,
};
/** The colour of the ring round whatever is marked. */
const RING = 0xffc060;
const rings = (view: Container): number => (view.visible && 'tint' in view && view.tint === RING ? 1 : 0) + view.children.reduce((sum, child) => sum + (view.visible ? rings(child) : 0), 0);

it('marks whoever we fight, over our own rock and over somebody else\'s, and never a ship of ours', () => {
  const state = newGame('5a', 4), stage = new Container(), board = new Board({ screen: { width: 390, height: 844 }, stage } as unknown as Application, ART);
  const other = state.rocks.find(({ owner }) => owner !== 'us');
  if (other === undefined) throw new Error('Nobody lives there');
  for (const colony of [state.rocks[0], other]) {
    const ours = newWarship(state, 'us', 'fighter', { x: -80, y: -120, heading: 0 }), foe = newWarship(state, 'kryll', 'raider', { x: 80, y: -120, heading: 0 });
    colony.ships = [ours, foe];
    const draw = (): void => { board.draw(state, colony.rock, { kind: null, cell: null }, 0, 0.016); };
    draw();
    const here = board.place({ x: 0, y: 0 }), next = board.place({ x: 1, y: 0 }), scale = next.x - here.x;
    const tap = (ship: typeof foe, over: Colony, aside = 0, closer: number | null = null): unknown => { const p = inPicture(ship, ALTITUDE); return board.tap((p.x + aside - here.x) / scale, (p.y - here.y) / scale, over, closer); };
    expect(tap(foe, colony)).toEqual({ type: 'ship', ship: foe.id });
    // Fifty beside it is past a raider, and still a wing of the closing ship.
    expect(tap(foe, colony, 50)).not.toMatchObject({ type: 'ship' });
    expect(tap(foe, colony, 50, foe.id)).toEqual({ type: 'ship', ship: foe.id });
    expect(tap(ours, colony)).not.toMatchObject({ type: 'ship' });
    expect(rings(stage)).toBe(0);
    colony.focus = foe.id;
    draw();
    expect(rings(stage)).toBe(4);
  }
});

it('lets the dust of the great tide stream while the game goes on, and stops it with the game', () => {
  const state = newGame('2', 4, undefined, 'quick'), stage = new Container(), board = new Board({ screen: { width: 390, height: 844 }, stage } as unknown as Application, ART);
  Object.assign(state.crisis, { now: 'tide', due: 0 });
  const stones = (): number[] => (stage.children[1]?.children ?? []).slice(1).map(({ x }) => Math.round(x * 100)), draw = (part: number): number[] => { board.draw(state, 0, { kind: null, cell: null }, part, 0.03); return stones(); };
  draw(0);
  const before = draw(0.5);
  expect(draw(0.5)).toEqual(before);
  step(state);
  expect(draw(0.5)).not.toEqual(before);
});
