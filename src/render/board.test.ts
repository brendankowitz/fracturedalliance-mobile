import { Container, Texture, type Application } from 'pixi.js';
import { expect, it } from 'vitest';
import { step } from '@game/step';
import { newWarship } from '@game/hulls';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { NEW_TALE } from '@game/tale';
import { ALTITUDE, inPicture } from '@game/raid';
import { newBuilding, type Colony } from '@game/state';
import { ground } from '@game/board';
import { BUILD_TICKS, DAY } from '@game/content';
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

it('takes a tap on the cloth of a flag for the building it stands at, and not for the one behind', () => {
  const state = newGame('2', 4, undefined, 'quick'), [anvil] = state.rocks, board = new Board({ screen: { width: 390, height: 844 }, stage: new Container() } as unknown as Application, ART);
  const draw = (): void => { board.draw(state, 0, { kind: null, cell: null }, 0, 0.016); };
  // One in the middle, and another on the square behind it.
  const [front, back] = [21, 20].map((cell) => anvil.buildings.find((b) => b.cell === cell) ?? newBuilding(state.nextId + cell, 'vault', cell, BUILD_TICKS));
  if (front === undefined || back === undefined) throw new Error('Nothing stands');
  anvil.buildings = [back, front];
  draw();
  const here = board.place({ x: 0, y: 0 }), scale = board.place({ x: 1, y: 0 }).x - here.x, at = ground(front.cell);
  const tap = (x: number, y: number, open: readonly number[] = []): unknown => board.tap((at.x + x - here.x) / scale, (at.y + y - here.y) / scale, anvil, null, open);
  expect(tap(0, 0)).toEqual({ type: 'cell', cell: front.cell });
  expect(tap(-8, -36)).toEqual({ type: 'cell', cell: back.cell });
  state.crisis.marks = [{ id: front.id, glued: false, due: DAY, left: DAY }];
  draw();
  expect(tap(-8, -36)).toEqual({ type: 'cell', cell: front.cell });
  // With something in hand that can stand on the square behind, that is what the finger means.
  expect(tap(-8, -36, [back.cell])).toEqual({ type: 'cell', cell: back.cell });
  expect(tap(-8, -36, [front.cell + 1])).toEqual({ type: 'cell', cell: front.cell });
  expect(tap(-8, -60)).not.toEqual({ type: 'cell', cell: front.cell });
  state.crisis.marks = [];
  draw();
  expect(tap(-8, -36)).toEqual({ type: 'cell', cell: back.cell });
});

/** Every picture that can be seen, for whoever looks for one of them. */
const seen = (view: Container): Container[] => (view.visible && view.alpha > 0 ? [view, ...view.children.flatMap(seen)] : []);
const wearing = (view: Container, tint: number): number => seen(view).filter((each) => 'tint' in each && each.tint === tint).length;

it('keeps the light of the halls away from the title', () => {
  const state = newGame('1', 4, { ...PLAIN, tale: NEW_TALE }), stage = new Container(), board = new Board({ screen: { width: 390, height: 844 }, stage } as unknown as Application, ART);
  state.tick = 60 * DAY;
  board.draw(state, 0, { kind: null, cell: null, title: { hauler: null, wide: false, dusk: 0, passers: [] } }, 0, 0.016);
  expect(wearing(stage, 0xffc988)).toBe(0);
  board.draw(state, 0, { kind: null, cell: null }, 0, 0.016);
  expect(wearing(stage, 0xffc988)).toBeGreaterThan(0);
});

it('has no hauler at the dock while the last visitor of contract 2 leaves', () => {
  const docking = new Texture({ source: Texture.WHITE.source }), art: Art = { ...ART, turning: (name) => (name === 'docking' ? Array<Texture>(40).fill(docking) : []) };
  const state = newGame('2', 4, { ...PLAIN, tale: NEW_TALE }), stage = new Container(), board = new Board({ screen: { width: 390, height: 844 }, stage } as unknown as Application, art);
  state.tick = 10 * DAY;
  const haulers = (parting?: number): number => { for (let n = 0; n < 60; n += 1) board.draw(state, 0, { kind: null, cell: null, ...(parting === undefined ? {} : { parting }) }, 0, 0.016); return seen(stage).filter((each) => 'texture' in each && each.texture === docking).length; };
  expect(haulers()).toBe(1);
  expect(haulers(0)).toBe(0);
});

it('fetches the ships that leave the court only for whoever sees the court', () => {
  const asked: string[] = [], art: Art = { ...ART, turning: (name) => { asked.push(name); return []; } };
  const draw = (state: ReturnType<typeof newGame>, rock: number): void => { new Board({ screen: { width: 390, height: 844 }, stage: new Container() } as unknown as Application, art).draw(state, rock, { kind: null, cell: null }, 0, 0.016); };
  const old = newGame('5a', 4), tale = newGame('5a', 4, { ...PLAIN, tale: NEW_TALE });
  for (const { rock } of old.rocks) draw(old, rock);
  draw(tale, 0);
  expect(asked).not.toContain('freighter');
  draw(tale, tale.storm.rock ?? NaN);
  expect(asked).toContain('freighter');
});
