/** Hulls, their parts, and the four calls in a battle. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { View } from './view';

function FleetPanel(): ReactElement { return <div className="slot" />; }

export const fleetView: View<'board'> = {
  id: 'fleet',
  button: { name: 'Fleet', icon: 'fleet' },
  scene: 'board',
  Panel: FleetPanel,
};
