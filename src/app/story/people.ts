import type { GameState } from '@game/state';
import type { Call } from './call';

/** Calls that rivals make of their own accord: demands, truces, warnings. Not built yet: their words are in src/story/people.ts. */
export const peopleCall: (state: GameState) => Call | null = () => null;
