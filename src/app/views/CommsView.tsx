/** Rivals: their trust, their orders, truces, deals and the agent. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { View } from './view';

function CommsPanel(): ReactElement { return <div className="slot" />; }

export const commsView: View<'board'> = {
  id: 'comms',
  button: { name: 'Comms', icon: 'comms' },
  scene: 'board',
  Panel: CommsPanel,
};
