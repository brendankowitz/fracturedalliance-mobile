/** The harbour on the map. Nobody trades with it, and nobody attacks it from afar: the whole rock flies there. */
import type { ReactElement } from 'react';
import { harbourRock, isAtHarbour } from '@game/harbour';
import { nameOf } from '../tells/belt';
import type { Session } from '../Session';
import { Card } from './Card';
import { canMove, MoveButton } from './moving';

export function HarbourCard({ session, rock, close }: { readonly session: Session; readonly rock: number; readonly close: () => void }): ReactElement {
  const { state } = session, there = isAtHarbour(state), { phase } = state.harbour;
  return (
    <Card look="map-harbour" title={nameOf(state, rock)} actions={
      <>
        <button type="button" className="go dim" onClick={close}>Close</button>
        <button type="button" className="go dim" onClick={() => { session.visit(rock); }}>Have a look</button>
        {!there && canMove(state) && <MoveButton session={session} beside={rock} name="Move the rock" main />}
        {phase === 'gate' && <button type="button" className="go" onClick={() => { session.open('dock'); }}>To the gate</button>}
      </>
    }>
      <p>The ships that come for us are from here. Wren takes no gifts, and signs nothing.</p>
      <p className={there ? 'green' : 'amber'}>{there ? 'We lie beside it.' : canMove(state) ? 'The whole rock can fly there.' : state.burn.flight?.beside === rock ? 'We are on our way there.' : state.burn.flight !== null ? 'We are under way.' : 'The whole rock has to fly there. That needs a rock engine.'}</p>
    </Card>
  );
}
/** Whether this is it, and not yet a part of our own place. */
export const isTheHarbour = (session: Session, rock: number): boolean => harbourRock(session.state)?.id === rock && session.state.harbour.phase !== 'over';
