/** The two places on the last map that are nobody's to settle: the courthouse, and Helion's ship. */
import type { ReactElement } from 'react';
import { guardShips, whoComes } from '@game/court';
import { beltRock } from '@game/belt';
import type { GameState, Rival } from '@game/state';
import { mapArt } from '@render/pictures';
import type { Session } from '../Session';
import { shortOf } from '../story/who';
import { Card } from './Card';
import { canMove, MoveButton } from './moving';

const names = (state: GameState, who: readonly Rival[]): string => who.map((each) => shortOf(each, state)).join(' and ');
/** Who will be there, on which side, as things stand. */
function awaits(state: GameState): readonly ReactElement[] {
  const { beside, against } = whoComes(state), foes = against.filter((who) => who !== 'kryll');
  return [
    <p key="guard" className="amber">{guardShips(state)} of Vex’s ships guard it{foes.length === 0 ? '' : `, and ${names(state, foes)} will come to stop us`}.</p>,
    <p key="friends" className={beside.length === 0 ? '' : 'green'}>{beside.length === 0 ? 'Nobody will come to help. Friends trust us 3 or more.' : `${names(state, beside).replace(/^the/, 'The')} will come to help.`}</p>,
  ];
}

export function CourtCard({ session, rock, close }: { readonly session: Session; readonly rock: number; readonly close: () => void }): ReactElement | null {
  const { state } = session, { court: { phase } } = state, spot = beltRock(state, rock);
  if (spot === undefined) return null;
  const flies = canMove(state);
  return (
    <Card look={mapArt(spot)} title={spot.name} actions={
      <>
        <button type="button" className="go dim" onClick={close}>Close</button>
        {phase === 'way' && !flies && <button type="button" className="go" onClick={() => { session.open('comms'); }}>Comms</button>}
        {flies && phase === 'way' && <MoveButton main session={session} beside={rock} name="Take the rock there" />}
        {phase === 'door' && <button type="button" className="go" onClick={() => { session.toDoor(); }}>Down to the record</button>}
      </>
    }>
      {phase === 'way' ? <>{awaits(state)}{state.burn.flight === null && !flies && <p>The rock has to go there itself. It needs an engine.</p>}</> : phase === 'guard' ? <p className="red">The guard is out. They are all over Anvil.</p> : phase === 'door' ? <p>We are at the door. It is open.</p> : <p>The door is open, and the shelf is empty.</p>}
    </Card>
  );
}

export function BuyerCard({ session, rock, close }: { readonly session: Session; readonly rock: number; readonly close: () => void }): ReactElement | null {
  const spot = beltRock(session.state, rock), flies = canMove(session.state);
  if (spot === undefined) return null;
  return (
    <Card look={mapArt(spot)} title={spot.name} actions={
      <>
        <button type="button" className="go dim" onClick={close}>Close</button>
        {flies && <MoveButton main session={session} beside={rock} name="Take the rock there" />}
      </>
    }>
      <p>They will not come any closer. They have seen the neighbours.</p>
      {!flies && session.state.burn.flight === null ? <p className="amber">The rock has to go there itself. It needs an engine.</p> : null}
    </Card>
  );
}
