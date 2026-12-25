/**
 * Whole contracts recorded with the first released version of the simulation: what the player did, and a hash of
 * each day. Players have saves from it, so contract 1 must go on playing exactly like this. Contract 2 does until a
 * turret first fires, because turrets reach the whole sky since, or its second raid comes, because that is smaller now.
 * From there it only has to go on to an end. The recordings are never made again, but for the last two days of one of
 * them, which says why in its `note`. When the state changes shape, only `released` below may change, to read it the old way.
 */
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { Command, GameEvent } from '@game/systems';

export interface Recording {
  readonly name: string;
  readonly contract: 1 | 2;
  readonly seed: number;
  /** What the player did, and after which tick. */
  readonly commands: readonly (readonly [number, object])[];
  /** One hash for each day: its events, and the state at its end. */
  readonly days: readonly string[];
  readonly end: { readonly result: string | null; readonly tick: number; readonly shipped: number };
}

/** What was "ours" is now "us", and everything said nothing of which rock it was on. */
const releasedSide = (thing: object): object => ('side' in thing && thing.side === 'us' ? { ...thing, side: 'ours' } : thing);
/** Ships had no hull, no mark for the flagship and nothing of what a war needs, and a shot said nothing of what fired it, what it was for or how hard it hit. */
const NEWER = ['hull', 'flagship', 'parts', 'most', 'shield', 'rest', 'racks', 'spin', 'foe', 'way', 'charge', 'vent', 'kind', 'sky', 'damage'] as const;
const releasedFlyer = (thing: object): object => ({ ...releasedSide(thing), ...Object.fromEntries(NEWER.map((key) => [key, undefined])) });
/** The state as the released version kept it: one rock, and everything in one place. */
function released(state: GameState): unknown {
  const { seed, rng, tick, nextId, credits, shipped, prices, loan, result } = state, [{ site, people, stores, buildings, short, tanks, alert, focus, ships, shots }] = state.rocks;
  return {
    version: 1, contract: Number(state.contract), seed, site, rng, tick, nextId, credits, people, shipped, stores, prices, buildings, short, tanks, loan, alert, focus,
    raids: state.raid.sent, ships: ships.map(releasedFlyer), shots: shots.map(releasedFlyer), result,
  };
}
const releasedEvent = (event: GameEvent): unknown => ({ ...releasedSide(event), rock: undefined, ship: undefined, ...(event.type === 'movedIn' ? { type: 'arrived' } : {}), ...(event.type === 'raid' ? { who: undefined } : {}) });
/** It only said that the hauler had left, and not that its visit was over. In both contracts that is the same moment. */
const wasSaid = ({ type }: GameEvent): boolean => type !== 'visitOver';
/** A command of the released version, as it is given now. */
export const commandNow = (command: object): Command => ({ ...command, rock: 0 }) as Command;

/** Keys in order, and numbers to a millionth, so that a last digit cannot matter. */
function plain(value: unknown): unknown {
  if (typeof value === 'number') return Number.isInteger(value) ? value : Number(value.toFixed(6));
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).filter(([, inner]) => inner !== undefined).map(([key, inner]) => [key, plain(inner)]));
}
/** FNV-1a. */
export function hashOf(state: GameState, events: readonly GameEvent[]): string {
  let hash = 0x811c9dc5;
  for (const letter of JSON.stringify(plain([released(state), events.filter(wasSaid).map(releasedEvent)]))) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Plays the commands from wherever the state is, and gives a hash for each day from there on. `onEvents` sees what happens in each tick. */
export function replay(state: GameState, commands: Recording['commands'], day: number, last = Infinity, onEvents: (events: readonly GameEvent[]) => void = () => undefined): string[] {
  const days: string[] = [];
  let next = commands.findIndex(([tick]) => tick >= state.tick), events: GameEvent[] = [];
  if (next < 0) next = commands.length;
  const over = (): boolean => state.result !== null || state.tick >= last;
  for (;;) {
    for (let due = commands[next]; due !== undefined && due[0] === state.tick; due = commands[next]) {
      events.push(...apply(state, commandNow(due[1])));
      next += 1;
    }
    if (state.tick % day === 0 || over()) { days.push(hashOf(state, events)); events = []; }
    if (over()) return days;
    const now = step(state);
    onEvents(now);
    events.push(...now);
  }
}
