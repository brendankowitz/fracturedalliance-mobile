/** Trust and truces. Not built yet: demands, standing deals and agents. */
import { count, flag, list, one, orNull, shape, upTo, type Check } from './check';
import type { GameState, Rival } from './state';
import type { GameEvent, System } from './systems';

export const RIVALS: readonly Rival[] = ['kryll', 'hollum', 'grund'];
export const MOST_TRUST = 5;
const perRival = <T>(of: (who: Rival) => T): Record<Rival, T> => ({ kryll: of('kryll'), hollum: of('hollum'), grund: of('grund') });

export interface RelationsState {
  /** From 0 to 5. */
  trust: Record<Rival, number>;
  /** How much of the trust they lost was over something destroyed. That part returns half as fast. */
  grudge: Record<Rival, number>;
  /** Whether half a step back from a grudge has been made. */
  halfway: Record<Rival, boolean>;
  /** The tick a truce was signed, or null without one. */
  truce: Record<Rival, number | null>;
  /** Rivals whose command we have broken. */
  broken: Rival[];
}
export type RelationsCommand = never;
export type RelationsEvent =
  /** `n` is how far it really moved, up or down. */
  | { readonly type: 'trust'; readonly who: Rival; readonly n: number }
  | { readonly type: 'truceBroken'; readonly who: Rival };

/** What an agent on the way carries, and the check for it in a save. */
export interface AgentLoad { readonly task: 'look' | 'meddle' | 'frame' }
export const agentLoad = shape<AgentLoad>({ task: one('look', 'meddle', 'frame') });

/** The only way that trust moves. A grudge is for something of theirs destroyed. */
export function changeTrust(state: GameState, who: Rival, n: number, events: GameEvent[], { grudge = false } = {}): void {
  const { relations } = state, before = relations.trust[who];
  if (n < 0) {
    relations.trust[who] = Math.max(0, before + n);
    if (grudge) relations.grudge[who] += before - relations.trust[who];
  }
  for (let step = 0; step < n && relations.trust[who] < MOST_TRUST; step += 1) {
    if (relations.grudge[who] > 0) {
      relations.halfway[who] = !relations.halfway[who];
      if (relations.halfway[who]) continue;
      relations.grudge[who] -= 1;
    }
    relations.trust[who] += 1;
  }
  const moved = relations.trust[who] - before;
  if (moved !== 0) events.push({ type: 'trust', who, n: moved });
}

/** Whether a truce holds with them. */
export const atPeace = (state: GameState, who: Rival): boolean => state.relations.truce[who] !== null;

/** Called by whoever attacks a rival. Breaking a truce costs all of their trust, and some of everybody else's. */
export function provoke(state: GameState, who: Rival, events: GameEvent[]): void {
  if (!atPeace(state, who)) return;
  state.relations.truce[who] = null;
  events.push({ type: 'truceBroken', who });
  for (const each of RIVALS) changeTrust(state, each, each === who ? -MOST_TRUST : -1, events);
}

const everyRival = (check: Check): Check => shape<Record<Rival, unknown>>(perRival(() => check));
export const relations: System = {
  slice: {
    name: 'relations',
    whole: shape<RelationsState>({
      trust: everyRival(upTo(MOST_TRUST)), grudge: everyRival(count), halfway: everyRival(flag), truce: everyRival(orNull(count)), broken: list(one(...RIVALS)),
    }),
  },
  start(state) {
    const { trustKryll, trustHollum, trustGrund } = state.rules;
    state.relations = { trust: { kryll: trustKryll, hollum: trustHollum, grund: trustGrund }, grudge: perRival(() => 0), halfway: perRival(() => false), truce: perRival(() => null), broken: [] };
  },
  carryIn(state, { trust, grudge }) {
    const { relations: now, rules } = state;
    now.grudge = { ...grudge };
    if (trust !== null) now.trust = { ...trust };
    now.trust.hollum = Math.max(now.trust.hollum, rules.leastHollum);
    now.trust.grund = Math.max(now.trust.grund, rules.leastGrund);
  },
  carryOut: ({ relations: { trust, grudge } }) => ({ trust: { ...trust }, grudge: { ...grudge } }),
  apply(state, command, events) {
    if (command.type !== 'effect' || !('trust' in command.effect)) return false;
    changeTrust(state, command.effect.trust.who, command.effect.trust.n, events);
    return true;
  },
  step(state, events) {
    for (const event of events) {
      if (event.type === 'fallen' && event.owner !== 'us' && !state.relations.broken.includes(event.owner)) state.relations.broken.push(event.owner);
    }
  },
};
