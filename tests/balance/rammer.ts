/** A colony about to ram a rock of a chosen strength, and pilots to fly it. It needs no contract that opens engines. */
import { CELLS, ENGINE_CELLS, touches, COMMAND_CELL } from '@game/board';
import { beltRock } from '@game/belt';
import { fits } from '@game/colony';
import { BUILD_TICKS, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import { lieBeside } from '@game/move';
import { WAY, canVeer, secondsLeft, type Run } from '@game/ram';
import { newRival } from '@game/rival';
import { PLAIN, type Setup } from '@game/rules';
import { newBuilding, type Colony, type GameState, type Rival } from '@game/state';
import { apply, step } from '@game/step';

const STANDING: readonly Kind[] = ['mine', 'mine', 'mine', 'water', 'refinery', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'life', 'turret', 'turret', 'turret', 'vault', 'shield'];

/** Puts up a colony that has been here for a while. */
export function furnish(state: GameState, engines: number): void {
  const [anvil] = state.rocks;
  const put = (kind: Kind, n: number, nearCommand = false): void => {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell)), near = open.filter((cell) => touches(cell, COMMAND_CELL));
    const from = nearCommand && near.length > 0 ? near : open, cell = from[(n * 5) % from.length];
    if (cell !== undefined) anvil.buildings.push({ ...newBuilding(state.nextId, kind, cell, BUILD_TICKS), on: true });
    state.nextId += 1;
  };
  for (const cell of ENGINE_CELLS.slice(0, engines)) { anvil.buildings.push({ ...newBuilding(state.nextId, 'engine', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
  STANDING.forEach((kind, n) => { put(kind, n, kind === 'turret' || kind === 'shield'); });
  anvil.people = 16;
}
export function ready(seed: number, { who = 'grund', strength, engines }: { readonly who?: Rival; readonly strength: number; readonly engines: number }, setup: Partial<Setup> = {}): GameState {
  const state = newGame('3a', seed, { ...PLAIN, ...setup }), [anvil] = state.rocks, theirs = state.rocks.find(({ owner }) => owner !== 'us');
  if (theirs === undefined) throw new Error('Nobody to ram');
  const spot = beltRock(state, theirs.rock);
  if (spot !== undefined) spot.owner = who;
  state.rocks = [anvil, newRival(state, theirs.rock, who, strength)];
  furnish(state, engines);
  // Beside them, with something to burn.
  anvil.stores.ember = 9;
  lieBeside(state, theirs.rock);
  return state;
}

/** A war contract with engines on Anvil and its first rival beside it, whose rock is weak enough to break for certain. */
export function armed(contract: '5a' | '5b', seed = 3): { readonly state: GameState; readonly anvil: Colony; readonly target: Colony } {
  const state = newGame(contract, seed, PLAIN), [anvil] = state.rocks, target = state.rocks.find(({ owner }) => owner !== 'us');
  if (target === undefined) throw new Error('Nobody to ram');
  for (const cell of ENGINE_CELLS) { anvil.buildings.push({ ...newBuilding(state.nextId, 'engine', cell, BUILD_TICKS), on: true }); state.nextId += 1; }
  for (let cell = 0, left = 14; cell < CELLS && left > 0; cell += 1) {
    if (!fits(state, anvil, 'solar', cell)) continue;
    anvil.buildings.push({ ...newBuilding(state.nextId, 'solar', cell, BUILD_TICKS), on: true });
    state.nextId += 1;
    left -= 1;
  }
  target.buildings = target.buildings.filter(({ kind }) => kind === 'command' || kind === 'solar' || kind === 'silo');
  anvil.stores.ember = 40;
  lieBeside(state, target.rock);
  return { state, anvil, target };
}

/** Decides where to go and whether to burn too hard, a few times a second. */
export type Pilot = (state: GameState, run: Run) => { readonly across: number; readonly overburn: boolean };
/** Leaves everything alone. */
export const NOBODY: Pilot = () => ({ across: 0, overburn: false });
/** Keeps out of the marked places, comes back to the middle, and saves the engines for the end. */
export const STEADY: Pilot = (state, run) => {
  const coming = run.threats.filter(({ kind, z }) => kind !== 'ship' && z < 420).map((t) => ({ x: t.kind === 'round' ? t.to : t.x, near: 1 - t.z / 420, wide: t.kind === 'round' ? 122 : 138 }));
  const risk = (x: number): number => coming.reduce((sum, { x: at, near, wide }) => sum + (Math.abs(x - at) < wide ? 1 + near : 0), 0) + Math.abs(x) / 600 + Math.abs(x - run.x) / 500;
  const best = Array.from({ length: 21 }, (_, n) => (n / 10 - 1) * WAY.side).sort((a, b) => risk(a) - risk(b))[0] ?? 0, hottest = Math.max(0, ...Object.values(state.burn.heat));
  const last = secondsLeft(run) < 5;
  return { across: last && coming.length === 0 ? 0 : best / WAY.side, overburn: last || hottest < 0.5 };
};

/** Holds the button from the first moment to the last, and looks up only every other second. */
export const CARELESS: Pilot = (state, run) => ({ across: run.age % 63 === 0 ? STEADY(state, run).across : run.aim / WAY.side, overburn: true });

export interface Flown { readonly state: GameState; readonly seconds: number; readonly hits: number; readonly broke: number; readonly kept: Run['kept']; readonly before: number; readonly left: number; readonly fell: boolean }
/** Flies until it is over, or until a chosen tick of the run. */
export function fly(state: GameState, pilot: Pilot, until = Infinity): Flown {
  const [anvil] = state.rocks, target = state.rocks.find(({ owner }) => owner !== 'us');
  if (target === undefined) throw new Error('Nobody to ram');
  const before = anvil.buildings.length;
  let hits = 0, broke = 0, seconds = 0, kept: Run['kept'] = null, fell = false;
  apply(state, { type: 'ram', rock: target.rock });
  for (let run = state.burn.run; run !== null && state.result === null && run.age < until; run = state.burn.run) {
    if (run.phase === 'crash') { apply(state, { type: 'hurry' }); if (until === Infinity) { apply(state, { type: 'home' }); break; } }
    if (run.phase === 'flying' && run.age % 9 === 0) {
      const { across, overburn } = pilot(state, run);
      apply(state, { type: 'steer', across });
      if (run.overburn !== overburn) apply(state, { type: 'overburn', on: overburn });
    }
    const flying = run.phase === 'flying' && canVeer(run);
    for (const event of step(state)) {
      if (flying && (event.type === 'hit' || event.type === 'destroyed')) hits += 1;
      if (event.type === 'engineBroke') broke += 1;
      if (event.type === 'fallen') fell = true;
      if (event.type === 'collided') { seconds = run.age / 30; ({ kept } = run); }
    }
  }
  return { state, seconds, hits, broke, kept, before, left: anvil.buildings.length, fell };
}
