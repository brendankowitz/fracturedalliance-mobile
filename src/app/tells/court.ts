import { courtRock, isLast } from '@game/court';
import { enginesOn } from '@game/move';
import type { Tells } from './tells';

/** The way to the courthouse, and what happens at its door. */
export const courtTells: Tells = {
  notes: {
    guardRose: () => 'The guard is out. Everybody to a window.',
    courtHelps: () => 'Look up. Something is changing over there.',
    lastAct: ({ how }) => ({ ram: null, tell: 'The mast is on. The whole belt can hear us.', sell: 'The record is under the seat. Helion’s ship is on the map.' })[how],
  },
  cues: { guardRose: { name: 'siren' }, courtHelps: { name: 'gate', pitch: 3 }, atTheDoor: { name: 'dock', pitch: -4 }, lastAct: { name: 'gate', pitch: -5 } },
  calm(state) {
    const { court: { phase }, burn: { flight } } = state;
    if (!isLast(state) || courtRock(state) === undefined || flight !== null) return null;
    switch (phase) {
      case 'way': return enginesOn(state) === 0 ? 'Anvil has to fly to Tribunal. Build a rock engine.' : 'Open Scan, tap Tribunal, and take the whole rock there.';
      case 'door': return 'The clock has stopped counting. Go down when we are ready.';
      case 'tell': return 'Keep the turrets running. They want the mast.';
      case 'sell': return 'Open Scan, and take the rock to Helion’s ship.';
      case 'guard': case 'ram': return null;
    }
  },
};
