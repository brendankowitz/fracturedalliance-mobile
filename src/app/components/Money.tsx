/** Where the credits come from and where they go. It lies behind the Credits box. */
import type { ReactElement, ReactNode } from 'react';
import { beltRock } from '@game/belt';
import { daily, fedHabitats, stored } from '@game/colony';
import { CANTEEN, DAY, ORE, TAB, UPKEEP } from '@game/content';
import { payFor } from '@game/orders';
import { dealPrice, DEALS, spareWater } from '@game/relations';
import type { Colony, GameState } from '@game/state';
import { hauler, worthOfStore } from '@game/trade';
import { balanceOf, howToRaise, ours, rate, signed, whyRent, worstOff } from '../money';
import { CONDITIONS } from '../names';
import type { Session } from '../Session';
import { atStart, SHORT } from '../story/people';
import { days } from '../tells/words';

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
        return <Sum key={colony.rock} name={nameOf(state, colony)} of={`${count(colony.people, 'person pays', 'people pay')} ${rate(each)}${halved ? ', halved' : ''}. ${canteen > 0 ? `Canteen ${canteen}. ` : ''}${count(running, 'building costs', 'buildings cost')} ${UPKEEP}.`} n={rent + canteen - upkeep} />;
      })}
      <Sum name="Every day" n={balanceOf(state)} total />
    </ul>
  );
}

/** What is sold when the hauler is in, and to whom else. */
function AtHauler({ state }: { readonly state: GameState }): ReactElement {
  const [anvil] = state.rocks, crates = stored(anvil), { loan, relations, orders } = state;
  return (
    <ul className="sums">
      <Sum name="Ore in store" of={`${count(crates, 'crate', 'crates')}${loan.owed > 0 ? `. The first ${loan.owed} repay Marlow` : ', at today’s prices'}`} n={Math.floor(worthOfStore(state))} about={crates > 0} />
      {state.tab > 0 && <Sum name="Helion’s tab" of="Unpaid upkeep. Takes half of each sale" n={-Math.ceil(state.tab)} />}
      {relations.deals.map(({ who, sent }) => {
        const terms = DEALS[who], name = `Deal with ${SHORT[who]}`;
        return 'crates' in terms ? <Sum key={who} name={name} of={`${terms.crates - sent} ${ORE[terms.ore].name.toLowerCase()} to go`} n={Math.round((terms.crates - sent) * dealPrice(state, terms))} about />
          : <Sum key={who} name={name} of={`Needs water for ${terms.spare} to spare, you have ${Math.max(0, spareWater(state))}`} n={spareWater(state) >= terms.spare ? terms.pay : 0} />;
      })}
      {orders.open.map((order) => <Sum key={order.id} name={`${atStart(SHORT[order.who])}’s order`} of={`${order.crates - order.sent} ${ORE[order.ore].name.toLowerCase()} to go, at any time`} n={payFor(order)} />)}
    </ul>
  );
}

export function MoneySheet({ session }: { readonly session: Session }): ReactElement {
  const { state } = session, clock = hauler(state), rock = worstOff(state), sky = state.condition === null ? null : CONDITIONS[state.condition], many = ours(state).length > 1;
  const close = (): void => { session.setMoney(false); };
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label="Credits">
      <div className="metal sheet money">
        <div className="led center"><h2>{Math.floor(state.credits).toLocaleString('en')} credits</h2></div>
        <div className="led about">
          <EachDay state={state} />
          <p>{many && `${nameOf(state, rock)}: `}{whyRent(state, rock)} {Math.floor(state.credits) === 0 && (state.tab === 0 ? 'What upkeep you cannot pay goes on Helion’s tab.' : state.tab < TAB.most ? '' : 'Helion’s tab is full, so upkeep waits.')}</p>
          <h3>{clock.docked ? `The hauler is here for ${days(state.rules.haulerStays * DAY - clock.ticks)}` : `When the hauler lands, in ${days(clock.ticks)}`}</h3>
          <AtHauler state={state} />
        </div>
        <div className="led about"><h3 className="tip">To earn more{many && ` on ${nameOf(state, rock)}`}</h3><p>{howToRaise(state, rock)}</p>
          {sky !== null && <><h3>{sky.name}</h3><p>{sky.line}</p></>}</div>
        <button type="button" className="go whole" autoFocus onClick={close}>Back to the rock</button>
      </div>
    </div>
  );
}
