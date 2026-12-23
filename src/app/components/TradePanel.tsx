import { useEffect, useRef, useState, type ReactElement } from 'react';
import { hauler, stored, storeSize } from '@game/colony';
import { DAY, HAULER, LOAN, ORE, ORES, TANK, type Ore } from '@game/content';
import { canBorrow, priceOf } from '@game/step';
import { seamArt, urlOf } from '@render/pictures';
import type { Session } from '../Session';

const EVERY_MS = 85;

/** Loads one crate at once, then more for as long as it is held, at the same rate however slow the phone is. */
function Load({ session, ore, able }: { readonly session: Session; readonly ore: Ore; readonly able: boolean }): ReactElement {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = (): void => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const load = (crates: number): void => { if (!session.send({ type: 'load', ore, crates })) stop(); };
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

function Trend({ history }: { readonly history: readonly number[] }): ReactElement {
  const points = history.map((v, n) => `${(n / Math.max(1, history.length - 1)) * 60},${22 - ((v - 0.4) / 1.3) * 20}`).join(' ');
  return <svg className="trend" viewBox="0 0 60 24" aria-hidden="true"><path d="M0 12.8H60" /><polyline points={points} /></svg>;
}

type Deal = 'air' | 'water' | 'loan';

export function TradePanel({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, clock = hauler(state), here = clock.docked, owed = state.loan.owed;
  // Money is never spent, nor crates promised, on the first tap. An offer that ends takes its question with it.
  const [sure, setSure] = useState<Deal | null>(null), tanks = here && state.credits >= TANK.cost, lends = canBorrow(state);
  if (sure !== null && !(sure === 'loan' ? lends : tanks)) setSure(null);
  const ask = (deal: Deal): void => {
    if (sure === deal) session.send(deal === 'loan' ? { type: 'loan' } : { type: 'tank', of: deal });
    setSure(sure === deal ? null : deal);
  };
  const tank = (of: 'air' | 'water', name: string): ReactElement => (
    <button type="button" className={`go ${sure === of ? 'hot' : 'dim'}`} disabled={!tanks} onClick={() => { ask(of); }}>
      {sure === of ? <>Pay {TANK.cost} cr?<small>{name} for {TANK.people} people, {TANK.days} days</small></> : <>{name} tank<small>{TANK.cost} cr, {TANK.days} days</small></>}
    </button>
  );
  const wait = Math.ceil((here ? HAULER.stays * DAY - clock.ticks : clock.ticks) / DAY);
  return (
    <section className="trade" aria-label="Trade">
      <div className="led row"><b className={here ? 'green' : 'amber'}>{here ? 'Hauler docked' : 'No hauler'}</b><span>{here ? 'leaves' : 'arrives'} in {wait} {wait === 1 ? 'day' : 'days'}</span><span className="blue">Store {stored(state)}/{storeSize(state)}</span></div>
      {ORES.map((ore) => (
        <div className="ore" key={ore}>
          <img src={urlOf(`icon-${seamArt(ore)}`)} alt="" />
          <div className="words"><b>{ORE[ore].name}</b><span className={state.prices[ore].level >= 1 ? 'green' : 'red'}>{priceOf(state, ore).toFixed(1)} each</span></div>
          <Trend history={state.prices[ore].history} />
          <b className="count" data-testid={`stock-${ore}`}>{state.stores[ore]}</b>
          <Load session={session} ore={ore} able={here && state.stores[ore] > 0} />
        </div>
      ))}
      {owed > 0 && <p className="amber">The next {owed} crates repay Marlow. They still count.</p>}
      <div className="actions">
        {tank('air', 'Air')}
        {tank('water', 'Water')}
        <button type="button" className="go" data-testid="load-all" disabled={!here || stored(state) === 0} onClick={() => { for (const ore of ORES) session.send({ type: 'load', ore, crates: state.stores[ore] }); }}>Load all<small>{stored(state)} crates</small></button>
      </div>
      {lends && (
        <button type="button" className={`go whole ${sure === 'loan' ? 'hot' : 'dim'}`} onClick={() => { ask('loan'); }}>
          {sure === 'loan' ? `Really borrow ${LOAN.credits}?` : `Borrow ${LOAN.credits} from Marlow`}
          <small>{sure === 'loan' ? `Your next ${LOAN.crates} crates will earn nothing` : `Once only. Costs your next ${LOAN.crates} crates`}</small>
        </button>
      )}
    </section>
  );
}
