/** Rivals. Each half of the panel is in a file of its own. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { Session } from '../Session';
import { OrdersPanel } from './OrdersPanel';
import { RelationsPanel } from './RelationsPanel';
import type { View } from './view';

function CommsPanel({ session }: { readonly session: Session }): ReactElement {
  return <div className="slot"><OrdersPanel session={session} /><RelationsPanel session={session} /></div>;
}

export const commsView: View<'board'> = {
  id: 'comms',
  button: { name: 'Comms', icon: 'comms' },
  scene: 'board',
  Panel: CommsPanel,
};
