import { contractOf, isEnemy, type GameState, type Side } from '@game/state';
import { atStart, SHORT } from '../story/people';
import { battleLine } from './fleet';
import type { Tells } from './tells';

const NAMES: Readonly<Record<Side, string>> = { us: 'Our', kryll: 'Kryll', hollum: 'Hollum', grund: 'Grund', helion: 'Helion' };
/** Whose ships they are. Whoever can be talked to under Comms is called by their name, and before that nobody knows it. */
const whose = (state: GameState, side: Side): string => (side === 'us' || side === 'helion' || !contractOf(state).views.includes('comms') ? NAMES[side] : `${atStart(SHORT[side])}’s`);

export const raidTells: Tells = {
  notes: { destroyed: () => 'A building has been destroyed.', raidOver: () => 'The sky is clear.' },
  cues: {
    raid: { name: 'siren' }, hit: { name: 'boom' }, destroyed: { name: 'boom', pitch: -5 }, shipDown: { name: 'wreck' }, missileDown: { name: 'boom', pitch: 6 }, shielded: { name: 'shield' },
    won: { name: 'won' }, lost: { name: 'lost' },
  },
  urgent(state, colony) {
    const raider = colony.ships.find((ship) => isEnemy(colony, ship));
    if (raider?.hull === 'contempt') return battleLine(state, colony);
    if (raider !== undefined) return colony.alert ? 'Red alert: turrets fire twice as fast, mines stop.' : `${whose(state, raider.side)} raiders! Tap one and every turret goes for it.`;
    return colony.alert ? 'Mines are stopped. End the red alert to dig again.' : null;
  },
};
