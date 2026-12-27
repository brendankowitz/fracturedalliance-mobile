/** What a buyer has ordered: how much has gone, by when, for how much, and a button to load more of it. */
import type { ReactElement } from 'react';
import { DAY, ORE } from '@game/content';
import { haulerPays, ordersOf, type Order } from '@game/orders';
import type { Rival } from '@game/state';
import { seamArt, urlOf } from '@render/pictures';
import { Load } from '../components/Load';
import type { Session } from '../Session';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { days } from '../tells/words';

/** As pleasant as Load in Trade, and it needs no hauler. It says what it loads where there is another one beside it. */
export function LoadOrder({ session, order, named = false }: { readonly session: Session; readonly order: Order; readonly named?: boolean }): ReactElement {
  const { state, rock } = session, { stores } = state.rocks[0], ore = ORE[order.ore].name.toLowerCase();
  return <Load session={session} missing={named ? `No ${ore}` : `No ${ore} in store`} what={named ? atStart(ore) : undefined} label={`Load ${ORE[order.ore].name} for ${shortOf(order.who, state)}`} able={stores[order.ore] > 0} load={(crates) => session.send({ type: 'deliver', rock, order: order.id, crates })} />;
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

/** All their orders in full, when the buyer is on the screen. */
export function OrdersPanel({ session, who }: { readonly session: Session; readonly who: Rival }): readonly ReactElement[] {
  const { state } = session;
  return ordersOf(state, who).map((order) => (
    <section className="order" key={order.id} aria-label={`${atStart(shortOf(who, state))}’s order for ${ORE[order.ore].name.toLowerCase()}`}>
      <div className="words">
        <p><b>{order.crates} {ORE[order.ore].name.toLowerCase()}</b> for <b className="green">{order.pay} cr</b>. Hauler: {haulerPays(state, order)}.</p>
        <OrderBar order={order} tick={state.tick} />
      </div>
      <b className="count" data-testid={`stock-${order.ore}`}>{state.rocks[0].stores[order.ore]}</b>
      <LoadOrder session={session} order={order} />
    </section>
  ));
}
