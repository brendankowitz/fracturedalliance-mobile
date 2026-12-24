/** The only two ways the game moves on: a player's command, and the passing of one tick. */
import { share } from './colony';
import { goalOf } from './goal';
import { countFull } from './quick';
import { dayOf, deadlineOf, type GameState } from './state';
import { promisedFirst } from './relations';
import { SYSTEMS, type Command, type GameEvent } from './systems';

const isOver = (state: GameState): boolean => state.result !== null;

/** A met goal wins, even with a raid overhead. */
function judge(state: GameState, events: GameEvent[]): void {
  if (isOver(state)) return;
  const { done, of } = goalOf(state);
  if (done >= of) { state.result = 'won'; events.push({ type: 'won' }); }
}

export function apply(state: GameState, command: Command): GameEvent[] {
  const events: GameEvent[] = [];
  if (isOver(state)) return events;
  promisedFirst(state, command, events);
  SYSTEMS.some((system) => system.apply(state, command, events));
  countFull(state, events);
  for (const colony of state.rocks) share(state, colony);
  judge(state, events);
  return events;
}

/** Moves the game on by one tick of a thirtieth of a second. */
export function step(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  if (isOver(state)) return events;
  state.tick += 1;
  for (const system of SYSTEMS) system.step(state, events);
  judge(state, events);
  if (!isOver(state) && dayOf(state) > deadlineOf(state)) {
    state.result = 'lost';
    events.push({ type: 'lost' });
  }
  return events;
}
