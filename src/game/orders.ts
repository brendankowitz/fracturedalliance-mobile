/** Special orders: so many crates of one ore for one buyer, by a certain day. Not built yet: only its place is here. */
import { count, shape } from './check';
import type { System } from './systems';

export interface OrdersState {
  filled: number;
}
export type OrdersCommand = never;
export type OrdersEvent = never;

export const orders: System = {
  slice: { name: 'orders', whole: shape<OrdersState>({ filled: count }) },
  start(state) { state.orders = { filled: 0 }; },
  apply: () => false,
  step: () => undefined,
};
