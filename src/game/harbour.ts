/**
 * The last contract of the new story: the harbour on the edge of the map, what we play them at its gate, and the two ways
 * in which it can end. What is said of all this is in src/story/tale. Held open, the call is played in line.ts.
 */
import { beltRock, type BeltRock } from './belt';
import { COMMAND_CELL, distance } from './board';
import { count, flag, list, number, one, orNull, shape } from './check';
import { stored, storeSize } from './colony';
import { NEAR } from './court';
import { BUILD_TICKS, DAY, type Ore } from './content';
import { newWarship } from './hulls';
import { belong, keepComing, type Timetable } from './joining';
import { isLine, newLine, stepLine, type LineState } from './line';
import { pieceOf } from './pieces';
import { handle, isPush, isToll, newPush, stepPush, type Push, type PushCommand, type PushEvent, type Toll } from './push';
import { colonyAt, contractOf, newBuilding, type Colony, type GameState, type Rival } from './state';
import type { GameEvent, System } from './systems';
import { canCall, type Tale } from './tale';

export type End = 'choice' | 'force';
/** On the way there, at the gate, in one of the two endings, and after it. */
export type HarbourPhase = 'away' | 'gate' | 'line' | 'push' | 'over';
/** What has become of a street of theirs: its lamps are lit, its doors are open to us, its people are on their way to the boats, or it is dark and empty. */
export type Street = 'lit' | 'open' | 'leaving' | 'dark';
export const STREETS = 4;
/** What a contract says of its harbour: who holds it and comes for us, with how many ships when nobody, one or both of the others fly beside us, and the days on which everybody we asked sends something. */
export interface HarbourPlan { readonly against: Omit<Timetable, 'ships'>; readonly ships: readonly [Timetable['ships'], Timetable['ships'], Timetable['ships']]; readonly gives: readonly number[] }

export interface HarbourState {
  phase: HarbourPhase;
  /** The tick it began. */
  since: number;
  /** The way that was chosen. A lost attempt takes it back. */
  end: End | null;
  /** Whether they have been played what we have, and how far his own people believed us then, from 0 to 1. */
  played: boolean;
  heard: number;
  /** From the gate inwards. */
  streets: Street[];
  line: LineState | null;
  /** The harbour being pushed in. Nothing else on the belt moves until it is over. */
  push?: Push | undefined;
  /** The last act is done, and only what is said after it is still to come. A save from then goes on there. */
  settled: boolean;
  /** Attempts that ended at the gate again. */
  tries: number;
  /** The last of them ended because nobody could hear us for too long. A save from before anybody said so has nothing here. */
  cutOff?: boolean | undefined;
  /** What all of them by force have cost us so far. A save from before anybody counted has none. */
  toll?: Toll | undefined;
}
export type HarbourCommand =
  | PushCommand
  /** At the gate: everything that was kept, and whoever came to say that it is true. */
  | { readonly type: 'playEvidence' }
  /** Once they have heard it. Refused while `shutBecause` says why. */
  | { readonly type: 'chooseEnd'; readonly end: End }
  /** Everything after it has been said, and the last call answered. This is what wins the contract. */
  | { readonly type: 'closeStory' };
export type HarbourEvent =
  | PushEvent
  | { readonly type: 'atTheGate' | 'evidencePlayed' | 'backAtTheGate' | 'harbourSettled' }
  | { readonly type: 'endChosen'; readonly end: End }
  /** Somebody we asked flies beside us in the raid that has begun, or has sent us something. */
  | { readonly type: 'friendsHere'; readonly rock: 0; readonly who: readonly Rival[] }
  | { readonly type: 'friendGave'; readonly who: Rival; readonly credits: number; readonly ore: Ore; readonly crates: number }
  /** A street of theirs has changed. 0 is the one at the gate. */
  | { readonly type: 'street'; readonly street: number; readonly now: Street };

/** How far they believe us with nothing in our hands, for each recording that was kept, and for somebody who was at that door. */
const BELIEF = { least: 0.1, each: 0.1, witness: 0.25 } as const;
export const heardFrom = ({ kept, elder }: Tale): number => BELIEF.least + BELIEF.each * kept.length + (elder === 'asked' ? BELIEF.witness : 0);

/** Who comes to help: everybody we asked. */
export const friendsOf = ({ tale }: GameState): readonly Exclude<Rival, 'hollum'>[] => [...(tale?.vex === 'asked' ? ['kryll' as const] : []), ...(tale?.elder === 'asked' ? ['grund' as const] : [])];
export const harbourRock = (state: GameState): BeltRock | undefined => {
  const who = contractOf(state).harbour?.against.who;
  // Pushed in, it is a part of ours.
  return who === undefined ? undefined : state.belt.map.find(({ id, owner }) => owner === who || pieceOf(state, id)?.who === who);
};
/** From the gate on nobody is late, and nobody begins again from the first day. */
export const isAtHarbour = ({ harbour: { phase } }: GameState): boolean => phase !== 'away';

/** Whether it lies over our left shoulder, close enough to see its lamps: from the gate on, and for good once it has opened to us. Pushed in, it is a part of our place like any other. */
export const besideHarbour = ({ harbour: { phase, end } }: GameState): boolean => phase !== 'away' && end !== 'force';
/** Why an ending is shown, but shut. Null when it is open. */
export const shutBecause = ({ tale }: GameState, end: End): string | null => (end === 'force' || tale === null || canCall(tale) ? null : 'We pushed Vex and the Elder. Nobody is left to make the call with us');

function enter(state: GameState, phase: HarbourPhase): void { Object.assign(state.harbour, { phase, since: state.tick }); }
/** The next street that is still only lit opens its doors. */
export function openStreet(state: GameState, events: GameEvent[]): void { turnStreet(state, state.harbour.streets.indexOf('lit'), 'open', events); }
export function turnStreet(state: GameState, street: number, now: Street, events: GameEvent[]): void {
  const { streets } = state.harbour;
  if (streets[street] === undefined || streets[street] === now) return;
  streets[street] = now;
  events.push({ type: 'street', street, now });
}

/**
 * Whether losing the command centre there is no end of the contract. From the gate on it is not: whoever is flying the
 * attack leaves, the command stands again, damaged, and we are at the gate with the choice still to make.
 */
export function backToGate(state: GameState, colony: Colony, events: GameEvent[], cutOff = false): boolean {
  const { harbour } = state;
  if (colony !== state.rocks[0] || !isAtHarbour(state) || harbour.settled) return false;
  if (!colony.buildings.some(({ kind }) => kind === 'command')) {
    colony.buildings.push({ ...newBuilding(state.nextId, 'command', COMMAND_CELL, BUILD_TICKS), hurt: true });
    state.nextId += 1;
  }
  Object.assign(colony, { ships: colony.ships.filter(({ side }) => side === 'us'), shots: [], missiles: [], rockets: [], focus: null });
  state.raid.coming = [];
  state.belt.journeys = state.belt.journeys.filter(({ kind, side }) => side === 'us' || kind !== 'raid');
  // Whoever has opened to us stays open.
  const streets = harbour.streets.map((street): Street => (street === 'open' ? street : 'lit'));
  Object.assign(harbour, { end: null, line: null, push: undefined, streets, tries: harbour.tries + 1, cutOff });
  enter(state, 'gate');
  events.push({ type: 'backAtTheGate' });
  return true;
}

/** What each of them can spare: Vex has a purse, and the Elder's people have stone and fuel. Ships come from both. */
const BRINGS: Readonly<Record<Exclude<Rival, 'hollum'>, { readonly ships: number; readonly credits: number; readonly crates: number }>> = { kryll: { ships: 2, credits: 350, crates: 0 }, grund: { ships: 2, credits: 0, crates: 12 } };
/** What the engines burn, and what else is of use to anybody. */
const SENT: readonly Ore[] = ['ember', 'verdite'];
/** Before the gate he sends whoever believes him, and everybody we asked is there too. Nobody we pushed is. */
function onTheWay(state: GameState, events: GameEvent[]): void {
  const plan = contractOf(state).harbour, [anvil] = state.rocks, friends = friendsOf(state);
  if (plan === undefined) return;
  keepComing(state, { ...plan.against, ships: plan.ships[friends.length] ?? plan.ships[0] }, events);
  if (friends.length > 0 && events.some((event) => event.type === 'raid' && event.rock === 0 && event.who === plan.against.who)) {
    friends.forEach((who, side) => { for (let n = 0; n < BRINGS[who].ships; n += 1) anvil.ships.push(newWarship(state, 'us', 'raider', { x: (side === 0 ? 1 : -1) * (300 + n * 60), y: 180 + n * 50, heading: side === 0 ? Math.PI : 0 }, { colours: who })); });
    events.push({ type: 'friendsHere', rock: 0, who: friends });
  }
  const turn = plan.gives.findIndex((day) => state.tick === (day - 1) * DAY);
  for (const who of turn < 0 ? [] : friends) {
    const { credits, crates: most } = BRINGS[who], ore = SENT[turn % SENT.length] ?? 'ember', crates = Math.max(0, Math.min(most, storeSize(anvil) - stored(anvil)));
    state.credits += credits;
    anvil.stores[ore] += crates;
    events.push({ type: 'friendGave', who, credits, ore, crates });
  }
}

const newStreets = (): Street[] => Array<Street>(STREETS).fill('lit');
const newHarbour = (): HarbourState => ({ phase: 'away', since: 0, end: null, played: false, heard: 0, streets: newStreets(), line: null, settled: false, tries: 0 });
/** Whether we lie beside it, and nothing is being fought over our heads. */
function reached(state: GameState): boolean {
  const there = harbourRock(state), anvil = beltRock(state, 0);
  return there !== undefined && anvil !== undefined && state.burn.flight === null && distance(anvil, there) <= NEAR && state.rocks[0].ships.every(({ side }) => side === 'us');
}
/** Where it comes to rest against ours, once every deck has been pushed in. */
export const PUSHED_TO = { x: -214, y: -132 } as const;
/** The last act by force is over: all of Concord is one place, and dark but for ours. */
function beWhole(state: GameState, events: GameEvent[]): void {
  const spot = harbourRock(state), there = spot === undefined ? undefined : colonyAt(state, spot.id);
  state.harbour.push = undefined;
  if (there !== undefined) belong(state, there, { who: 'hollum', how: 'pushed', at: PUSHED_TO, lost: { ours: [], theirs: [] } }, events);
  settle(state, events);
}
function settle(state: GameState, events: GameEvent[]): void { state.harbour.settled = true; events.push({ type: 'harbourSettled' }); }

export const harbour: System = {
  slice: {
    name: 'harbour',
    // Put together only when a save is read, because these files import one another.
    whole: (value) => shape<HarbourState>({
      phase: one('away', 'gate', 'line', 'push', 'over'), since: count, end: one(null, 'choice', 'force'), played: flag, heard: number, streets: (all) => list(one('lit', 'open', 'leaving', 'dark'))(all) && (all as unknown[]).length === STREETS,
      line: orNull(isLine), push: (all) => all === undefined || isPush(all), settled: flag, tries: count, cutOff: (all) => all === undefined || flag(all), toll: (all) => all === undefined || isToll(all),
    })(value),
  },
  start(state) { state.harbour = newHarbour(); },
  apply(state, command, events) {
    const { harbour: now, tale } = state;
    switch (command.type) {
      case 'playEvidence':
        if (now.phase !== 'gate' || now.played || tale === null) return true;
        now.played = true;
        now.heard = heardFrom(tale);
        events.push({ type: 'evidencePlayed' });
        return true;
      case 'chooseEnd':
        if (now.phase !== 'gate' || !now.played || shutBecause(state, command.end) !== null) return true;
        now.end = command.end;
        enter(state, command.end === 'choice' ? 'line' : 'push');
        if (command.end === 'choice') now.line = newLine(state); else { now.push = newPush(now.tries); now.toll ??= { gone: 0, hurt: [] }; }
        events.push({ type: 'endChosen', end: command.end });
        return true;
      case 'closeStory':
        if (now.settled && now.phase !== 'over') enter(state, 'over');
        return true;
      case 'swing': case 'drive': case 'sound': case 'stepOut':
        if (now.push === undefined) return true;
        handle(now.push, command, events, () => { turnStreet(state, now.push?.deck ?? 0, 'leaving', events); });
        if (command.type === 'stepOut' && now.push.phase === 'resting') beWhole(state, events);
        return true;
      default: return false;
    }
  },
  step(state, events) {
    const { harbour: now } = state;
    if (contractOf(state).harbour === undefined || now.settled) return;
    if (now.push !== undefined) {
      if (!stepPush(state, now.push, events, () => { turnStreet(state, now.push?.deck ?? 0, 'dark', events); })) backToGate(state, state.rocks[0], events);
      return;
    }
    if (now.phase === 'away') { onTheWay(state, events); if (reached(state)) { enter(state, 'gate'); events.push({ type: 'atTheGate' }); } return; }
    if (now.phase !== 'line' || now.line === null) return;
    stepLine(state, now.line, events);
    if (now.streets.every((street) => street === 'open')) settle(state, events);
  },
};
