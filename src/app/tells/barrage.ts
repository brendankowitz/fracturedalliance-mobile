import type { Tells } from './tells';

export const barrageTells: Tells = {
  notes: {
    loaded: () => 'Loaded. They are very excited down there.',
    launched: (event) => (event.side === 'us' ? 'Missiles away!' : 'Missiles are coming! The rings show where.'),
    spread: () => 'The fire is spreading.',
    salvoOver: ({ salvo }) => (salvo.side === 'us' ? null : salvo.down === salvo.size ? 'Our turrets got every one!' : salvo.down > 0 ? `Our turrets got ${salvo.down} of ${salvo.size}.` : null),
  },
  cues: { loaded: { name: 'place' }, launched: { name: 'siren', pitch: -3 }, landed: { name: 'boom', pitch: -3 }, spread: { name: 'zap', pitch: -10 } },
  urgent(state, colony) {
    if (colony.owner !== 'us') return null;
    if (colony.missiles.some(({ side }) => side !== 'us')) return colony.alert ? 'Turrets are firing as fast as they can.' : 'Missiles! Red alert makes the turrets faster.';
    return state.belt.journeys.some(({ kind, to, side }) => kind === 'missiles' && to === colony.rock && side !== 'us') ? 'Missiles are coming. They land where the rings are.' : null;
  },
};
