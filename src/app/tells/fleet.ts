import { FLAGSHIP } from '@game/fleet';
import { CONTEMPT } from '@game/contempt';
import { inPieces } from '@game/belt';
import { onOurSide } from '@game/sides';
import { colonyAt, type Colony, type GameState } from '@game/state';
import { nameOf } from './belt';
import type { Tells } from './tells';

/** What is going on in a battle, in one line. The gunship says what it is about to do. */
export function battleLine(state: GameState, colony: Colony): string {
  const boss = colony.ships.find((ship) => ship.hull === 'contempt'), racks = colony.ships.some((ship) => ship.side === 'us' && ship.racks > 0), last = state.fleet.contempt?.act === 2;
  if (boss === undefined) return racks ? `Tap a ship to focus on it. Racks fire ${state.rules.rackVolleys === 1 ? 'once' : 'twice'}.` : 'Tap a ship to focus on it.';
  if (boss.mode === 'dying') return `${CONTEMPT} is coming apart!`;
  if (boss.mode === 'leave') return 'It is leaving to look at itself.';
  if (boss.vent > 0) return last ? 'Vents open! Only ships with twin guns get through its new plates!' : racks ? 'Its vents are open! Fire racks now!' : 'Its vents are open! Hit it now!';
  if (boss.charge > 0) return 'Lamps lit. A broadside is coming.';
  return 'Armoured. Wait for its vents to open.';
}

export const fleetTells: Tells = {
  notes: {
    shipBuilt: (event, state) => `${state.fleet.ships.find(({ id }) => id === event.ship)?.name ?? 'A new ship'} is ready to fly.`,
    shipLost: (event) => (event.name === FLAGSHIP ? 'Late Fee is gone. Helion will send another, with a bill.' : `We lost ${event.name}.`),
    fleetSent: () => 'The fleet is on its way.', fleetHome: () => 'The fleet is home.', withdrawn: () => 'Everyone is coming home.',
    fleetTurned: ({ rock }, state) => (colonyAt(state, rock) === undefined || inPieces(state, rock) ? `Nobody is left on ${nameOf(state, rock)}. The fleet is coming home.` : onOurSide(state, rock) ? 'They are on our side now. The fleet is coming home.' : 'The gunship is out, and there is a truce. The fleet is coming home.'),
    dented: (_, state) => (state.fleet.contempt?.act === 2 ? 'It runs off to weld on thicker plates. Next time only ships with twin guns will hurt it.' : 'It is hurt, and running!'),
  },
  cues: {
    shipFitted: { name: 'place' }, shipBuilt: { name: 'built' }, shipLost: { name: 'powerCut' }, fleetSent: { name: 'gate' }, fleetHome: { name: 'dock' }, fleetTurned: { name: 'gate', pitch: -5 }, withdrawn: { name: 'gate', pitch: -5 },
    rippled: { name: 'ripple' }, racks: { name: 'racks' }, broadside: { name: 'broadside' }, rocket: { name: 'zap', pitch: -7 }, rocketHit: { name: 'boom', pitch: 7 }, rammed: { name: 'boom', pitch: -2 },
    marked: { name: 'siren', pitch: -5 }, vented: { name: 'vents' }, dented: { name: 'wreck', pitch: -4 }, sunk: { name: 'wreck', pitch: -9 },
  },
};
