import type { CSSProperties, ReactElement } from 'react';
import { stored, supply } from '@game/colony';
import { DAY, ORE } from '@game/content';
import { isCare } from '@game/glue';
import { goalOf } from '@game/goal';
import { aboard, askOf, MISSES } from '@game/quick';
import { crewOf, goingOf, stayCost } from '@game/owned';
import { SUPPER } from '@game/patches';
import { contractOf, dayOf, deadlineOf, type GameState } from '@game/state';
import { hauler, staysFor } from '@game/trade';
import { seamArt, urlOf } from '@render/pictures';
import { raidWatch } from '../advice';
import { banked, signed } from '../money';
import type { Session } from '../Session';
import { tired } from '../tells/owned';
import { Icon, type IconName } from './icons';
import { Orders } from './Orders';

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

/** Where everything is ours: who leaves with the next hauler, and what would keep them. */
function Leavers({ state }: { readonly state: GameState }): ReactElement {
  const { answer } = state.owned, { lack, crew: want } = goingOf(state), many = lack + want, crew = tired(state), kind = crewOf(state)?.kind, clock = hauler(state), [anvil] = state.rocks, { air, water } = supply(state, anvil);
  const others = answer === 'paid' ? 'They are paid to stay' : answer === 'closed' ? 'Their building is closed' : anvil.people === 0 ? 'Everybody is at the light' : `${crew === null ? 'Nobody has work' : `With the ${crew.who}`}, or pay ${stayCost(state)} cr`;
  return (
    <div className="orders">
      <div className={`tag ${answer !== null && lack === 0 ? 'full' : clock.docked && staysFor(state) <= 2 * DAY ? 'warns' : 'late'}`} data-testid="leavers">
        <span>{kind !== undefined && <img src={urlOf(`icon-${kind}`)} alt="" />}<b>{many === 0 ? 'Nobody leaves' : many === 1 ? '1 leaves' : `${many} leave`}</b></span>
        <small>{lack > 0 ? `${lack} for want of ${air < water ? 'air' : 'water'}${want === 0 || crew === null ? '' : `, ${want} with the ${crew.who}`}` : others}</small>
      </div>
    </div>
  );
}

/** In the open belt: which hauler, how soon, and what it asks for. */
function Haulers({ session: { state, colony } }: { readonly session: Session }): ReactElement {
  const { quick } = state, clock = hauler(state), ask = askOf(state, quick.hauler), hold = aboard(state), have = clock.docked ? hold.all : stored(colony);
  const some = ask.some === null ? 0 : clock.docked ? hold.some : colony.stores[ask.some.ore], left = Math.ceil((clock.docked ? staysFor(state) : clock.ticks) / DAY);
  // Beside an ore of its own and a raid there is no room for the words on a narrow phone.
  const crates = ask.some !== null ? `${have} of ${ask.crates}` : clock.docked ? `${have} of ${ask.crates} aboard` : `Wants ${ask.crates}, have ${have}`;
  return (
    <>
      <div className="lamps" role="img" aria-label={`${MISSES - quick.missed} of ${MISSES} misses left`}>{Array.from({ length: MISSES }, (_, n) => <i key={n} className={n < MISSES - quick.missed ? 'lit' : ''} />)}</div>
      <div className={`goal ask ${quick.full ? 'full' : clock.docked && left <= 2 ? 'late' : ''}`} data-testid="ask">
        <div style={{ width: `${Math.min(100, (have / ask.crates) * 100)}%` }} />
        <span>{quick.full ? 'Full. Thank you, says Helion' : <>{crates}{ask.some !== null && <em className={some >= ask.some.crates ? 'green' : 'amber'}><img src={urlOf(`icon-${seamArt(ask.some.ore)}`)} alt={ORE[ask.some.ore].name} />{some}/{ask.some.crates}</em>}</>}</span>
      </div>
    </>
  );
}

export function Header({ session }: { readonly session: Session }): ReactElement {
  const { state, home: colony } = session, goal = goalOf(state), deadline = deadlineOf(state), s = supply(state, colony), ships = contractOf(state).goal.kind === 'ship';
  const balance = banked(state), left = deadline - dayOf(state), raid = raidWatch(state);
  const quick = state.mode === 'quick', { scenario } = state.quick, { visit } = state.patches, comes = scenario === 'patches' ? (visit % SUPPER === 0 ? 'Supper' : `${SUPPER - visit % SUPPER} to supper`) : `Hauler ${scenario === 'owned' ? state.owned.seen + 1 : state.quick.hauler}`, clock = hauler(state), wait = Math.ceil((clock.docked ? staysFor(state) : clock.ticks) / DAY);
  return (
    <header className="metal top">
      <div className="readouts">
        {quick ? <div className={`led ${clock.docked ? 'green' : 'amber'}`}><small>{comes}</small><b data-testid="hauler">{wait}</b><i>{wait === 1 ? 'day' : 'days'} {clock.docked ? 'left' : 'away'}</i></div>
          : <div className={`led ${left < 15 ? 'red' : 'amber'}`}><small>Day</small><b data-testid="day">{Math.min(deadline, dayOf(state))}</b><i>{Number.isFinite(deadline) ? `of ${deadline}` : 'no hurry'}</i></div>}
        <button type="button" className="led green purse" aria-haspopup="dialog" onClick={() => { session.setMoney(true); }}><small>Credits{state.crewUnpaid && <span className="red"> Unpaid</span>}</small><b data-testid="credits">{Math.floor(state.credits).toLocaleString('en')}</b><i className={balance < 0 ? 'red' : ''}>{signed(balance)} a day</i></button>
        <button type="button" className="key small" aria-label="Menu" onClick={() => { session.setMenu(true); }}><Icon name="menu" /></button>
      </div>
      <div className="progress">
        {scenario === 'patches' ? <Orders state={state} /> : scenario === 'owned' ? <Leavers state={state} /> : quick ? <Haulers session={session} /> : <div className="goal" role="progressbar" aria-label={ships ? 'Crates shipped' : 'Goal'} aria-valuenow={goal.done} aria-valuemax={goal.of}>
          <div style={{ width: `${Math.min(100, (goal.done / goal.of) * 100)}%` }} />
          <span data-testid="shipped">{goal.text}</span>
        </div>}
        {raid !== null && <div className={`raid ${raid.near ? 'near' : ''} ${raid.part === undefined ? '' : isCare(state) ? 'slip glue' : 'slip'}`} style={raid.part === undefined ? undefined : { '--part': raid.part } as CSSProperties} data-testid="raid">{raid.text}</div>}
      </div>
      <div className="needs">
        <Need icon="power" name="Power" used={s.powerUsed} have={s.power} />
        <Need icon="crew" name="Workers" used={s.workersUsed} have={colony.people} />
        <Need icon="housing" name="Housing" used={colony.people} have={s.housing} />
        <Need icon="air" name="Air" used={colony.people} have={s.air} />
        <Need icon="water" name="Water" used={colony.people} have={s.water} />
      </div>
    </header>
  );
}
