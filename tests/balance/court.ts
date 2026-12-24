/** The last contract, for the tests and robots that play it. */
import type { EndingId } from '../../src/story/endings';
import type { TruthId } from '../../src/story/types';
import { ENGINE_CELLS } from '@game/board';
import { DAY, ORES, type Kind } from '@game/content';
import { courtRock } from '@game/court';
import { burnsADay, flightPlan } from '@game/move';
import { newGame } from '@game/newGame';
import type { Party } from '@game/sides';
import { dayOf, type GameState } from '@game/state';
import { apply } from '@game/step';
import { hauler } from '@game/trade';
import { COLONY, mason } from './captain';
import { play, type Played } from './player';
import { CARELESS, furnish, STEADY } from './rammer';
import type { Hand } from './crossfire';

/** Tribunal on day 40, with a colony that is ready to go there. */
export function ready(seed: number, engines = 3): GameState {
  const state = newGame('7', seed), [anvil] = state.rocks;
  furnish(state, engines);
  anvil.stores.ember = 45;
  // Nothing has happened until then, so the first two patrols are behind us.
  state.tick = 40 * DAY;
  state.court.patrols = 2;
  return state;
}

export interface Past { readonly refused: Party | null; readonly named: boolean; readonly truth: TruthId; readonly trust: Readonly<Record<'kryll' | Party, number>> }
/** Whoever stood with one of the two in the war before, and never found out who did it. */
export const usual = (seed: number): Past => {
  const refused = seed % 2 === 0 ? 'hollum' : 'grund', truths = ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'] as const;
  return { refused, named: false, truth: truths[seed % truths.length] ?? 'clerk', trust: { kryll: 1, hollum: 3, grund: 3, [refused]: 1 } };
};

/** The first patrol is announced long before it is here, so whoever looks has a turret by then. */
const STRONG: readonly Kind[] = [...COLONY.slice(0, 7), 'turret', ...COLONY.slice(7, 12), 'engine', 'turret', ...COLONY.slice(12), 'habitat', 'solar', 'mine', 'solar', 'engine', 'refinery', 'turret', 'solar', 'vault', 'shield', 'turret', 'mine'];
const WEAK: readonly Kind[] = [...COLONY, 'solar', 'engine', 'habitat', 'solar', 'turret', 'mine', 'solar', 'turret'];
/** The clock stops at the door, so somebody with no money and no engine could wait there for ever. */
const GIVES_UP = 250;
/** The day on which the steady one goes with whatever there is. */
const LEAVES = 70;
/** For how many days the steady one gets ready at the door. */
const PATIENCE = 30;
/** The whole contract, to one of the endings. The steady one goes with three turrets and repairs at the door before choosing. The careless one goes as soon as an engine runs, and chooses at once. */
export function tribunal(hand: Hand, how: EndingId, seed: number, past: Past = usual(seed), watch: (state: GameState) => void = () => undefined): Played & { readonly reached: number | null; readonly chose: number | null } {
  const state = newGame('7', seed), steady = hand === 'steady', rebuild = mason(), [anvil] = state.rocks;
  Object.assign(state.relations.trust, past.trust);
  Object.assign(state.court, { refused: past.refused, named: past.named, truth: past.truth });
  let reached: number | null = null, chose: number | null = null;
  const count = (kind: Kind): number => anvil.buildings.filter((b) => b.kind === kind && b.on).length;
  /** Flies to a rock, in as many goes as the ember lasts for. */
  const go = (to: number): void => {
    const plan = flightPlan(state, { x: 0, y: 0 }, to), a = burnsADay(state);
    if (plan.trouble === null && anvil.stores.ember >= Math.min(steady ? 18 : 6, plan.ember + a)) apply(state, { type: 'fly', x: 0, y: 0, beside: to });
  };
  const played = play(state, steady ? STRONG : WEAK, steady ? 0.5 : 2, steady, GIVES_UP * DAY, {
    adapts: true, sensible: true, spare: ENGINE_CELLS,
    want: () => (anvil.buildings.length > 9 && anvil.stores.ember < 30 ? 'ember' : undefined),
    manage(now) {
      watch(now);
      const { court: { phase, buyer }, burn: { run } } = now, whole = !anvil.buildings.some(({ hurt }) => hurt);
      if (run !== null) {
        if (run.phase !== 'flying' || run.age % 9 !== 0) return;
        const { across, overburn } = (steady ? STEADY : CARELESS)(now, run);
        apply(now, { type: 'steer', across });
        if (run.overburn !== overburn) apply(now, { type: 'overburn', on: overburn });
        return;
      }
      if (steady || dayOf(now) % 9 === 0) rebuild(now);
      if (hauler(now).docked) for (const ore of ORES) apply(now, { type: 'load', rock: 0, ore, crates: Math.max(0, Math.min(5, anvil.stores[ore] - (ore === 'ember' ? 30 : 0))) });
      const place = courtRock(now)?.id;
      if (phase === 'way' && place !== undefined && count('engine') > 0 && (!steady || dayOf(now) > LEAVES || (count('turret') >= 3 && whole))) go(place);
      if (phase === 'guard') reached ??= dayOf(now);
      if (phase === 'sell' && buyer !== null) go(buyer);
      // The clock has stopped, so there is time to get ready for what comes next.
      if (phase !== 'door' || (steady && now.tick - now.court.since < PATIENCE * DAY && (!whole || count('turret') < 4 || (how === 'sell' && anvil.stores.ember < 18))) || (how === 'sell' && count('engine') === 0)) return;
      chose ??= dayOf(now);
      apply(now, { type: 'finish', how });
    },
  });
  return { ...played, reached, chose };
}
