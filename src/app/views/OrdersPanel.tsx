/** What a buyer has ordered: how much has gone, by when, for how much, and a button to load more of it. */
import type { ReactElement } from 'react';
import { DAY, ORE } from '@game/content';
import { haulerPays, orderOf, type Order } from '@game/orders';
import type { Rival } from '@game/state';
import { seamArt, urlOf } from '@render/pictures';
import { Load } from '../components/Load';
import type { Session } from '../Session';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { days } from '../tells/words';

/** As pleasant as Load in Trade, and it needs no hauler. */
export function LoadOrder({ session, order }: { readonly session: Session; readonly order: Order }): ReactElement {
  const { state, rock } = session, { stores } = state.rocks[0];
  return <Load session={session} missing={`No ${ORE[order.ore].name.toLowerCase()} in store`} label={`Load ${ORE[order.ore].name} for ${shortOf(order.who, state)}`} able={stores[order.ore] > 0} load={(crates) => session.send({ type: 'deliver', rock, order: order.id, crates })} />;
}

/** The bar fills with each crate, and the crate can be seen to go. */
export function OrderBar({ order: { ore, sent, crates, due }, tick }: { readonly order: Order; readonly tick: number }): ReactElement {
  const left = due - tick;
  return (
    <div className="order-bar" role="progressbar" aria-label="Crates sent" aria-valuenow={sent} aria-valuemax={crates}>
      <div style={{ width: `${(sent / crates) * 100}%` }} />
      <span><img src={urlOf(`icon-${seamArt(ore)}`)} alt="" />{sent}/{crates}<em className={left <= 8 * DAY ? 'red' : ''}>{days(left)}</em></span>
      {sent > 0 && <img key={sent} className="going" src={urlOf(`icon-${seamArt(ore)}`)} alt="" />}
    </div>
  );
}

/** The order in full, when its buyer is on the screen. */
export function OrdersPanel({ session, who }: { readonly session: Session; readonly who: Rival }): ReactElement | null {
  const { state } = session, order = orderOf(state, who);
  if (order === undefined) return null;
  return (
    <section className="order" aria-label={`${atStart(shortOf(who, state))}’s order`}>
      <div className="words">
        <p><b>{order.crates} {ORE[order.ore].name.toLowerCase()}</b> for <b className="green">{order.pay} cr</b>. Hauler: {haulerPays(state, order)}.</p>
        <OrderBar order={order} tick={state.tick} />
      </div>
      <b className="count" data-testid={`stock-${order.ore}`}>{state.rocks[0].stores[order.ore]}</b>
      <LoadOrder session={session} order={order} />
    </section>
  );
}
