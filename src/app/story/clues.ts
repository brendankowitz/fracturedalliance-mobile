/** The calls that give the truth of this charter away, and the false trail beside them. Their words are in src/story/truths.ts. */
import { contractOf, dayOf, finished, type GameState } from '@game/state';
import { TRUTHS } from '../../story/truths';
import type { Call as Written } from '../../story/types';
import { toCall, type Call, type Charter, type When } from './call';
import { isSilent } from './people';

const from = (contract: number, day: number): When => (state) => Number.parseInt(state.contract) === contract && dayOf(state) >= day;
/** Before the first rock is scanned: as soon as a scout is on its way, and on day 10 if nobody has. Without a map there is nothing to scan. */
const beforeScan: When = (state) => Number.parseInt(state.contract) === 3 && contractOf(state).belt !== undefined && (dayOf(state) >= 10 || state.belt.journeys.some(({ kind, side }) => kind === 'scout' && side === 'us'));

const engineBuilt: When = (state) => Number.parseInt(state.contract) === 6 && state.rocks[0].buildings.some((b) => b.kind === 'engine' && finished(b));
/** By call id. Contract 6 can be over by day 40, so everything that is said in it is said before that. */
export const CLUES: Readonly<Record<string, When>> = {
  'engineer-tell-1': from(3, 30), 'engineer-tell-2': from(4, 50), 'engineer-false-1': from(4, 30), 'engineer-tell-3': from(5, 40), 'engineer-false-2': from(5, 60), 'engineer-tell-4': engineBuilt,
  // The truce document is the call of day 5, which the contract rings first.
  'clerk-tell-1': from(4, 5), 'clerk-tell-2': from(4, 70), 'clerk-false-1': from(3, 40), 'clerk-tell-3': from(5, 50), 'clerk-false-2': from(5, 70), 'clerk-tell-4': from(6, 16),
  'seller-tell-1': from(3, 25), 'seller-tell-2': from(4, 60), 'seller-false-1': from(4, 35), 'seller-tell-3': from(5, 45), 'seller-tell-4': from(6, 20), 'seller-false-2': from(6, 14),
  'vote-tell-1': from(3, 45), 'vote-tell-2': from(4, 45), 'vote-false-1': from(4, 25), 'vote-tell-3': from(5, 55), 'vote-false-2': from(5, 65), 'vote-tell-4': from(6, 16),
  'prospectus-tell-1': from(3, 20), 'prospectus-tell-2': from(4, 55), 'prospectus-false-0': beforeScan, 'prospectus-false-1': from(4, 30), 'prospectus-tell-3': from(5, 50), 'prospectus-tell-4': from(6, 16), 'prospectus-false-2': engineBuilt,
  'family-tell-1': from(3, 35), 'family-tell-2': from(4, 25), 'family-false-1': beforeScan, 'family-tell-3': from(5, 50), 'family-false-2': from(5, 60), 'family-tell-4': engineBuilt,
};

/** Whatever of it was heard, in the order it is written, for the notes that the crew keep. */
export const oddThings = (heard: readonly string[]): readonly Written[] => TRUTHS.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls]).filter(({ id }) => heard.includes(id));
export function clueCall(state: GameState, heard: readonly string[], charter: Charter): Call | null {
  const truth = state.mode === 'quick' || state.tale !== null ? undefined : TRUTHS.find(({ id }) => id === charter.truth);
  if (truth === undefined) return null;
  const due = [...truth.tell.calls, ...truth.falseTrail.calls].find(({ id, who }) => !heard.includes(id) && !isSilent(state, who) && CLUES[id]?.(state, charter) === true);
  return due === undefined ? null : toCall(state, due);
}
