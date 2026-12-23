/** The line of advice under the rock, and the raid countdown above it. */
import { CELLS } from '@game/board';
import { canBuild, digging, fits, isComfortable, lacking, roomIn, stored, storeSize, supply, tightest } from '@game/colony';
import { BUILDINGS, DAY, type Kind } from '@game/content';
import { nextRaid } from '@game/raid';
import { contractOf, underAttack, type Colony, type GameState } from '@game/state';
import { canBorrow, canLoad, hauler } from '@game/trade';

const days = (ticks: number): string => { const n = Math.max(1, Math.ceil(ticks / DAY)); return `${n} ${n === 1 ? 'day' : 'days'}`; };

const CELLS_ALL = Array.from({ length: CELLS }, (_, cell) => cell);
const somewhere = (state: GameState, colony: Colony, kind: Kind): boolean => CELLS_ALL.some((cell) => fits(state, colony, kind, cell));
const canAdd = (state: GameState, colony: Colony, kind: Kind): boolean => CELLS_ALL.some((cell) => canBuild(state, colony, kind, cell));

export interface RaidWatch { readonly text: string; readonly near: boolean }
/** What the header says of raids, all through a contract that has any. Nothing else may take its place. */
export function raidWatch(state: GameState): RaidWatch | null {
  const { raids } = contractOf(state), { sent, coming } = state.raid, here = state.rocks.some((colony) => colony.owner === 'us' && underAttack(colony));
  if (raids.length === 0 && coming.length === 0 && !here) return null;
  if (here) return { text: 'Raiders here', near: true };
  const raid = nextRaid(state);
  if (raid === null) return { text: 'No more raids', near: false };
  // Only the raids that the contract planned are numbered.
  return { text: `Raid ${coming.length === 0 ? `${sent + 1} ` : ''}in ${days(raid)}`, near: raid < state.rules.raidWarningDays * DAY };
}

/** The one line of advice that matters most just now. */
export function advice(state: GameState, colony: Colony): string {
  const { rules } = state, clock = hauler(state), now = supply(state, colony), plan = supply(state, colony, true);
  if (underAttack(colony)) return colony.alert ? 'Red alert: turrets fire twice as fast, mines stop.' : 'Kryll raiders! Tap one and every turret goes for it.';
  if (colony.alert) return 'Mines are stopped. End the red alert to dig again.';
  if (colony.buildings.some((b) => b.hurt) && state.credits < rules.repairCost) return canBorrow(state) ? 'No money for repairs. Marlow will lend you some: open Trade.' : 'No money for repairs. Scrap something you can spare.';
  if (colony.buildings.some((b) => b.hurt)) return 'Tap whatever is smoking to repair it.';
  if (colony.people > Math.min(now.air, now.water)) return `Not enough ${now.air < now.water ? 'air' : 'water'}. People will leave on the next hauler.`;
  if (colony.buildings.some((b) => b.built >= DAY && !b.hurt && !b.on)) return now.powerUsed + 1 > now.power ? 'Some buildings have no power. Add solar.' : 'Some buildings have no workers. Make room for more people.';
  if (canLoad(state, colony) && stored(colony) > 0) return `Hauler here for ${days(rules.haulerStays * DAY - clock.ticks)}. Open Trade to load it.`;
  if (stored(colony) >= storeSize(colony) && digging(colony) > 0) return `The store is full. Next hauler in ${days(clock.ticks)}.`;
  if (!colony.buildings.some((b) => b.kind === 'mine')) return 'Pick Mine, then tap a glowing seam.';
  if (canAdd(state, colony, 'mine')) return 'You could run another mine.';
  if (lacking(state, colony, 'mine')?.includes('power') === true && canAdd(state, colony, 'solar')) return 'More power would run another mine. Add solar.';
  if (lacking(state, colony, 'mine')?.includes('worker') === true) {
    if (roomIn(plan) > colony.people) return `More people arrive on the next hauler, in ${days(clock.docked ? rules.haulerEvery * DAY - clock.ticks : clock.ticks)}.`;
    const need = tightest(plan), kind: Kind = need === 'housing' ? 'habitat' : need === 'air' ? 'life' : 'water';
    return somewhere(state, colony, kind) ? `The colony is out of ${need}. Add a ${BUILDINGS[kind].name.toLowerCase()}.` : `The colony is out of ${need}.`;
  }
  if (isComfortable(state, colony)) return 'People are comfortable, and pay double rent.';
  return clock.docked ? 'The store is empty. The hauler can wait.' : `Next hauler in ${days(clock.ticks)}.`;
}
