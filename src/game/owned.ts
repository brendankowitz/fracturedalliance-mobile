/**
 * The other open belt after the new story: Concord is whole, and ours, and nobody wants to live there. No hauler brings
 * anybody, and each takes some of us with it. Every time it is the crew of one building that has had enough, and that
 * is known as soon as the hauler before it has left. There are three answers: pay them to stay, and they ask again the next
 * time together with whoever is next; close their building for good, and most of them find something else to do; or let
 * them go. Now and then there is a light on a rock that was thought empty, for whoever still has somebody to send.
 */
import { count, list, one, orNull, shape } from './check';
import { roomIn, supply } from './colony';
import { BUILDINGS, DAY, type Kind } from './content';
import { raise } from './raise';
import { planRaid } from './raid';
import { createRng, mixSeed } from './rng';
import { at, colonyAt, finished, type Building, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { hauler, leaving, staysFor } from './trade';
import { PLANNED } from './turrets';

/** Somebody still lives there and would come over, or only their money is left. */
export interface Light { readonly is: 'people' | 'money'; readonly needs: number; readonly brings: number; /** When whoever was sent is back, in haulers seen off, or null while nobody has gone. */ back: number | null }
export interface OwnedState {
  /** Haulers seen off, which is the score. */
  seen: number;
  /** The building whose crew leaves next. Null when nobody has any work left to be tired of. */
  crew: number | null;
  /** What was done about them. */
  answer: 'paid' | 'closed' | null;
  /** How many of those who were paid still want to go. */
  kept: number;
  /** Buildings that were closed for good. */
  closed: number[];
  light: Light | null;
}
export type OwnedCommand =
  /** Pays those who would leave with the next hauler. */
  | { readonly type: 'keepPeople' }
  /** Closes the building whose crew wants to leave. Nobody will ever open it again. */
  | { readonly type: 'closeDown' }
  /** Sends people who have no work to look at the light. */
  | { readonly type: 'sendOut' }
  /** Shuts a building, or opens it again. It needs no workers and no power while it is shut. */
  | { readonly type: 'shut'; readonly rock: number; readonly cell: number };
export type OwnedEvent =
  | { readonly type: 'peoplePaid' | 'lightSeen' | 'sentOut' }
  | { readonly type: 'broughtBack'; readonly is: Light['is']; readonly brings: number }
  /** Whether anybody worked there until now. */
  | { readonly type: 'shut'; readonly rock: number; readonly cell: number; readonly frees: boolean }
  | { readonly type: 'opened' | 'closeDown'; readonly rock: number; readonly cell: number };

export const isOwned = ({ mode, quick }: GameState): boolean => mode === 'quick' && quick.scenario === 'owned';
const rollFor = ({ seed, owned: { seen } }: GameState, purpose: number): ((sides: number) => number) => {
  const rng = createRng(mixSeed(mixSeed(seed, seen), purpose));
  return (sides) => Math.floor(rng.next() * sides);
};
/** How many want to leave with the next hauler: a few more as time goes by, and everybody who was only paid to stay. */
export function wantOut(state: GameState): number {
  const { owned: { seen, kept }, rocks: [anvil] } = state;
  return Math.min(anvil.people, 1 + Math.floor(seen / 4) + rollFor(state, 31)(4) + kept);
}
/** How many go all the same when what they work in is closed. The others find something else to do. It is never nobody, or a few people with one pop gun would hold out for ever. */
export const goAnyway = (many: number): number => Math.min(many, Math.max(1, Math.floor(many / 4)));
/** How many of them will, after what was done about it. */
export const goersOf = (state: GameState): number => ({ paid: 0, closed: goAnyway(wantOut(state)), none: wantOut(state) })[state.owned.answer ?? 'none'];
/** Everybody who goes with this hauler, or the next one: first whoever is short of air or water, whom no money keeps, and then the crew out of those who are left. */
export function goingOf(state: GameState): { readonly lack: number; readonly of: 'air' | 'water'; readonly crew: number } {
  const { docked, ticks } = hauler(state), [anvil] = state.rocks, then = { ...state, tick: state.tick + ticks }, lack = Math.min(anvil.people, leaving(state, docked ? staysFor(state) : ticks + staysFor(then)));
  const { air, water } = supply(state, anvil);
  return { lack, of: air < water ? 'air' : 'water', crew: goersOf({ ...state, rocks: [{ ...anvil, people: anvil.people - lack }, ...state.rocks.slice(1)] }) };
}
/**
 * What they want for staying. Every hauler makes it dearer, whether anybody was paid before it or not. If it only grew
 * with each time they are paid, whoever closes everything first could keep the last few for hours with what that saved.
 */
export function stayCost(state: GameState): number {
  let each = 120;
  for (let n = 0; n < state.owned.seen; n += 1) each *= 1.16;
  return Math.round((wantOut(state) * each) / 10) * 10;
}
/** The building whose crew leaves next, while it still stands. */
export const crewOf = ({ owned: { crew }, rocks: [anvil] }: GameState): Building | undefined => (crew === null ? undefined : anvil.buildings.find(({ id }) => id === crew));
/** People without work. */
export const idleOn = (state: GameState): number => state.rocks[0].people - supply(state, state.rocks[0]).workersUsed;
export const isClosed = ({ owned: { closed } }: GameState, { id }: Building): boolean => closed.includes(id);

/** What stands there when we begin, in the order in which it gets its workers. */
const PALACE: readonly Kind[] = ['habitat', 'habitat', 'habitat', 'habitat', 'life', 'life', 'water', 'water', 'solar', 'solar', 'solar', 'solar', 'solar', 'mine', 'mine', 'mine', 'turret', 'refinery', 'canteen'];
const PEOPLE = 26;
/** Where raiders come from in turn, as quarters of a circle: behind the rock, the right and the left. */
const FROM = [0, 1, 3] as const;

/** Everything a rich beginning needs. The credits come with the rules. */
export function furnish(state: GameState): void {
  const [anvil] = state.rocks;
  state.plans.owned = [...PLANNED];
  for (const kind of PALACE) raise(state, anvil, kind);
  anvil.people = Math.min(PEOPLE, roomIn(supply(state, anvil, true)));
}
/** Whose turn it is: the crew of any building where somebody works. */
function nextCrew(state: GameState): void {
  const able = state.rocks[0].buildings.filter((b) => BUILDINGS[b.kind].workers > 0 && b.on);
  state.owned.crew = able[rollFor(state, 32)(able.length)]?.id ?? null;
}
/** Fewer and fewer still live out there as time goes by, or whoever goes to every light would hold out for hours. */
const found = (roll: number, seen: number): number => Math.max(1, roll - Math.floor(seen / 6));
/** The first light is seen after five haulers or seven, and the others after six more each. No raid sets out in those days. */
const LIGHTS = { from: 5, every: 6 } as const;
function lookAround(state: GameState, events: GameEvent[]): void {
  const { owned, seed } = state, first = LIGHTS.from + 2 * (mixSeed(seed, 33) % 2), roll = rollFor(state, 34);
  if (owned.light?.back != null) return;
  owned.light = null;
  if (owned.seen < first || (owned.seen - first) % LIGHTS.every !== 0) return;
  const is = roll(2) === 0 ? 'people' : 'money', needs = 3 + roll(4);
  owned.light = { is, needs, brings: is === 'people' ? found(needs + 1 + roll(3), owned.seen) : 100 * (6 + 2 * owned.seen + roll(5)), back: null };
  events.push({ type: 'lightSeen' });
}
/** Whoever was sent is back, with what they have found. */
function comeBack(state: GameState, events: GameEvent[]): void {
  const { light, seen } = state.owned;
  if (light?.back !== seen) return;
  state.rocks[0].people += light.needs + (light.is === 'people' ? light.brings : 0);
  if (light.is === 'money') state.credits += light.brings;
  state.owned.light = null;
  events.push({ type: 'broughtBack', is: light.is, brings: light.brings });
}

export const owned: System = {
  slice: {
    name: 'owned',
    whole: shape<OwnedState>({
      seen: count, crew: orNull(count), answer: one(null, 'paid', 'closed'), kept: count, closed: list(count),
      light: orNull(shape<Light>({ is: one('people', 'money'), needs: count, brings: count, back: orNull(count) })),
    }),
  },
  start(state) { state.owned = { seen: 0, crew: null, answer: null, kept: 0, closed: [], light: null }; },
  apply(state, command: Command, events) {
    const { owned: now, rocks: [anvil] } = state;
    switch (command.type) {
      case 'keepPeople': {
        const cost = stayCost(state);
        if (!isOwned(state) || now.answer !== null || cost === 0 || state.credits < cost) return true;
        state.credits -= cost;
        now.answer = 'paid';
        events.push({ type: 'peoplePaid' });
        return true;
      }
      case 'closeDown': {
        const b = crewOf(state);
        if (!isOwned(state) || now.answer !== null || b === undefined) return true;
        b.shut = true;
        now.closed.push(b.id);
        now.answer = 'closed';
        events.push({ type: 'closeDown', rock: 0, cell: b.cell });
        return true;
      }
      case 'sendOut': {
        const { light } = now;
        if (light === null || light.back !== null || idleOn(state) < light.needs) return true;
        anvil.people -= light.needs;
        light.back = now.seen + 2;
        events.push({ type: 'sentOut' });
        return true;
      }
      case 'shut': {
        const { rock, cell } = command, colony = colonyAt(state, rock), b = colony === undefined ? undefined : at(colony, cell);
        if (!isOwned(state) || b === undefined || b.kind === 'command' || !finished(b) || isClosed(state, b)) return true;
        if (b.shut === true) { delete b.shut; events.push({ type: 'opened', rock, cell }); return true; }
        b.shut = true;
        events.push({ type: 'shut', rock, cell, frees: b.on && BUILDINGS[b.kind].workers > 0 });
        return true;
      }
      default: return false;
    }
  },
  step(state, events: GameEvent[]) {
    if (!isOwned(state)) return;
    const { owned: now, rocks: [anvil] } = state, { seen } = now;
    if (events.some(({ type }) => type === 'raid')) {
      // They have only just set out, from behind the rock. All that have come by now are of this raid.
      const quarters = FROM[(Math.floor(seen / 2) - 1) % FROM.length] ?? 0;
      for (const ship of anvil.ships) if (ship.side !== 'us') for (let n = 0; n < quarters; n += 1) { [ship.x, ship.y] = [-ship.y, ship.x]; ship.heading += Math.PI / 2; }
    }
    // At the start, or when their building is gone.
    if (now.answer === null && crewOf(state) === undefined) nextCrew(state);
    if (!events.some(({ type }) => type === 'undocked')) return;
    const people = goersOf(state), kept = now.answer === 'paid' ? Math.ceil(wantOut(state) / 2) : 0;
    anvil.people -= people;
    if (people > 0) events.push({ type: 'left', rock: 0, people });
    Object.assign(now, { seen: seen + 1, kept, answer: null });
    comeBack(state, events);
    if (anvil.people <= 0 && now.light?.back == null) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
    nextCrew(state);
    lookAround(state, events);
    if (now.seen % 2 === 0) planRaid(state, { who: (['kryll', 'hollum', 'grund'] as const)[Math.floor(seen / 2) % 3] ?? 'kryll', rock: 0, ships: 1 + Math.floor(now.seen / 3), volleys: 2 + Math.floor(seen / 6), due: state.tick + 3.5 * DAY }, events);
  },
};
