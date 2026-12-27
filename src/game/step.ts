/** The only two ways the game moves on: a player's command, and the passing of one tick. */
import { loseStock } from './barrage';
import { burn, flies } from './burn';
import { share } from './colony';
import { goalOf } from './goal';
import { harbour } from './harbour';
import { joining, joins } from './joining';
import { isOnLine, lays } from './line';
import { countFull } from './quick';
import { pushes } from './push';
import { dayOf, deadlineOf, type GameState } from './state';
import { promisedFirst } from './relations';
import { SYSTEMS, type Command, type GameEvent } from './systems';

const isOver = (state: GameState): boolean => state.result !== null;

/** A met goal wins, even with a raid overhead, and even if our own command centre went in the crash that met it. Nothing is judged until a run has been watched to its end. */
function judge(state: GameState, events: GameEvent[]): void {
  if (isOver(state) || state.burn.run !== null || state.joining.run !== null || state.harbour.push !== undefined || isOnLine(state)) return;
  const { done, of } = goalOf(state);
  // Where the court comes after the goal, only the last page of the record wins.
  if (done >= of && (state.storm.rock === null || state.storm.phase === 'read')) { state.result = 'won'; events.push({ type: 'won' }); }
  else if (!state.rocks[0].buildings.some(({ kind }) => kind === 'command')) { state.result = 'lost'; events.push({ type: 'lost' }); }
}

export function apply(state: GameState, command: Command): GameEvent[] {
  const events: GameEvent[] = [];
  // Nobody has a hand free during a run.
  if (isOver(state) || (state.burn.run !== null && !flies(command)) || (state.joining.run !== null && !joins(command)) || (state.harbour.push !== undefined && !pushes(command)) || (isOnLine(state) && !lays(command))) return events;
  promisedFirst(state, command, events);
  SYSTEMS.some((system) => system.apply(state, command, events));
  countFull(state, events);
  // Also while the game stands still, so that nobody fires them, or counts on them.
  if (events.some(({ type }) => type === 'scrapped')) loseStock(state);
  for (const colony of state.rocks) share(state, colony);
  judge(state, events);
  return events;
}

/** Moves the game on by one tick of a thirtieth of a second. */
export function step(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  if (isOver(state)) return events;
  // A ramming run takes a minute and no days: everything else waits for it.
  if (state.burn.run !== null) { burn.step(state, events); judge(state, events); return events; }
  if (state.joining.run !== null) { joining.step(state, events); judge(state, events); return events; }
  if (state.harbour.push !== undefined || isOnLine(state)) { harbour.step(state, events); judge(state, events); return events; }
  state.tick += 1;
  for (const system of SYSTEMS) system.step(state, events);
  judge(state, events);
  if (!isOver(state) && dayOf(state) > deadlineOf(state)) {
    state.result = 'lost';
    events.push({ type: 'lost' });
  }
  return events;
}
