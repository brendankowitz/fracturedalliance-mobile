/** What the next hauler will bring, or the one that is here, found by loading everything in a copy. */
import { FULL_PAY, countFull } from './quick';
import { DEALS, sendPromised, spareWater } from './relations';
import { bank } from './colony';
import { ORES } from './content';
import type { GameState, Rival } from './state';
import { hauler, sell } from './trade';

export interface Takings {
  /** What the store brings beyond what was promised of it, with Helion's thanks for a full hold. */
  readonly store: number;
  /** Those thanks, or 0. */
  readonly bonus: number;
  readonly deals: readonly { readonly who: Rival; readonly credits: number }[];
  /** What the tab takes of all that. */
  readonly tab: number;
}

export function takings(state: GameState): Takings {
  const copy = JSON.parse(JSON.stringify(state)) as GameState, [anvil] = copy.rocks, { deals } = copy.relations;
  // What the last hauler took does not count towards the next one.
  if (!hauler(state).docked) copy.quick = { ...copy.quick, before: { ...copy.shippedOf }, full: false };
  /** Credits earned by doing something, whoever gets them. */
  const earned = (act: () => void): number => { const { credits, tab } = copy; act(); return copy.credits - credits + tab - copy.tab; };
  const paid = deals.map(({ who }) => ({ who, credits: 0 }));
  // What was promised goes first, a crate for each deal in turn, and so it is what repays Marlow first.
  for (let sent = true; sent;) {
    sent = false;
    deals.forEach((deal, n) => { const line = paid[n]; if (line !== undefined) line.credits += earned(() => { sent = sendPromised(copy, deal, []) || sent; }); });
  }
  const store = earned(() => { for (const ore of ORES) sell(copy, anvil, ore, anvil.stores[ore], true, []); });
  const bonus = earned(() => { countFull(copy, [], true); }) > 0 ? FULL_PAY : 0;
  // The Elder's people pay when it leaves.
  deals.forEach(({ who }, n) => { const terms = DEALS[who], line = paid[n]; if (line !== undefined && 'pay' in terms && spareWater(copy) >= terms.spare) line.credits = earned(() => { bank(copy, terms.pay, []); }); });
  return { store: store + bonus, bonus, deals: paid, tab: state.tab - copy.tab };
}
