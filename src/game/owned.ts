/**
 * The other open belt after the new story: Concord is whole, and ours, and nobody wants to live there. Every hauler takes
 * some of us with it, and none brings anybody. Whoever pays can keep them, for more each time.
 */
import { count, flag, shape } from './check';
import { DAY, type Kind } from './content';
import { raise } from './raise';
import { planRaid } from './raid';
import { at, colonyAt, finished, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { PLANNED } from './turrets';

export interface OwnedState {
  /** Haulers seen off, which is the score. */
  seen: number;
  /** Whether those who want to leave with the next one have been paid to stay, and how often anybody was. */
  paid: boolean;
  stays: number;
}
export type OwnedCommand =
  /** Pays those who would leave with the next hauler. */
  | { readonly type: 'keepPeople' }
  /** Shuts a building, or opens it again. It needs no workers and no power while it is shut. */
  | { readonly type: 'shut'; readonly rock: number; readonly cell: number };
export type OwnedEvent = { readonly type: 'peoplePaid' } | { readonly type: 'shut' | 'opened'; readonly rock: number; readonly cell: number };

export const isOwned = ({ mode, quick }: GameState): boolean => mode === 'quick' && quick.scenario === 'owned';
/** How many leave with the next hauler, unless they are paid. */
export const wantOut = ({ owned: { seen }, rocks: [anvil] }: GameState): number => Math.min(anvil.people, 1 + Math.floor(seen / 2));
/** What they want for staying. */
export function stayCost(state: GameState): number {
  let each = 45;
  for (let n = 0; n < state.owned.stays; n += 1) each *= 1.22;
  return Math.round((wantOut(state) * each) / 10) * 10;
}

/** What stands there when we begin, in the order in which it gets its workers. */
const PALACE: readonly Kind[] = ['habitat', 'habitat', 'habitat', 'habitat', 'life', 'life', 'water', 'water', 'solar', 'solar', 'solar', 'solar', 'mine', 'mine', 'turret'];
const PEOPLE = 24;
/** Where raiders come from in turn, as quarters of a circle: behind the rock, the right and the left. */
const FROM = [0, 1, 3] as const;

/** Everything a rich beginning needs. The credits come with the rules. */
export function furnish(state: GameState): void {
  const [anvil] = state.rocks;
  state.plans.owned = [...PLANNED];
  anvil.people = PEOPLE;
  for (const kind of PALACE) raise(state, anvil, kind);
}

export const owned: System = {
  slice: { name: 'owned', whole: shape<OwnedState>({ seen: count, paid: flag, stays: count }) },
  start(state) { state.owned = { seen: 0, paid: false, stays: 0 }; },
  apply(state, command: Command, events) {
    if (command.type === 'keepPeople') {
      const cost = stayCost(state);
      if (!isOwned(state) || state.owned.paid || cost === 0 || state.credits < cost) return true;
      state.credits -= cost;
      state.owned.paid = true;
      state.owned.stays += 1;
      events.push({ type: 'peoplePaid' });
      return true;
    }
    if (command.type !== 'shut') return false;
    const { rock, cell } = command, colony = colonyAt(state, rock), b = colony === undefined ? undefined : at(colony, cell);
    if (!isOwned(state) || b === undefined || b.kind === 'command' || !finished(b)) return true;
    if (b.shut === true) delete b.shut; else b.shut = true;
    events.push({ type: b.shut === true ? 'shut' : 'opened', rock, cell });
    return true;
  },
  step(state, events: GameEvent[]) {
    if (!isOwned(state)) return;
    const { owned: { seen, paid }, rocks: [anvil] } = state;
    if (events.some(({ type }) => type === 'raid')) {
      // They have only just set out, from behind the rock. All that have come by now are of this raid.
      const quarters = FROM[(Math.floor(seen / 2) - 1) % FROM.length] ?? 0;
      for (const ship of anvil.ships) if (ship.side !== 'us') for (let n = 0; n < quarters; n += 1) { [ship.x, ship.y] = [-ship.y, ship.x]; ship.heading += Math.PI / 2; }
    }
    if (!events.some(({ type }) => type === 'undocked')) return;
    if (!paid) {
      const people = wantOut(state);
      anvil.people -= people;
      events.push({ type: 'left', rock: 0, people });
    }
    Object.assign(state.owned, { seen: seen + 1, paid: false });
    if (anvil.people <= 0) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
    if ((seen + 1) % 2 === 0) planRaid(state, { who: (['kryll', 'hollum', 'grund'] as const)[Math.floor(seen / 2) % 3] ?? 'kryll', rock: 0, ships: 1 + Math.floor((seen + 1) / 3), volleys: 2 + Math.floor(seen / 6), due: state.tick + 3.5 * DAY }, events);
  },
};
