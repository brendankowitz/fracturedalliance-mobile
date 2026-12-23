/** The belt map: scouting, settling, freight and sending a fleet. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { View } from './view';

function ScanPanel(): ReactElement { return <div className="slot" />; }

export const scanView: View<'map'> = {
  id: 'scan',
  button: { name: 'Scan', icon: 'scan' },
  scene: 'map',
  Panel: ScanPanel,
};
