/** Selling to the hauler, and what can be bought from it. */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { stored, storeSize } from '@game/colony';
import { DAY, LOAN, ORE, ORES, TANK, type Ore } from '@game/content';
import { rest } from '@game/quick';
import { askedFor, buyer, canBorrow, canBuy, canLoad, hauler, paidHere } from '@game/trade';
import { seamArt, urlOf } from '@render/pictures';
import { Tabs } from '../components/Deck';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { tapRock } from './RockView';
import type { View } from './view';

const EVERY_MS = 85;

/** Loads one crate at once, then more for as long as it is held, at the same rate however slow the phone is. */
function Load({ session, ore, able }: { readonly session: Session; readonly ore: Ore; readonly able: boolean }): ReactElement {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = (): void => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const load = (crates: number): void => { if (!session.send({ type: 'load', rock: session.rock, ore, crates })) stop(); };
  const hold = (): void => {
    stop();
    const start = performance.now();
    let loaded = 1;
    timer.current = setInterval(() => {
      const due = 1 + Math.floor((performance.now() - start) / EVERY_MS), crates = due - loaded;
      loaded = due;
      if (crates > 0) load(crates);
    }, EVERY_MS);
    load(1);
  };
  return (
    <button type="button" className="go load" disabled={!able} aria-label={`Load ${ORE[ore].name}`}
      onPointerDown={(e) => {
        // A touch belongs to the button it began on, so it would never be seen to leave.
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        hold();
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => { e.preventDefault(); }}
      // From a keyboard there is no pointer to hold.
      onClick={(e) => { if (e.detail === 0) load(1); }}>Load</button>
  );
}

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

function Trend({ history }: { readonly history: readonly number[] }): ReactElement {
  const points = history.map((v, n) => `${(n / Math.max(1, history.length - 1)) * 60},${22 - ((v - 0.4) / 1.3) * 20}`).join(' ');
  return <svg className="trend" viewBox="0 0 60 24" aria-hidden="true"><path d="M0 12.8H60" /><polyline points={points} /></svg>;
}

type Deal = 'air' | 'water' | 'loan';

function TradePanel({ session }: { readonly session: Session }): ReactElement {
  const { state, colony, rock } = session, clock = hauler(state), here = canLoad(state, colony), to = buyer(state, colony), owed = state.loan.owed, quick = state.mode === 'quick';
  const [side, setSide] = useState<'load' | 'buy'>('load'), wanted = quick && here && !state.quick.full ? rest(state, colony) : null;
  const buying = quick && side === 'buy', asks = quick && here && !state.quick.full;
  // Money is never spent, nor crates promised, on the first tap. An offer that ends takes its question with it.
  const { asked: sure, ask, forget } = useSure<Deal>(), tanks = here && state.credits >= TANK.cost, lends = canBorrow(state);
  if (sure !== null && !(sure === 'loan' ? lends : tanks)) forget();
  const offer = (deal: Deal): void => { ask(deal, () => { session.send(deal === 'loan' ? { type: 'loan' } : { type: 'tank', rock, of: deal }); }); };
  const tank = (of: 'air' | 'water', name: string): ReactElement => (
    <button type="button" className={`go ${sure === of ? 'hot' : 'dim'}`} disabled={!tanks} onClick={() => { offer(of); }}>
      {sure === of ? <>Pay {TANK.cost} cr?<small>{name} for {TANK.people} people, {TANK.days} days</small></> : <>{name} tank<small>{TANK.cost} cr, {TANK.days} days</small></>}
    </button>
  );
  const wait = Math.ceil((here ? state.rules.haulerStays * DAY - clock.ticks : clock.ticks) / DAY);
  return (
    <section className="trade" aria-label="Trade">
      {quick && <Tabs names={{ load: to === 'odo' ? 'Sell to Odo' : 'Load the hauler', buy: `Odo has ${state.quick.stock}` }} open={side} choose={setSide} />}
      {!quick && <div className="led row"><b className={to === null ? 'amber' : 'green'}>{here ? 'Hauler docked' : to === 'odo' ? 'Odo is buying' : 'No hauler'}</b><span>{here ? 'leaves' : 'arrives'} in {wait} {wait === 1 ? 'day' : 'days'}</span><span className="blue">Store {stored(colony)}/{storeSize(colony)}</span></div>}
      {ORES.map((ore) => (
        <div className="ore" key={ore}>
          <img src={urlOf(`icon-${seamArt(ore)}`)} alt="" />
          <div className="words"><b>{ORE[ore].name}</b><span className={state.prices[ore].level >= 1 ? 'green' : 'red'}>{(buying ? askedFor(state, ore, LOT) / LOT : paidHere(state, colony, ore)).toFixed(1)} each</span></div>
          <Trend history={state.prices[ore].history} />
          <b className="count" data-testid={`stock-${ore}`}>{colony.stores[ore]}</b>
          {buying ? <Buy session={session} ore={ore} /> : <Load session={session} ore={ore} able={to !== null && colony.stores[ore] > 0} />}
        </div>
      ))}
      {owed > 0 && <p className="amber">The next {owed} crates repay Marlow. They still count.</p>}
      <div className="actions">
        {tank('air', 'Air')}
        {tank('water', 'Water')}
        {asks ? (
          <button type="button" className="go" data-testid="give" disabled={wanted === null} onClick={() => { for (const { ore, crates } of wanted ?? []) session.send({ type: 'load', rock, ore, crates }); }}>Fill it<small>{wanted === null ? 'Not enough yet' : `${wanted.reduce((sum, load) => sum + load.crates, 0)} crates`}</small></button>
        ) : (
          <button type="button" className="go" data-testid="load-all" disabled={to === null || stored(colony) === 0} onClick={() => { for (const ore of ORES) session.send({ type: 'load', rock, ore, crates: colony.stores[ore] }); }}>{to === 'odo' ? 'Sell all' : 'Load all'}<small>{stored(colony)} crates</small></button>
        )}
      </div>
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
