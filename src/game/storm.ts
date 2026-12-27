/**
 * The way into the court, in the new story. What a contract asks for only brings the choice: ask, and wait to be seen, or
 * storm it, with ships or with missiles. Either way the door is open in the end, and the contract is won when the record
 * has been read. Nobody can lose it from there on, whatever becomes of a fleet.
 */
import { nearest } from './barrage';
import { homes } from './belt';
import { cellOf, COMMAND_CELL, CRATERS, type Point } from './board';
import { count, list, one, orNull, shape, upTo } from './check';
import { BUILD_TICKS, DAY, type Kind } from './content';
import { courtRock } from './court';
import { firstGoal, type Progress } from './goal';
import { newWarship } from './hulls';
import { bondOf, changeTrust, forgetCalls, isBroken, MOST_TRUST, provoke, RIVALS } from './relations';
import { colonyAt, contractOf, newBuilding, underAttack, type Building, type Colony, type GameState, type Owner, type Rival } from './state';
import type { GameEvent, System } from './systems';
import type { Tale } from './tale';

const PHASES = ['shut', 'choice', 'asked', 'guard', 'open', 'read'] as const;
export interface StormState {
  /** The rock with the courthouse, in a contract that ends there. */
  readonly rock: number | null;
  /** `shut` for as long as the contract's own goal is not met, and in every other contract. */
  phase: (typeof PHASES)[number];
  /** The tick it began. */
  since: number;
  /** How we got in, or mean to. */
  how: Tale['vex'];
  /** Ships of the guard that have not been beaten yet, wherever they are. */
  guards: number;
  /** The ids of those that are over the court and still count: never more than `guards`. Whoever has given up is on the way home, and beating them counts for nothing. */
  up: readonly number[];
}
export type StormCommand = { readonly type: 'askCourt' | 'stormCourt' | 'readRecord' };
export type StormEvent = { readonly type: 'choice' | 'courtAsked' | 'courtStormed' | 'courtOpen' | 'recordRead' } | { readonly type: 'packedUp'; readonly rock: number; readonly cell: number };

/** What a hearing costs in fees, and the days until there is one. */
export const HEARING = { cost: 120, days: 10 } as const;
/** What is in the court's cash box. It is there to spend when the next contract begins. */
export const CASH_BOX = 500;
/** The guard comes up in two halves. The second does not wait for the last ship of the first. `tire` is how many give up after each battle that we leave. */
export const GUARD = { ships: 8, half: 4, tire: 2 } as const;

/** The courthouse, with its wings and the steps in front of it. The record is under there, so nothing may come down on it. */
export const COURTHOUSE: readonly number[] = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => cellOf(i, j)));
/** What stands round it. Against ships there are only pop guns, because the guard is the fight. */
const AROUND: Readonly<Record<'ships' | 'missiles', readonly (readonly [Kind, number, number])[]>> = {
  ships: [['popgun', 4, 1], ['popgun', 1, 5], ['habitat', 3, 4], ['habitat', 5, 3], ['vault', 4, 4], ['solar', 3, 0], ['solar', 0, 3], ['water', 5, 5]],
  missiles: [['shield', 4, 1], ['shield', 1, 4], ['turret', 3, 3], ['catcher', 4, 4], ['habitat', 5, 2], ['habitat', 2, 5], ['vault', 5, 5], ['solar', 3, 0], ['solar', 0, 3]],
};
/** What keeps us out from the air: shield posts and guns. */
const POSTS: readonly Kind[] = ['catcher', 'turret', 'shield'];
/** Where they stood at first. */
const WHERE: readonly number[] = AROUND.missiles.filter(([kind]) => POSTS.includes(kind)).map(([, i, j]) => cellOf(i, j));
/** How many there are at first. */
export const AROUND_POSTS = WHERE.length;
const isPost = ({ kind }: Building): boolean => POSTS.includes(kind);

/** Whether a rock is the one with the courthouse, in a contract that ends there. */
export const isCourt = ({ storm }: GameState, rock: number): boolean => storm.rock === rock;
const courtOf = (state: GameState): Colony | undefined => (state.storm.rock === null ? undefined : colonyAt(state, state.storm.rock));
/** The posts that still stand. */
export const posts = (state: GameState): number => courtOf(state)?.buildings.filter(isPost).length ?? 0;
/** How many missiles of each barrage burst on the shield over the court: one for each shield post. */
export const courtShield = (state: GameState): number => courtOf(state)?.buildings.filter(({ kind }) => kind === 'shield').length ?? 0;
/** From the storm until the record has been read, nobody else has eyes for us. */
export const isCalm = ({ storm: { phase } }: GameState): boolean => phase === 'guard' || phase === 'open' || phase === 'read';
/** Whether more of the guard will come up for whoever is over the court now. */
export const isGuarded = (state: GameState, colony: Colony): boolean => isCourt(state, colony.rock) && state.storm.phase === 'guard' && state.storm.guards > 0;
/** Days until the court sees us. */
export const daysToHearing = ({ storm: { since }, tick }: GameState): number => Math.max(1, Math.ceil((since - tick) / DAY + HEARING.days));

/** Why nothing of ours can go for the court with these arms, in words for the player. Null for any other rock, and while it is being stormed with them. */
export function courtBars(state: GameState, rock: number, arms: 'ships' | 'missiles'): string | null {
  const { storm: { phase } } = state;
  if (!isCourt(state, rock)) return null;
  switch (phase) {
    case 'shut': return 'We have no quarrel with the court';
    case 'choice': return 'Ask or storm: decide that first';
    case 'asked': return 'We have asked, and they will see us';
    case 'guard': return contractOf(state).storm === arms ? null : arms === 'ships' ? 'This is a job for missiles' : 'This is a job for ships';
    case 'open': case 'read': return 'The door is open';
  }
}
/** Whether they are with us for good, or gone for good, so that there is nobody left to fight on their rock. Nor does anybody attack Vex while we wait to be heard, or before we have read the record. The court is one of its own: how it is stormed is said there. */
export const isDone = (state: GameState, rock: number, owner: Owner): boolean => owner !== 'us' && !isCourt(state, rock) && (bondOf(state, owner) !== null || (owner === 'kryll' && state.storm.how !== null));
/** Why a barrage along this line will not be fired: the line goes over the courthouse. Every missile comes down on its line. */
export function misdrawn(state: GameState, rock: number, from: Point, to: Point): string | null {
  const along = Array.from({ length: 41 }, (_, n) => nearest({ x: from.x + ((to.x - from.x) * n) / 40, y: from.y + ((to.y - from.y) * n) / 40 }));
  return isCourt(state, rock) && along.some((cell) => COURTHOUSE.includes(cell)) ? 'The record is under there' : null;
}

/** Why it cannot be decided now, in words for the player. Null when it can. */
export function undecided(state: GameState, how: 'asked' | 'stormed'): string | null {
  if (state.storm.phase !== 'choice') return 'There is nothing to decide';
  if (how === 'asked') return isBroken(state, 'kryll') ? 'Nobody is left to ask' : state.credits < HEARING.cost ? `Short ${Math.ceil(HEARING.cost - state.credits)} cr` : null;
  return isPressed(state) ? 'Not while we are under attack' : null;
}
const isPressed = (state: GameState): boolean => homes(state).some((home) => underAttack(home) || home.missiles.length > 0) || state.barrage.salvos.some(({ side }) => side !== 'us');

function enter(state: GameState, phase: StormState['phase'], events: GameEvent[], type: Exclude<StormEvent['type'], 'packedUp'>): void {
  state.storm.phase = phase;
  state.storm.since = state.tick;
  events.push({ type });
}
/** Whoever of these was on the way to us turns round. */
function standDown(state: GameState, all: readonly Rival[]): void {
  const isOne = (side: string): boolean => all.some((who) => who === side);
  state.raid.coming = state.raid.coming.filter(({ who }) => !isOne(who));
  state.belt.journeys = state.belt.journeys.filter(({ kind, side }) => kind !== 'raid' || !isOne(side));
  for (const who of all) {
    state.relations.breaking[who] = null;
    forgetCalls(state, who, 'attack', 'breakingWarning');
  }
}

/** What there is to do once the contract's own goal is met. Null before that, and in every contract that does not end at the court. */
export function courtGoal(state: GameState): Progress | null {
  const { storm: { phase, guards } } = state, left = posts(state), all = AROUND_POSTS;
  switch (phase) {
    case 'shut': return null;
    case 'choice': return { done: 0, of: 1, text: 'Ask the court, or storm it' };
    case 'asked': return { done: 0, of: 1, text: `The court sees us in ${daysToHearing(state)} ${daysToHearing(state) === 1 ? 'day' : 'days'}` };
    case 'guard': return contractOf(state).storm === 'ships' ? { done: GUARD.ships - guards, of: GUARD.ships + 1, text: `Guards beaten: ${GUARD.ships - guards} of ${GUARD.ships}` } : { done: all - left, of: all + 1, text: `Posts down: ${all - left} of ${all}` };
    case 'open': return { done: 0, of: 1, text: 'Read the record' };
    case 'read': return { done: 1, of: 1, text: 'We have read the record' };
  }
}

/** After every barrage that has flattened none of the posts, the clerks at one of them pack it up and go home, those with the guns first. So nobody is ever kept out for good. */
function tire(colony: Colony, events: GameEvent[]): void {
  for (const event of events) {
    if (event.type !== 'salvoOver' || event.salvo.side !== 'us' || event.salvo.rock !== colony.rock || event.salvo.flat.some((cell) => WHERE.includes(cell))) continue;
    const post = POSTS.flatMap((kind) => colony.buildings.filter((b) => b.kind === kind))[0];
    if (post === undefined) return;
    colony.buildings = colony.buildings.filter((b) => b !== post);
    events.push({ type: 'packedUp', rock: colony.rock, cell: post.cell });
    return;
  }
}
/** Counts the guard down, and sends up the next half while somebody is there to be stopped. Whoever was not beaten is back for the next fleet. */
function defend(state: GameState, colony: Colony, events: readonly GameEvent[]): void {
  const { storm: court } = state, theirs = colony.ships.filter(({ side }) => side !== 'us'), challenged = colony.ships.some(({ side, mode }) => side === 'us' && mode !== 'leave');
  const beaten = new Set(events.flatMap((event) => (event.type === 'shipDown' && court.up.includes(event.ship) ? [event.ship] : [])));
  court.guards = Math.max(0, court.guards - beaten.size);
  let up = court.up.filter((id) => !beaten.has(id) && theirs.some((ship) => ship.id === id));
  // They are clerks, and after every battle that we leave two of them have had enough. So nobody is ever kept out for good.
  if (events.some((event) => event.type === 'raidOver' && event.rock === colony.rock)) { court.guards = Math.max(0, court.guards - GUARD.tire); up = up.slice(GUARD.tire); }
  up = up.slice(0, court.guards);
  const more = challenged && theirs.length <= 1 ? Math.min(GUARD.half, court.guards - up.length) : 0;
  for (let n = 0; n < more; n += 1) {
    const ship = newWarship(state, 'kryll', 'raider', { x: (n - 1.5) * 80, y: -470 - (n % 2) * 50, heading: Math.PI / 2 }, { parts: n === 1 ? ['shield'] : [] });
    colony.ships.push(ship);
    up.push(ship.id);
  }
  court.up = up;
}

export const storm: System = {
  slice: {
    name: 'storm',
    whole: shape<StormState>({ rock: orNull(count), phase: one(...PHASES), since: count, how: one(null, 'asked', 'stormed'), guards: upTo(GUARD.ships), up: list(count) }),
  },
  start(state) {
    const { storm: arms } = contractOf(state), rock = arms === undefined ? undefined : courtRock(state), colony = rock === undefined ? undefined : colonyAt(state, rock.id);
    state.storm = { rock: colony?.rock ?? null, phase: 'shut', since: 0, how: null, guards: GUARD.ships, up: [] };
    if (arms === undefined || colony === undefined) return;
    // Nobody digs in front of a courthouse.
    colony.site = { seams: colony.site.seams.map(() => null), craters: CRATERS };
    colony.buildings = colony.buildings.filter(({ cell }) => cell === COMMAND_CELL);
    for (const [kind, i, j] of AROUND[arms]) {
      colony.buildings.push(newBuilding(state.nextId, kind, cellOf(i, j), BUILD_TICKS));
      state.nextId += 1;
    }
  },
  apply(state, command, events) {
    const { storm: { phase, how } } = state;
    switch (command.type) {
      case 'askCourt':
        if (undecided(state, 'asked') !== null) return true;
        state.credits -= HEARING.cost;
        // They have given us an appointment, and nobody raids whoever they are about to hear.
        standDown(state, ['kryll']);
        state.storm.how = 'asked';
        enter(state, 'asked', events, 'courtAsked');
        return true;
      case 'stormCourt':
        if (undecided(state, 'stormed') !== null) return true;
        // This is done in our own name, whoever was to be blamed for something else.
        if (state.relations.blame?.who === 'kryll') state.relations.blame = null;
        provoke(state, 'kryll', events);
        changeTrust(state, 'kryll', -MOST_TRUST, events);
        standDown(state, RIVALS);
        // Whoever leaves the court leaves the phone as well, so none of their calls could ever be answered.
        state.relations.calls = state.relations.calls.filter(({ who }) => who !== 'kryll');
        state.storm.how = 'stormed';
        enter(state, 'guard', events, 'courtStormed');
        return true;
      case 'readRecord':
        if (phase !== 'open' || state.tale === null) return true;
        // The only place where the story learns how the court was opened.
        state.tale = { ...state.tale, vex: how };
        enter(state, 'read', events, 'recordRead');
        return true;
      default: return false;
    }
  },
  step(state, events) {
    const colony = courtOf(state), { storm: { phase, since } } = state;
    if (colony === undefined) return;
    if (phase === 'shut') { const { done, of } = firstGoal(state); if (done >= of) enter(state, 'choice', events, 'choice'); }
    // Nobody is called away from a raid to a hearing.
    if (phase === 'asked' && state.tick - since >= HEARING.days * DAY && !isPressed(state)) { standDown(state, RIVALS); enter(state, 'open', events, 'courtOpen'); }
    if (phase !== 'guard') return;
    if (contractOf(state).storm === 'ships') defend(state, colony, events); else tire(colony, events);
    if (contractOf(state).storm === 'ships' ? state.storm.guards <= 0 : posts(state) === 0) enter(state, 'open', events, 'courtOpen');
  },
};
