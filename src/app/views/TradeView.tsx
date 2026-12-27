/** Selling to the hauler, and what can be bought from it. */
import { useState, type ReactElement } from 'react';
import { stored, storeSize } from '@game/colony';
import { DAY, LOAN, ORE, ORES, TANK, type Ore } from '@game/content';
import { isOwned, stayCost, wantOut } from '@game/owned';
import { isPatches } from '@game/patches';
import { rest } from '@game/quick';
import { isTide } from '@game/tide';
import { askedFor, buyer, canBorrow, canBuy, canLoad, hauler, paidHere, staysFor } from '@game/trade';
import { seamArt, urlOf } from '@render/pictures';
import { Tabs } from '../components/Deck';
import { Load } from '../components/Load';
import { nameOfOrder } from '../components/Orders';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { shortOf } from '../story/who';
import { days } from '../tells/words';
import { tapRock } from './RockView';
import type { View } from './view';

const LOT = 5;
/** Five crates from Odo. Money is never spent on the first tap. */
function Buy({ session, ore }: { readonly session: Session; readonly ore: Ore }): ReactElement {
  const { asked, ask, forget } = useSure<'buy'>(), { state, colony, rock } = session, cost = askedFor(state, ore, LOT), able = canBuy(state, colony, ore, LOT);
  if (asked !== null && !able) forget();
  return (
    <button type="button" className={`go load ${asked === null ? 'dim' : 'hot'}`} disabled={!able} aria-label={`Buy ${LOT} ${ORE[ore].name}`} onClick={() => { ask('buy', () => { session.send({ type: 'buy', rock, ore, crates: LOT }); }); }}>
      {asked === null ? `Buy ${LOT}` : 'Sure?'}<small>{cost} cr</small>
    </button>
  );
}

/** One button for each ship that has landed. What is given to one is gone for the other, and the numbers say so before it is pressed. */
function Fill({ session }: { readonly session: Session }): ReactElement {
  const { state, colony } = session, { docked, ticks } = hauler(state);
  return (
    <div className="actions">
      {state.patches.orders.map((order, n) => {
        const left = order.crates - order.aboard, give = Math.min(left, colony.stores[order.ore]);
        return (
          <button type="button" key={order.who} className={`go ${give < left ? 'dim' : ''}`} data-testid={`fill-${n}`} disabled={!docked || give === 0} onClick={() => { session.send({ type: 'fillShip', order: n }); }}>
            {left === 0 ? `${nameOfOrder(order)}: full` : `${nameOfOrder(order)}: ${left} ${ORE[order.ore].name.toLowerCase()}`}<small>{left === 0 ? 'Thank you' : !docked ? `Land in ${days(ticks)}` : give === 0 ? 'You have none' : give < left ? `Give the ${give} you have` : 'Fill it'}</small>
          </button>
        );
      })}
    </div>
  );
}

/** Pays whoever would leave with the next hauler. */
function Keep({ session }: { readonly session: Session }): ReactElement {
  const { asked, ask } = useSure<'keep'>(), { state } = session, cost = stayCost(state), many = wantOut(state), { paid } = state.owned;
  return (
    <button type="button" className={`go whole ${asked === null ? '' : 'hot'}`} data-testid="keep" disabled={paid || state.credits < cost} onClick={() => { ask('keep', () => { session.send({ type: 'keepPeople' }); }); }}>
      {paid ? 'They stay' : asked === null ? `Pay ${many === 1 ? 'the 1 who wants' : `the ${many} who want`} to leave` : `Really pay ${cost}?`}<small>{paid ? 'Until the hauler after this one' : `${cost} cr, and more the next time`}</small>
    </button>
  );
}

function Trend({ history }: { readonly history: readonly number[] }): ReactElement {
  const points = history.map((v, n) => `${(n / Math.max(1, history.length - 1)) * 60},${22 - ((v - 0.4) / 1.3) * 20}`).join(' ');
  return <svg className="trend" viewBox="0 0 60 24" aria-hidden="true"><path d="M0 12.8H60" /><polyline points={points} /></svg>;
}

type Deal = 'air' | 'water' | 'loan';

function TradePanel({ session }: { readonly session: Session }): ReactElement {
  const { state, colony, rock } = session, clock = hauler(state), here = canLoad(state, colony), to = buyer(state, colony), owed = state.loan.owed, quick = state.mode === 'quick';
  const [side, setSide] = useState<'load' | 'buy'>('load'), wanted = state.quick.scenario === null && quick && here && !state.quick.full ? rest(state, colony) : null;
  // The engines want the ember of the great tide. Whoever means to sell it can, with the button next to it.
  const kept = isTide(state), all = ORES.filter((ore) => !(kept && ore === 'ember')), count = all.reduce((sum, ore) => sum + colony.stores[ore], 0);
  const patches = isPatches(state), buying = quick && side === 'buy', asks = quick && !patches && state.quick.scenario === null && here && !state.quick.full;
  // Money is never spent, nor crates promised, on the first tap. An offer that ends takes its question with it.
  const { asked: sure, ask, forget } = useSure<Deal>(), tanks = here && state.credits >= TANK.cost, lends = canBorrow(state);
  if (sure !== null && !(sure === 'loan' ? lends : tanks)) forget();
  const offer = (deal: Deal): void => { ask(deal, () => { session.send(deal === 'loan' ? { type: 'loan' } : { type: 'tank', rock, of: deal }); }); };
  const tank = (of: 'air' | 'water', name: string): ReactElement => (
    <button type="button" className={`go ${sure === of ? 'hot' : 'dim'}`} disabled={!tanks} onClick={() => { offer(of); }}>
      {sure === of ? <>Pay {TANK.cost} cr?<small>{name} for {TANK.people} people, {TANK.days} days</small></> : <>{name} tank<small>{TANK.cost} cr, {TANK.days} days</small></>}
    </button>
  );
  const wait = Math.ceil((here ? staysFor(state) : clock.ticks) / DAY);
  return (
    <section className="trade" aria-label="Trade">
      {quick && <Tabs names={{ load: to === 'odo' ? 'Sell to Odo' : 'Load the hauler', buy: `Odo has ${state.quick.stock}` }} open={side} choose={setSide} />}
      {!quick && <div className="led row"><b className={to === null ? 'amber' : 'green'}>{here ? 'Hauler docked' : to === 'odo' ? `${shortOf('hollum', state)} is buying` : 'No hauler'}</b><span>{here ? 'leaves' : 'arrives'} in {wait} {wait === 1 ? 'day' : 'days'}</span><span className="blue">Store {stored(colony)}/{storeSize(colony)}</span></div>}
      {ORES.map((ore) => (
        <div className="ore" key={ore}>
          <img src={urlOf(`icon-${seamArt(ore)}`)} alt="" />
          <div className="words"><b>{ORE[ore].name}</b><span className={state.prices[ore].level >= 1 ? 'green' : 'red'}>{(buying ? askedFor(state, ore, LOT) / LOT : paidHere(state, colony, ore)).toFixed(1)} each</span></div>
          <Trend history={state.prices[ore].history} />
          <b className="count" data-testid={`stock-${ore}`}>{colony.stores[ore]}</b>
          {buying ? <Buy session={session} ore={ore} /> : <Load session={session} label={`Load ${ORE[ore].name}`} missing={to === null ? 'No hauler' : 'None'} able={to !== null && colony.stores[ore] > 0} load={(crates) => session.send({ type: 'load', rock, ore, crates })} />}
        </div>
      ))}
      {owed > 0 && <p className="amber">{owed === 1 ? 'The next crate repays Marlow. It still counts.' : `The next ${owed} crates repay Marlow. They still count.`}</p>}
      {patches && !buying && <Fill session={session} />}
      <div className="actions">
        {(!patches || buying) && tank('air', 'Air')}
        {(!patches || buying) && tank('water', 'Water')}
        {asks ? (
          <button type="button" className="go" data-testid="give" disabled={wanted === null} onClick={() => { for (const { ore, crates } of wanted ?? []) session.send({ type: 'load', rock, ore, crates }); }}>Fill it<small>{wanted === null ? 'Not enough yet' : `${wanted.reduce((sum, load) => sum + load.crates, 0)} crates`}</small></button>
        ) : (
          <button type="button" className="go" data-testid="load-all" disabled={to === null || count === 0} onClick={() => { for (const ore of all) session.send({ type: 'load', rock, ore, crates: colony.stores[ore] }); }}>{to === 'odo' ? 'Sell all' : 'Load all'}<small>{kept ? 'Ember stays' : state.tab > 0 ? 'Half to the tab' : `${count} crates`}</small></button>
        )}
      </div>
      {isOwned(state) && <Keep session={session} />}
      {lends && (
        <button type="button" className={`go whole ${sure === 'loan' ? 'hot' : 'dim'}`} onClick={() => { offer('loan'); }}>
          {sure === 'loan' ? `Really borrow ${LOAN.credits}?` : `Borrow ${LOAN.credits} from Marlow`}
          <small>{sure === 'loan' ? `Your next ${LOAN.crates} crates will earn nothing` : `Once only. Costs your next ${LOAN.crates} crates`}</small>
        </button>
      )}
    </section>
  );
}

export const tradeView: View<'board'> = { id: 'trade', button: { name: 'Trade', icon: 'trade' }, scene: 'board', tall: true, Panel: TradePanel, tap: tapRock };
