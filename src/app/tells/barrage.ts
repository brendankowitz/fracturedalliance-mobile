import { DANGER_MONEY, firesOn, silos } from '@game/barrage';
import { DAY } from '@game/content';
import { missesUs } from '@game/move';
import { isTurret } from '@game/turrets';
import type { Tells } from './tells';

/** Days before their first launch that the crew begins to worry. */
const WARNS = 9;

export const barrageTells: Tells = {
  notes: {
    loaded: () => 'Loaded. They are very excited down there.',
    launched: (event) => (event.side === 'us' ? 'Missiles away!' : 'Missiles are coming! The rings show where.'),
    spread: () => 'The fire is spreading.',
    salvoOver: ({ salvo }) => (salvo.side === 'us' ? null : `${salvo.down === salvo.size ? 'Our turrets got every one!' : salvo.down > 0 ? `Our turrets got ${salvo.down} of ${salvo.size}.` : 'That was all of it.'}${salvo.rock === 0 ? ` Helion sends ${DANGER_MONEY} cr danger money.` : ''}`),
  },
  cues: { loaded: { name: 'place' }, falling: { name: 'falling' }, soaked: { name: 'ripple', pitch: -7 }, landed: { name: 'boom', pitch: -3 }, spread: { name: 'zap', pitch: -10 } },
  urgent(state, colony) {
    if (colony.owner !== 'us') return null;
    if (colony.missiles.some(({ side }) => side !== 'us')) return colony.alert ? 'Turrets are firing as fast as they can.' : 'Missiles! Red alert makes the turrets faster.';
    const coming = state.belt.journeys.some(({ id, kind, to, side }) => kind === 'missiles' && to === colony.rock && side !== 'us' && !missesUs(state, id));
    if (coming) return 'Missiles are coming. They land where the rings are.';
    // Before their first answer there is still time to get ready for it.
    const { annex, sent, next } = state.barrage, ready = silos(colony) > 1 && colony.buildings.some(isTurret);
    return annex !== null && state.storm.phase === 'shut' && sent === 0 && !ready && next - state.tick < WARNS * DAY ? `The Annex fires on day ${firesOn(state)}. A pop gun and a spare silo would help.` : null;
  },
};
