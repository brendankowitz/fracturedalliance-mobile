/** The court on the map, in the contracts of the new story that end there. */
import type { ReactElement } from 'react';
import { beltRock } from '@game/belt';
import { fleetDays, sailors, stuck } from '@game/fleet';
import { contractOf } from '@game/state';
import { daysToHearing, posts } from '@game/storm';
import { mapArt } from '@render/pictures';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { taleWords } from '../story/told';
import { days } from '../tells/words';
import { DAY } from '@game/content';
import { Card } from './Card';

export function StormCard({ session, rock, close }: { readonly session: Session; readonly rock: number; readonly close: () => void }): ReactElement | null {
  const { state } = session, { storm: { phase, guards, how } } = state, spot = beltRock(state, rock), from = session.looks.map.from ?? 0, { asked, ask } = useSure<'attack'>(String(from)), arms = contractOf(state).storm ?? 'ships', { card, buttons } = taleWords().STORM;
  if (spot === undefined) return null;
  const trouble = stuck(state, from, rock), going = sailors(state, from);
  return (
    <Card look={mapArt(spot)} title={spot.name} actions={
      <>
        <button type="button" className="go dim" onClick={close}>Close</button>
        {phase !== 'open' && <button type="button" className="go dim" onClick={() => { session.visit(rock); }}>Have a look</button>}
        {phase === 'choice' && <button type="button" className="go" data-testid="to-choice" onClick={() => { session.weigh('ways'); }}>Decide</button>}
        {phase === 'guard' && arms === 'ships' && (
          <button type="button" className={`go wide ${asked === null ? '' : 'hot'}`} data-testid="attack" disabled={trouble !== null} onClick={() => { ask('attack', () => { session.send({ type: 'sendFleet', from, to: rock }); close(); }); }}>
            {asked === null ? 'Attack' : 'Really attack?'}<small>{trouble ?? `${going.length} go, ${days(fleetDays(state, from, rock, going) * DAY)}`}</small>
          </button>
        )}
        {phase === 'guard' && arms === 'missiles' && <button type="button" className="go" onClick={() => { session.open('barrage'); }}>Silos</button>}
        {phase === 'open' && <button type="button" className="go" data-testid="enter" onClick={() => { session.enter(); }}>{buttons.enter}</button>}
      </>
    }>
      {phase === 'asked' ? <><p>{card.asked}</p><p className="amber">They will see us in {days(daysToHearing(state) * DAY)}.</p></>
        : phase === 'guard' ? <><p>{card[arms]}</p><p className="amber">{arms === 'ships' ? `${guards} still to beat.` : `${posts(state)} still standing.`}</p></>
        : <p>{phase === 'choice' ? card.choice : phase === 'open' ? (how === 'asked' ? card.asked_open : card.open) : card.shut}</p>}
    </Card>
  );
}
