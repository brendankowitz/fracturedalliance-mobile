import { DAY } from '@game/content';
import { nextRaid, warning } from '@game/raid';
import { STANDARD } from '@game/rules';
import { contractOf, isEnemy, type Colony, type GameState, type Side } from '@game/state';
import { shootsShips } from '@game/turrets';
import { atStart, SHORT } from '../story/people';
import { canAdd, toAdd } from './build';
import { battleLine } from './fleet';
import type { Tells } from './tells';
import { days } from './words';

const NAMES: Readonly<Record<Side, string>> = { us: 'Our', kryll: 'Kryll', hollum: 'Hollum', grund: 'Grund', helion: 'Helion' };
/** Whose ships they are. Whoever can be talked to under Comms is called by their name, and before that nobody knows it. */
const whose = (state: GameState, side: Side): string => (side === 'us' || side === 'helion' || !contractOf(state).views.includes('comms') ? NAMES[side] : `${atStart(SHORT[side])}’s`);

/** How many days before a raid the crew asks for guns. */
const ASKS_FOR_GUNS = 8;
/** Asks for as many guns as there will be ships. With more than that, the work goes into guns and the crates come too late. */
function tooFewGuns(state: GameState, colony: Colony): string | null {
  const left = nextRaid(state), { raid: { sent, coming }, belt: { journeys } } = state, planned = contractOf(state).raids[sent];
  // Dust and loud neighbours hide a raid until it is close.
  if (left === null || left <= 0 || left > Math.min(ASKS_FOR_GUNS * DAY, state.rules.raidWarningDays < STANDARD.raidWarningDays ? warning(state) : Infinity)) return null;
  const raids = [...coming, ...journeys.flatMap((journey) => (journey.kind === 'raid' ? [{ rock: journey.to, due: journey.due, ships: journey.load.ships }] : [])), ...(planned === undefined ? [] : [{ rock: 0, due: (planned.day - 1) * DAY, ships: planned.ships }])];
  const next = raids.find(({ rock, due }) => rock === colony.rock && due === state.tick + left);
  return next === undefined || colony.buildings.filter(shootsShips).length >= next.ships ? null : `Raid in ${days(left)}. ${toAdd(state, colony, 'popgun')}`;
}

export const raidTells: Tells = {
  notes: { destroyed: () => 'A building has been destroyed.', raidOver: () => 'The sky is clear.' },
  cues: {
    raid: { name: 'siren' }, hit: { name: 'boom' }, destroyed: { name: 'boom', pitch: -5 }, shipDown: { name: 'wreck' }, missileDown: { name: 'boom', pitch: 6 }, shielded: { name: 'shield' },
    won: { name: 'won' }, lost: { name: 'lost' },
  },
  urgent(state, colony) {
    const raider = colony.ships.find((ship) => isEnemy(colony, ship));
    if (raider?.hull === 'contempt') return battleLine(state, colony);
    // Without a turret the alarm only stops the mines.
    if (raider !== undefined && !colony.alert && colony.buildings.some((b) => b.on && shootsShips(b))) return `${whose(state, raider.side)} raiders! Tap Alert: turrets fire twice as fast.`;
    if (raider !== undefined) return colony.alert ? 'Red alert: turrets fire twice as fast, mines stop.' : `${whose(state, raider.side)} raiders! Tap one and every gun goes for it.`;
    if (colony.alert) return 'Mines are stopped. End the red alert to dig again.';
    return canAdd(state, colony, 'popgun') ? tooFewGuns(state, colony) : null;
  },
  // What cannot be built yet waits behind everything that is urgent, such as the hauler that would pay for it.
  calm: tooFewGuns,
};
