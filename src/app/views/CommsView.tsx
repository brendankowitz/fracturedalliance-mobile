/** Rivals: all three at once, or one of them close up. Each half of the panel is in a file of its own. */
import { useState, type ReactElement } from 'react';
import { openCalls } from '@game/relations';
import type { Session } from '../Session';
import { RelationsPanel, type Talking } from './RelationsPanel';
import type { View } from './view';
import './comms.css';

function CommsPanel({ session }: { readonly session: Session }): ReactElement {
  const [talking, talk] = useState<Talking>(null);
  return <RelationsPanel session={session} talking={talking} talk={talk} />;
}

export const commsView: View<'board'> = {
  id: 'comms',
  button: { name: 'Comms', icon: 'comms' },
  rings: ({ state }) => openCalls(state).length > 0,
  scene: 'board',
  tall: true,
  Panel: CommsPanel,
};
