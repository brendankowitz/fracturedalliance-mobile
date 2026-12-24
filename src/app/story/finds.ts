import type { GameState } from '@game/state';
import type { Call } from './call';

/** What a scout has found, as a call with choices. Not built yet: the words are in src/story/finds.ts. */
export const findCall: (state: GameState) => Call | null = () => null;
