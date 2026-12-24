/** Our ships: the dock while it is quiet, and what we call to them while they fight. */
import { useEffect, type ReactElement } from 'react';
import { battleAt } from '@game/fleet';
import { isWar } from '@game/raid';
import { underAttack, type Colony, type GameState } from '@game/state';
import type { Session } from '../Session';
import { battleLine } from '../tells/fleet';
import { BattlePanel } from './BattlePanel';
import { Dock } from './Dock';
import './fleet.css';
import { tapSky } from './RockView';
import type { View } from './view';

/** Where there is fighting now: wherever our ships are, or over a rock of ours that they are leaving to its turrets. */
const fighting = (state: GameState): Colony | undefined => battleAt(state) ?? state.rocks.find((colony) => colony.owner === 'us' && underAttack(colony) && colony.ships.length > 0);

function FleetPanel({ session }: { readonly session: Session }): ReactElement {
  const battle = fighting(session.state), rock = battle?.rock ?? 0;
  // The picture goes wherever the fighting is, and home again after it.
  useEffect(() => { session.turnTo(rock); }, [session, rock]);
  useEffect(() => () => { if (session.colony.owner !== 'us') session.turnTo(0); }, [session]);
  return <div className="slot fleet">{battle === undefined ? <Dock session={session} /> : <BattlePanel session={session} colony={battle} />}</div>;
}

export const fleetView: View<'board'> = {
  id: 'fleet',
  button: { name: 'Fleet', icon: 'fleet' },
  scene: 'board',
  Panel: FleetPanel,
  tap: tapSky,
  hint({ state }) {
    const battle = fighting(state);
    return battle === undefined ? 'Drag a part onto the ship, or tap it.' : battleLine(state, battle);
  },
  wants: (state) => isWar(state) && fighting(state) !== undefined,
};
