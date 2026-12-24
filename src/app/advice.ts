/** The line of advice under the rock, and the raid countdown above it. */
import { DAY } from '@game/content';
import { nextRaid, warning } from '@game/raid';
import { STANDARD } from '@game/rules';
import { contractOf, underAttack, type Colony, type GameState } from '@game/state';
import { TELLS } from './tells';
import { days } from './tells/words';

export interface RaidWatch { readonly text: string; readonly near: boolean }
/** What the header says of raids, all through a contract that has any. Nothing else may take its place. */
export function raidWatch(state: GameState): RaidWatch | null {
  const { raids } = contractOf(state), { sent } = state.raid, here = state.rocks.some((colony) => colony.owner === 'us' && underAttack(colony));
  if (here) return { text: 'Raiders here', near: true };
  const raid = nextRaid(state), planned = raids[sent];
  if (raid === null) return raids.length === 0 ? null : { text: 'No more raids', near: false };
  // Dust and loud neighbours hide a raid until it is close. Otherwise the whole wait is shown.
  if (state.rules.raidWarningDays < STANDARD.raidWarningDays && raid > warning(state)) return raids.length === 0 ? null : { text: 'No raid in sight', near: false };
  // Only the raids that the contract planned are numbered.
  return { text: `Raid ${planned !== undefined && raid === (planned.day - 1) * DAY - state.tick ? `${sent + 1} ` : ''}in ${days(raid)}`, near: raid <= warning(state) };
}

/** The one line of advice that matters most just now. */
export function advice(state: GameState, colony: Colony): string {
  for (const { urgent } of TELLS) { const line = urgent?.(state, colony); if (typeof line === 'string') return line; }
  for (const { calm } of TELLS) { const line = calm?.(state, colony); if (typeof line === 'string') return line; }
  return '';
}
