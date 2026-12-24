import { expect, it, vi } from 'vitest';
import { Container, Texture, TextureSource } from 'pixi.js';
import type { GameState } from '@game/state';
import type { Art } from './art';
import type { Needed } from './needed';
import { Stage } from './Stage';

const made = vi.hoisted(() => ({ destroyed: 0, stage: null as unknown as Container, resize: (): void => undefined, screen: { width: 390, height: 844 }, load: (): Promise<unknown> => Promise.resolve({}) }));
vi.mock('pixi.js/unsafe-eval', () => ({}));
vi.mock('pixi.js', async (original) => {
  const pixi = await original<typeof import('pixi.js')>();
  return {
    ...pixi,
    Application: class {
      constructor() { made.stage = this.stage; }
      stage = new pixi.Container();
      screen = made.screen;
      renderer = { texture: { initSource: () => undefined }, on: (_: string, resized: () => void): void => { made.resize = resized; } };
      canvas = document.createElement('canvas');
      init = (): Promise<void> => Promise.resolve();
      destroy = (): void => { made.destroyed += 1; };
    },
  };
});
const needed = vi.hoisted(() => ({ list: [] as Needed[] }));
vi.mock('./needed', () => ({ neededFor: () => needed.list }));
vi.mock('./art', async (original) => ({ ...await original<typeof import('./art')>(), loadArt: () => made.load() }));
const ART = { still: () => Texture.WHITE, glow: Texture.WHITE, flame: [Texture.WHITE] } as unknown as Art;

it('lets go of the canvas when the art does not load', async () => {
  const host = document.createElement('div');
  made.load = () => Promise.reject(new Error('No signal'));
  await expect(Stage.create(host, () => undefined)).rejects.toThrow('No signal');
  expect(made.destroyed).toBe(1);
  expect(host.childElementCount).toBe(0);
});

const WAY = { war: true, condition: null, gates: [{ at: 4, x: 0 }], over: 9, passer: null } as const;
/** Where the sky and the world of a flight are, for the newest flight on a canvas. */
const layout = (stage: Container): unknown => stage.children.at(-1)?.children.map((c) => [c.x, c.y, c.scale.x, c.scale.y]);

it('fits the flight to a screen that changes under way, as if it had begun there', async () => {
  made.load = () => Promise.resolve(ART);
  const stage = await Stage.create(document.createElement('div'), () => undefined);
  stage.showFlight(WAY);
  const before = layout(made.stage);
  Object.assign(made.screen, { width: 430, height: 600 });
  made.resize();
  const after = layout(made.stage);
  stage.showFlight(WAY);
  expect(after).not.toEqual(before);
  expect(after).toEqual(layout(made.stage));
});

it('holds the sheets of one act of the show, one at a time, and none of them once a game goes on', async () => {
  const sheets = new Map(['raider', 'scout', 'contempt'].map((name) => [name, new Texture({ source: new TextureSource() })])), late = new Set(['contempt']);
  for (const { source } of sheets.values()) source.autoGarbageCollect = true;
  made.load = () => Promise.resolve({ ...ART, turning: (name: string) => (late.has(name) ? [] : [sheets.get(name)]) } as unknown as Art);
  const stage = await Stage.create(document.createElement('div'), () => undefined), held = (): string[] => [...sheets].filter(([, { source }]) => !source.autoGarbageCollect).map(([name]) => name);
  expect([stage.hold(['raider', 'scout']), stage.hold(['raider', 'scout']), stage.hold(['raider', 'scout'])]).toEqual([false, false, true]);
  expect(held()).toEqual(['raider', 'scout']);
  expect([stage.hold(['raider', 'contempt']), stage.hold(['raider', 'contempt'])]).toEqual([false, false]);
  expect(held()).toEqual(['raider']);
  late.clear();
  stage.hold(['raider', 'contempt']);
  expect(stage.hold(['raider', 'contempt'])).toBe(true);
  stage.hold([]);
  expect(held()).toEqual([]);
  stage.hold(['raider']);
  needed.list = [];
  stage.warm({} as GameState);
  expect(held()).toEqual([]);
});

it('lets go of a sheet that this game no longer needs at all', async () => {
  made.load = () => Promise.resolve(ART);
  const stage = await Stage.create(document.createElement('div'), () => undefined), state = {} as GameState, [lost, kept] = [new TextureSource(), new TextureSource()].map((source) => ({ source, sheet: { frames: [new Texture({ source })], soon: true } }));
  if (lost === undefined || kept === undefined) throw new Error('Two were made');
  needed.list = [lost.sheet, kept.sheet];
  stage.warm(state);
  stage.warm(state);
  expect([lost, kept].map(({ source }) => source.autoGarbageCollect)).toEqual([false, false]);
  needed.list = [kept.sheet];
  stage.warm(state);
  expect([lost, kept].map(({ source }) => source.autoGarbageCollect)).toEqual([true, false]);
});
