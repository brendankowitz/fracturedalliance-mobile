/** Where the credits come from and where they go. It lies behind the Credits box. */
import type { ReactElement, ReactNode } from 'react';
import { beltRock } from '@game/belt';
import { daily, fedHabitats, stored } from '@game/colony';
import { CANTEEN, ORE, TAB, UPKEEP } from '@game/content';
import { payFor } from '@game/orders';
import { isPatches, payOf } from '@game/patches';
import { DEALS } from '@game/relations';
import type { Colony, GameState } from '@game/state';
import { takings, waterLeft } from '@game/takings';
import { hauler, staysFor } from '@game/trade';
import { banked, dueOf, howToRaise, ours, rate, signed, whyRent, worstOff } from '../money';
import { CONDITIONS } from '../names';
import type { Session } from '../Session';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { days, lander, theTab } from '../tells/words';
import { nameOfOrder } from './Orders';
import { fromTop, useSheet } from './useSheet';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const nameOf = (state: GameState, { rock }: Colony): string => beltRock(state, rock)?.name ?? 'Anvil';

function Sum({ name, of, n, total = false, about = false }: { readonly name: string; readonly of?: ReactNode; readonly n: number; readonly total?: boolean; readonly about?: boolean }): ReactElement {
  return <li className={total ? 'total' : ''}><span>{name}{of !== undefined && <small>{of}</small>}</span><b className={n < 0 ? 'red' : n > 0 ? 'green' : ''}>{about && 'about '}{signed(n)}</b></li>;
}

/** Every day, on every rock. With more than one rock, each has a line to itself. */
function EachDay({ state }: { readonly state: GameState }): ReactElement {
  const rocks = ours(state), [only] = rocks;
  return (
    <ul className="sums">
      {rocks.length === 1 && only !== undefined ? [daily(state, only)].map(({ each, halved, rent, eating, canteen, running, upkeep }) => (
        [<Sum key="rent" name="Rent" of={`${count(only.people, 'person', 'people')}, ${rate(each)} each${halved ? ', halved' : ''}`} n={rent} />,
          only.buildings.some(({ kind }) => kind === 'canteen') && <Sum key="canteen" name="Canteen" of={fedHabitats(state, only).size > eating ? 'Too few people to fill the habitats yet' : `${count(eating, 'quiet habitat', 'quiet habitats')}, ${CANTEEN.spends} each`} n={canteen} />,
          <Sum key="upkeep" name="Upkeep" of={`${count(running, 'building', 'buildings')}, ${UPKEEP} each`} n={-upkeep} />]
      )) : rocks.map((colony) => {
        const { each, halved, rent, canteen, running, upkeep } = daily(state, colony);
        return <Sum key={colony.rock} name={atStart(nameOf(state, colony))} of={`${count(colony.people, 'person pays', 'people pay')} ${rate(each)}${halved ? ', halved' : ''}. ${canteen > 0 ? `Canteen ${canteen}. ` : ''}${count(running, 'building costs', 'buildings cost')} ${UPKEEP}.`} n={rent + canteen - upkeep} />;
      })}
      {dueOf(state) > 0 && <Sum name={`To ${theTab(state)}`} of="Half of a good day" n={-dueOf(state)} />}
      <Sum name="Every day" n={banked(state)} total />
    </ul>
  );
}

/** What is sold when the hauler is in, and to whom else. */
function AtHauler({ state }: { readonly state: GameState }): ReactElement {
  const [anvil] = state.rocks, crates = stored(anvil), { loan, relations, orders } = state, { store, bonus, deals, tab } = takings(state);
  const claim = loan.owed > 0 ? `. The first ${loan.owed === 1 ? 'repays' : `${loan.owed} repay`} Marlow` : deals.some(({ credits }) => credits > 0) ? ', less what deals take' : ', at today’s prices';
  return (
    <ul className="sums">
      <Sum name="Ore in store" of={`${count(crates, 'crate', 'crates')}${claim}${bonus > 0 ? `. ${bonus} of it for a full hold` : ''}`} n={Math.round(store)} about={store > 0} />
      {relations.deals.map(({ who, sent }, n) => {
        const terms = DEALS[who], name = `Deal with ${shortOf(who, state)}`, credits = Math.round(deals[n]?.credits ?? 0);
        return 'crates' in terms ? <Sum key={who} name={name} of={sent >= terms.crates ? 'All aboard' : `${terms.crates - sent} ${ORE[terms.ore].name.toLowerCase()} to go, you have ${anvil.stores[terms.ore]}`} n={credits} about={credits > 0} />
          : <Sum key={who} name={name} of={`Needs water for ${terms.spare} to spare, you ${hauler(state).docked ? '' : 'will '}have ${Math.max(0, waterLeft(state))}`} n={credits} />;
      })}
      {state.tab > 0 && <Sum name={`To ${theTab(state)}`} of={`You owe ${Math.ceil(state.tab)}. It takes half of these sales`} n={-Math.round(tab)} about={tab > 0} />}
      {orders.open.map((order) => <Sum key={order.id} name={`${atStart(shortOf(order.who, state))}’s order`} of={`${order.crates - order.sent} ${ORE[order.ore].name.toLowerCase()} to go, at any time${state.tab > 0 ? '. Half goes to the tab' : ''}`} n={payFor(order)} />)}
    </ul>
  );
}

/** Ships that pay for what they ordered, and for nothing else. */
function AtShips({ state }: { readonly state: GameState }): ReactElement {
  const { stores } = state.rocks[0], { ships, tab } = payOf(state);
  return (
    <ul className="sums">
      {state.patches.orders.map((order, n) => { const left = order.crates - order.aboard, pay = Math.round(ships[n] ?? 0); return <Sum key={order.who} name={nameOfOrder(order)} of={left === 0 ? 'Full, and paid' : `${left} ${ORE[order.ore].name.toLowerCase()} to go, you have ${stores[order.ore]}`} n={pay} about={pay > 0} />; })}
      {state.tab > 0 && <Sum name={`To ${theTab(state)}`} of={`You owe ${Math.ceil(state.tab)}. It takes half of these sales`} n={-Math.round(tab)} about={tab > 0} />}
    </ul>
  );
}

export function MoneySheet({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, clock = hauler(state), rock = worstOff(state), sky = state.condition === null ? null : CONDITIONS[state.condition], many = ours(state).length > 1;
  const close = (): void => { session.setMoney(false); }, onKeyDown = useSheet(close);
  return (
    <div className="over" ref={fromTop} role="dialog" aria-modal="true" aria-label="Credits" onKeyDown={onKeyDown}>
      <div className="metal sheet money">
        <div className="led center"><h2>{Math.floor(state.credits).toLocaleString('en')} credits</h2></div>
        <div className="led about">
          <EachDay state={state} />
          <p>{many && `${atStart(nameOf(state, rock))}: `}{whyRent(state, rock)} {Math.floor(state.credits) === 0 && (state.tab === 0 ? `What upkeep you cannot pay goes on ${theTab(state)}.` : state.tab < TAB.most ? '' : 'No more is written on it.')}</p>
          <h3>{clock.docked ? `The ${lander(state)} is here for ${days(staysFor(state))}` : `When the ${lander(state)} lands, in ${days(clock.ticks)}`}</h3>
          {isPatches(state) ? <AtShips state={state} /> : <AtHauler state={state} />}
        </div>
        <div className="led about"><h3 className="tip">To earn more{many && ` on ${nameOf(state, rock)}`}</h3><p>{howToRaise(state, rock)}</p>
          {sky !== null && <><h3>{sky.name}</h3><p>{sky.line}</p></>}</div>
        <button type="button" className="go whole stays" autoFocus onClick={close}>Back to the rock</button>
      </div>
    </div>
  );
}
