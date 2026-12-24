/** Players who fill orders and answer calls as the app puts them, for contracts 3b and 4. */
import { affords } from '@game/colony';
import { DAY, ORES } from '@game/content';
import { RIVALS } from '@game/relations';
import { apply } from '@game/step';
import type { GameState } from '@game/state';
import { hauler } from '@game/trade';
import { PEOPLE } from '../../src/story/people';
import { waitingCall } from '../../src/app/story/people';
import type { Reply } from '../../src/app/story';
import { sellAll, type Manner } from './player';

const canGive = (state: GameState, reply: Reply): boolean => (reply.cost ?? []).every((effect) => affords(state, state.rocks[0], effect));
function give(state: GameState, reply: Reply): void {
  for (const effect of reply.cost ?? []) apply(state, { type: 'effect', rock: 0, effect });
  for (const command of reply.then) apply(state, command);
}
/** Opens every call. Demands are met until day `payUntil` when they can be, and refused on their last day when they cannot. */
function answerCalls(state: GameState, payUntil: number): void {
  for (const who of RIVALS) {
    const call = waitingCall(state, who), { due } = state.relations.demands;
    if (call === null) continue;
    const [first, second] = call.replies;
    if (call.until === undefined || second === undefined) { if (first !== undefined) give(state, first); continue; }
    if (first !== undefined && state.tick < payUntil * DAY && canGive(state, first)) give(state, first);
    else if (state.tick >= payUntil * DAY || (due !== null && due - state.tick < DAY)) give(state, second);
  }
}

/** Sends greyline to whoever's order can still be filled soonest, and sells the rest. */
export const FILLER: Manner = {
  want: 'greyline',
  manage(state) {
    const [anvil] = state.rocks;
    answerCalls(state, Infinity);
    const [order] = [...state.orders.open].filter((o) => o.crates - o.sent <= ((o.due - state.tick) / DAY) * 3 + anvil.stores[o.ore]).sort((a, b) => a.due - b.due);
    if (order !== undefined) apply(state, { type: 'deliver', rock: 0, order: order.id, crates: 5 });
    if (!hauler(state).docked) return;
    for (const ore of ORES) if (ore !== order?.ore) apply(state, { type: 'load', rock: 0, ore, crates: 5 });
  },
};
/** Sends a crate to everybody in turn, and so fills nobody's. */
export const PLEASER: Manner = {
  manage(state) {
    for (const { id } of [...state.orders.open]) apply(state, { type: 'deliver', rock: 0, order: id, crates: 1 });
    sellAll(state);
  },
};
/** Ships what it can, with a truce as soon as Vex will sign one. Meets demands until a chosen day. */
export const talker = (payUntil: number): Manner => ({
  manage(state) {
    answerCalls(state, payUntil);
    if (payUntil > state.tick / DAY) { apply(state, { type: 'truce', who: 'kryll' }); apply(state, { type: 'deal', who: 'kryll' }); }
    const made = state.relations.demands, asks = PEOPLE.kryll.demands[made.made - 1]?.meet.effects ?? [];
    const owed = made.due !== null && state.tick < payUntil * DAY ? asks.reduce((sum, effect) => sum + ('crates' in effect ? -effect.crates.n : 0), 0) : 0;
    for (const { id } of [...state.orders.open]) apply(state, { type: 'deliver', rock: 0, order: id, crates: 5 });
    if (!hauler(state).docked) return;
    const spare = state.rocks[0].stores.greyline - owed;
    for (const ore of ORES) if (ore !== 'greyline' || spare > 0) apply(state, { type: 'load', rock: 0, ore, crates: ore === 'greyline' ? Math.min(5, spare) : 5 });
  },
});
