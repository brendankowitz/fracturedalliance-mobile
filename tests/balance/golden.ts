/**
 * Whole contracts recorded with the first released version of the simulation: what the player did, and a hash of
 * each day. Players have saves from it, so contracts 1 and 2 must go on playing exactly like this. The recordings
 * are never made again, but for three days of one of them, which says why in its `note`. When the state changes shape, only `released` below may change, to read it the old way.
 */
import { apply, step, type Command } from '@game/step';
import type { GameEvent, GameState } from '@game/state';

export interface Recording {
  readonly name: string;
  readonly contract: 1 | 2;
  readonly seed: number;
  /** What the player did, and after which tick. */
  readonly commands: readonly (readonly [number, unknown])[];
  /** One hash for each day: its events, and the state at its end. */
  readonly days: readonly string[];
  readonly end: { readonly result: string | null; readonly tick: number; readonly shipped: number };
}

/** The state as the released version kept it. */
const released = (state: GameState): unknown => state;
const releasedEvent = (event: GameEvent): unknown => event;
export const commandNow = (command: unknown): Command => command as Command;

/** Keys in order, and numbers to a millionth, so that a last digit cannot matter. */
function plain(value: unknown): unknown {
  if (typeof value === 'number') return Number.isInteger(value) ? value : Number(value.toFixed(6));
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, plain(inner)]));
}
/** FNV-1a. */
export function hashOf(state: GameState, events: readonly GameEvent[]): string {
  let hash = 0x811c9dc5;
  for (const letter of JSON.stringify(plain([released(state), events.map(releasedEvent)]))) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Plays the commands from wherever the state is, and gives a hash for each day from there on. */
export function replay(state: GameState, commands: Recording['commands'], day: number, last = Infinity): string[] {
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
    events.push(...step(state));
  }
}
