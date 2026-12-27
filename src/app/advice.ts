/** The line of advice under the rock, and the raid countdown above it. */
import { silos } from '@game/barrage';
import { DAY } from '@game/content';
import { missesUs } from '@game/move';
import { nextRaid, warning } from '@game/raid';
import { STANDARD } from '@game/rules';
import { contractOf, underAttack, type Colony, type GameState } from '@game/state';
import { TELLS } from './tells';
import { titleOf } from './tells/belt';
import { colonyTells } from './tells/colony';
import { crisisWatch } from './tells/crisis';
import { days } from './tells/words';

export interface RaidWatch { readonly text: string; readonly near: boolean; /** Of a bar behind the words, from 0 to 1. */ readonly part?: number }
/** The gunship, or their next missiles, whichever comes sooner. Each has a timetable that anyone can read. */
function nextThreat(state: GameState): { readonly what: string; readonly left: number; readonly near: boolean } | null {
  const { belt: { journeys }, fleet: { contempt }, barrage, tick } = state, due: { what: string; left: number; near: boolean }[] = [];
  for (const journey of journeys) {
    if (missesUs(state, journey.id)) continue;
    if (journey.kind === 'missiles' && journey.side !== 'us') due.push({ what: 'Missiles', left: journey.due - tick, near: true });
    if (journey.kind === 'raid' && journey.load.contempt === true) due.push({ what: 'Gunship', left: journey.due - tick, near: true });
  }
  if (state.rocks.some(({ owner, missiles }) => owner === 'us' && missiles.some(({ side }) => side !== 'us'))) due.push({ what: 'Missiles', left: 0, near: true });
  // Once the way to the court is in question, both of these have done their worst.
  if (state.storm.phase !== 'shut') return due.sort((a, b) => a.left - b.left)[0] ?? null;
  if (contempt !== null && contempt.next !== null && contempt.hp > 0) due.push({ what: 'Gunship', left: contempt.next - tick, near: false });
  const annex = state.rocks.find(({ rock, owner }) => rock === barrage.annex && owner !== 'us');
  if (annex !== undefined && silos(annex) > 0) due.push({ what: 'Missiles', left: barrage.next + warning(state) - tick, near: false });
  return due.sort((a, b) => a.left - b.left)[0] ?? null;
}

/** What the header says of raids, all through a contract that has any. Nothing else may take its place. */
export function raidWatch(state: GameState): RaidWatch | null {
  const crisis = crisisWatch(state);
  if (crisis !== null) return crisis;
  const { raids } = contractOf(state), { sent } = state.raid, here = state.rocks.filter((colony) => colony.owner === 'us' && underAttack(colony));
  if (here.length > 0) return { text: here.some(({ ships }) => ships.some(({ hull }) => hull === 'contempt')) ? 'Gunship here' : 'Raiders here', near: true };
  const threat = nextThreat(state), raid = nextRaid(state), planned = raids[sent];
  // Dust and loud neighbours hide a raid until it is close. Otherwise the whole wait is shown.
  const hidden = raid !== null && state.rules.raidWarningDays < STANDARD.raidWarningDays && raid > warning(state);
  if (threat !== null && (raid === null || hidden || threat.left <= raid)) return { text: `${threat.what} ${threat.left <= 0 ? 'here' : `in ${days(threat.left)}`}`, near: threat.near };
  if (raid === null) return raids.length === 0 ? null : { text: 'No more raids', near: false };
  if (hidden) return raids.length === 0 ? null : { text: 'No raid in sight', near: false };
  // Only the raids that the contract planned are numbered.
  return { text: `Raid ${planned !== undefined && raid === (planned.day - 1) * DAY - state.tick ? `${sent + 1} ` : ''}in ${days(raid)}`, near: raid <= warning(state) };
}

/** The one line of advice that matters most just now. `all` is whether more than this rock is on the screen, so that what is said of it needs its name. */
export function advice(state: GameState, colony: Colony, all = false): string {
  for (const what of ['urgent', 'calm'] as const) {
    for (const tells of TELLS) { const line = tells[what]?.(state, colony); if (typeof line === 'string') return all && tells === colonyTells ? `${titleOf(state, colony.rock)}: ${line}` : line; }
  }
  return '';
}
