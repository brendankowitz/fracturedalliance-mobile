/**
 * The nine contracts of the new story, in the shapes of the old one. One that is not named here still has the old words,
 * so that it can be played until its own are written. Nobody ever hears a clue, a truth or an ending of the old story in it.
 */
import { CONTRACT_STORY, FORKS } from '../contracts';

export const TALE_STORY: typeof CONTRACT_STORY = { ...CONTRACT_STORY };
export const TALE_FORKS: typeof FORKS = { ...FORKS };
