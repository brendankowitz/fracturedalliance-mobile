/**
 * The call that is held open for 20 days, so that the harbour can hear it. Only the frame is here so far: the days go by,
 * and one street after another opens. What the player does in them comes into this file, and harbour.ts need not know of it.
 */
import { number, shape, type Check } from './check';
import { DAY } from './content';
import { openStreet, STREETS } from './harbour';
import type { GameState } from './state';
import type { GameEvent } from './systems';

/** How long the line has to be held at the most. */
export const LINE_DAYS = 20;
export interface LineState {
  /** How far they are convinced by now, from 0 to 1. It begins where `heard` was, and at 1 every door is open. */
  heard: number;
}
export const isLine: Check = shape<LineState>({ heard: number });
export const newLine = ({ harbour: { heard } }: GameState): LineState => ({ heard });

/** One tick of it, for as long as the phase is 'line'. Opening the last street is what ends it: harbour.ts sees to the rest. */
export function stepLine(state: GameState, line: LineState, events: GameEvent[]): void {
  line.heard = Math.min(1, line.heard + 1 / (LINE_DAYS * DAY));
  const { streets } = state.harbour, open = streets.filter((street) => street === 'open').length;
  if (open < STREETS && line.heard >= (open + 1) / STREETS) openStreet(state, events);
}
