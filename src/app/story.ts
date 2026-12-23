/** Everything anybody says. A call waits until it is answered, and the game waits with it. */
import { isComfortable, nextRaid, roomIn, supply, hauler, lacking, tightest, stored, storeSize, digging, fits, canBuild } from '@game/colony';
import { CELLS } from '@game/board';
import { BUILDINGS, DAY, RAID_WARNING_DAYS, REPAIR, type ContractId, type Kind } from '@game/content';
import { canBorrow } from '@game/step';
import { contractOf, dayOf, type GameState } from '@game/state';

export type Speaker = 'marlow' | 'vex';
export const SPEAKERS: Readonly<Record<Speaker, { readonly name: string; readonly from: string; readonly art: string | null }>> = {
  marlow: { name: 'Marlow', from: 'Helion head office', art: null },
  vex: { name: 'Magistrate Vex', from: 'The Kryll', art: 'kryll' },
};

export interface Call {
  readonly id: string;
  readonly who: Speaker;
  readonly lines: readonly string[];
  readonly reply: string;
  readonly when: (state: GameState) => boolean;
}

const raidOver = (n: number) => (state: GameState): boolean => state.raids >= n && state.ships.length === 0 && dayOf(state) > (contractOf(state).raids[n - 1]?.day ?? 0);
const CALLS: Readonly<Record<ContractId, readonly Call[]>> = {
  1: [
    { id: 'hello', who: 'marlow', reply: 'Will do', when: () => true, lines: ['Lovely flying, captain! That rock is yours now. Well, ours.', 'Helion wants 240 crates by day 100. Dig a bit, sell a bit. Nobody ever got hurt selling a bit.'] },
    { id: 'hauler', who: 'marlow', reply: 'Loading', when: (s) => hauler(s).docked, lines: ['There is your hauler. Open Trade and hold an ore to load it.', 'It leaves in five days, full or not. New people arrive on it too, if you have room for them.'] },
    { id: 'grow', who: 'marlow', reply: 'Understood', when: (s) => dayOf(s) >= 24 && s.people <= 4, lines: ['Four people can only run two mines, captain, and two mines will not fill 240 crates.', 'Put up a habitat somewhere quiet and more will come. They do like to breathe, so mind the air and water.'] },
    { id: 'picture', who: 'marlow', reply: 'Who was that?', when: (s) => dayOf(s) >= 72, lines: ['Did somebody just take your picture? How lovely.', 'I should not worry. If you dig up anything with writing on it, just pop it in the furnace.'] },
  ],
  2: [
    { id: 'notice', who: 'vex', reply: 'Noted', when: () => true, lines: ['This is Magistrate Vex. Your existence has come to the attention of this court.', 'It was not applied for. There will be three hearings. You may bring a roof.'] },
    { id: 'guard', who: 'marlow', reply: 'On it', when: (s) => dayOf(s) >= 2, lines: ['Ignore the crab. But do build a turret or two before day 22, near whatever you would miss most.', 'Head office still wants 240 crates by day 120. Your scout, Late Fee, will help when it can.'] },
    { id: 'first', who: 'vex', reply: 'See you there', when: raidOver(1), lines: ['The first hearing is closed. The court found your buildings flammable.', 'Two more to come. Bring witnesses.'] },
    { id: 'second', who: 'vex', reply: 'We will be here', when: raidOver(2), lines: ['You are still there. That is contempt.', 'The last hearing will be attended by everyone I have.'] },
  ],
};
export const nextCall = (state: GameState, heard: readonly string[]): Call | null =>
  CALLS[state.contract].find((call) => !heard.includes(call.id) && call.when(state)) ?? null;

export const PLATES: Readonly<Record<ContractId, { readonly title: string; readonly lines: readonly string[]; readonly after: string }>> = {
  1: { title: 'Plate one', lines: ['"...eight. Seven. Six."', '"Is everybody holding on to something?"', '"Five. Four."'], after: 'A scorched piece of a flight recorder, thirty-one years old. The rest is burned away.' },
  2: { title: 'Plate two', lines: ['"Two. One."', '[Engines. Very large ones. Under the ground.]', '"Oh, that is lovely. Look at that. The whole sky is moving."'], after: 'Concord was a planet. Planets do not have engines.' },
};

const days = (ticks: number): string => { const n = Math.max(1, Math.ceil(ticks / DAY)); return `${n} ${n === 1 ? 'day' : 'days'}`; };

const CELLS_ALL = Array.from({ length: CELLS }, (_, cell) => cell);
const somewhere = (state: GameState, kind: Kind): boolean => CELLS_ALL.some((cell) => fits(state, kind, cell));
const canAdd = (state: GameState, kind: Kind): boolean => CELLS_ALL.some((cell) => canBuild(state, kind, cell));

export interface RaidWatch { readonly text: string; readonly near: boolean }
/** What the header says of raids, all through a contract that has any. Nothing else may take its place. */
export function raidWatch(state: GameState): RaidWatch | null {
  if (contractOf(state).raids.length === 0) return null;
  if (state.ships.some((s) => s.side === 'kryll')) return { text: 'Raiders here', near: true };
  const raid = nextRaid(state);
  return raid === null ? { text: 'No more raids', near: false } : { text: `Raid ${state.raids + 1} in ${days(raid)}`, near: raid < RAID_WARNING_DAYS * DAY };
}

/** The one line of advice that matters most just now. */
export function advice(state: GameState): string {
  const clock = hauler(state), now = supply(state), plan = supply(state, true);
  if (state.ships.some((s) => s.side === 'kryll')) return state.alert ? 'Red alert: turrets fire twice as fast, mines stop.' : 'Kryll raiders! Tap one and every turret goes for it.';
  if (state.alert) return 'Mines are stopped. End the red alert to dig again.';
  if (state.buildings.some((b) => b.hurt) && state.credits < REPAIR) return canBorrow(state) ? 'No money for repairs. Marlow will lend you some: open Trade.' : 'No money for repairs. Scrap something you can spare.';
  if (state.buildings.some((b) => b.hurt)) return 'Tap whatever is smoking to repair it.';
  if (state.people > Math.min(now.air, now.water)) return `Not enough ${now.air < now.water ? 'air' : 'water'}. People will leave on the next hauler.`;
  if (state.buildings.some((b) => b.built >= DAY && !b.hurt && !b.on)) return now.powerUsed + 1 > now.power ? 'Some buildings have no power. Add solar.' : 'Some buildings have no workers. Make room for more people.';
  if (clock.docked && stored(state) > 0) return `Hauler here for ${days(5 * DAY - clock.ticks)}. Open Trade to load it.`;
  if (stored(state) >= storeSize(state) && digging(state) > 0) return `The store is full. Next hauler in ${days(clock.ticks)}.`;
  if (!state.buildings.some((b) => b.kind === 'mine')) return 'Pick Mine, then tap a glowing seam.';
  if (canAdd(state, 'mine')) return 'You could run another mine.';
  if (lacking(state, 'mine')?.includes('power') === true && canAdd(state, 'solar')) return 'More power would run another mine. Add solar.';
  if (lacking(state, 'mine')?.includes('worker') === true) {
    if (roomIn(plan) > state.people) return `More people arrive on the next hauler, in ${days(clock.docked ? 12 * DAY - clock.ticks : clock.ticks)}.`;
    const need = tightest(plan), kind: Kind = need === 'housing' ? 'habitat' : need === 'air' ? 'life' : 'water';
    return somewhere(state, kind) ? `The colony is out of ${need}. Add a ${BUILDINGS[kind].name.toLowerCase()}.` : `The colony is out of ${need}.`;
  }
  if (isComfortable(state)) return 'People are comfortable, and pay double rent.';
  return clock.docked ? 'The store is empty. The hauler can wait.' : `Next hauler in ${days(clock.ticks)}.`;
}
