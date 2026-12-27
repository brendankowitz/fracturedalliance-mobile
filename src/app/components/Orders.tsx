/** What the ships of the four peoples want, always in sight: whose it is, which ore, how much of it is there, and for how long. */
import type { ReactElement } from 'react';
import { DAY, ORE } from '@game/content';
import { isPressing, PEOPLES, type Order } from '@game/patches';
import type { GameState } from '@game/state';
import { hauler, staysFor } from '@game/trade';
import { seamArt, urlOf } from '@render/pictures';
import { atStart } from '../story/people';
import { PEOPLE_HERE } from '../tells/patches';
import { days } from '../tells/words';
import { Sign } from './Sign';

export const nameOfOrder = ({ who }: Order): string => (who === null ? 'Supper' : atStart(PEOPLE_HERE[who]));

function Tag({ state, order }: { readonly state: GameState; readonly order: Order }): ReactElement {
  const { who, ore, crates, aboard } = order, { docked, ticks } = hauler(state), full = aboard >= crates, have = docked ? aboard : Math.min(crates, state.rocks[0].stores[ore]), left = days(docked ? staysFor(state) : ticks), last = !full && isPressing(state, order);
  return (
    <div className={`order ${full ? 'full' : last ? 'last' : docked && staysFor(state) <= 2 * DAY ? 'late' : ''}`} data-testid={`order-${who ?? 'supper'}`}
      role="img" aria-label={`${nameOfOrder(order)}: ${have} of ${crates} ${ORE[ore].name.toLowerCase()} ${docked ? 'aboard' : 'in store'}, ${left} ${docked ? 'left' : 'until they land'}${last ? ', and the last time they come short' : ''}`}>
      <span>{who === null ? PEOPLES.map((each) => <Sign key={each} who={each} />) : <Sign who={who} />}<img src={urlOf(`icon-${seamArt(ore)}`)} alt="" /><b>{have}/{crates}</b></span>
      <small>{full ? 'Full, thank you' : `${last ? 'Last time' : nameOfOrder(order)}, ${left}`}</small>
      <i style={{ width: `${(have / crates) * 100}%` }} />
    </div>
  );
}
export const Orders = ({ state }: { readonly state: GameState }): ReactElement => <div className="orders">{state.patches.orders.map((order) => <Tag key={order.who} state={state} order={order} />)}</div>;
