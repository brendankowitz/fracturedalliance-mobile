import type { ReactElement } from 'react';
import { rent, supply, upkeep } from '@game/colony';
import { contractOf, dayOf } from '@game/state';
import type { Session } from '../Session';
import { raidWatch } from '../story';
import { Icon, type IconName } from './icons';

function Need({ icon, name, used, have }: { readonly icon: IconName; readonly name: string; readonly used: number; readonly have: number }): ReactElement {
  const state = used > have ? 'short' : used === have ? 'tight' : 'fine';
  return (
    <div className={`need ${state}`} data-testid={`need-${icon}`}>
      <Icon name={icon} />
      <span><b>{used}</b>/{have}</span>
      <small>{name}</small>
    </div>
  );
}

export function Header({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, { goal, deadline } = contractOf(state), s = supply(state), balance = rent(state) - upkeep(state);
  const left = deadline - dayOf(state), raid = raidWatch(state);
  return (
    <header className="metal top">
      <div className="readouts">
        <div className={`led ${left < 15 ? 'red' : 'amber'}`}><small>Day</small><b data-testid="day">{Math.min(deadline, dayOf(state))}</b><i>of {deadline}</i></div>
        <div className="led green"><small>Credits</small><b data-testid="credits">{Math.floor(state.credits).toLocaleString('en')}</b><i className={balance < 0 ? 'red' : ''}>{balance < 0 ? '−' : '+'}{Math.abs(balance)} a day</i></div>
        <button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button>
      </div>
      <div className="progress">
        <div className="goal" role="progressbar" aria-label="Crates shipped" aria-valuenow={state.shipped} aria-valuemax={goal}>
          <div style={{ width: `${Math.min(100, (state.shipped / goal) * 100)}%` }} />
          <span data-testid="shipped">Shipped {state.shipped} of {goal} crates</span>
        </div>
        {raid !== null && <div className={`raid ${raid.near ? 'near' : ''}`} data-testid="raid">{raid.text}</div>}
      </div>
      <div className="needs">
        <Need icon="power" name="Power" used={s.powerUsed} have={s.power} />
        <Need icon="crew" name="Workers" used={s.workersUsed} have={state.people} />
        <Need icon="housing" name="Housing" used={state.people} have={s.housing} />
        <Need icon="air" name="Air" used={state.people} have={s.air} />
        <Need icon="water" name="Water" used={state.people} have={s.water} />
      </div>
    </header>
  );
}
