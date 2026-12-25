/** What arrives late in the open belt and threatens everyone. Each belt has one of them: the recall, in which Helion sends a fleet to close the belt, the great tide, whose own rules are in tide.ts, or the caretakers, with theirs in care.ts. */
import type { CrisisId } from '../story/crises';
import { COMMAND_CELL } from './board';
import { sendTo, stepCare, type Mark } from './care';
import { count, flag, list, number, one, orNull, shape } from './check';
import { DAY } from './content';
import { areTidying, isCare } from './glue';
import { newShip } from './hulls';
import { MISSES } from './quick';
import { launch } from './raid';
import { createRng, mixSeed } from './rng';
import { finished, type GameState, type Rival } from './state';
import type { Command, GameEvent, System } from './systems';
import { isFalling, isTide, stepTide } from './tide';
import { hauler } from './trade';

/** In the order that they came into the game, so that a round of an older one still finds its own. */
const CRISIS_IDS: readonly CrisisId[] = ['recall', 'tide', 'caretakers'];
/** How many a belt could have before a round kept that itself. */
export const AMONG_BEFORE = 2;
/** What somebody rings about, in the order that it happens. */
export const NEWS = ['warning', 'truce', 'arrival', 'middle', 'held', 'lost'] as const;
export type News = (typeof NEWS)[number];

export interface CrisisState {
  /** How many there were to choose from when this round began. A round from before the caretakers keeps the one it was dealt. */
  among: number;
  /** What threatens this belt, from the warning to the end of the round. */
  now: CrisisId | null;
  /** The tick it arrives. */
  due: number;
  /** Calls that nobody has answered yet, the first one first. */
  news: News[];
  /** Waves of the recall that have come. */
  waves: number;
  /** The closing ship, while it is over us. */
  closer: number | null;
  over: 'held' | 'lost' | null;
  /** Whether it put out one of the lamps, or lit one again. With none to put out or light, it does not. */
  lamp: boolean;
  /** The first hauler that asks for less because we held, or 0. */
  owed: number;
  /** In the tide: how far we have slipped, from 0 to 1, where we are lost. */
  slip: number;
  /** Whether we give all we have: the engines burn twice the ember for twice the push, or against the caretakers everybody helps. */
  hard: boolean;
  /** Ticks for which the crate in the fire keeps one engine going. */
  fuel: number;
  /** Whether they burned in the last tick. */
  lit: boolean;
  /** What the caretakers have put a flag on, or glue, the oldest first. */
  marks: Mark[];
  /** The building that the player wants to have back first. */
  first: number | null;
}
export type CrisisCommand = { readonly type: 'newsHeard' | 'giveAll' } | { readonly type: 'sendTo'; readonly cell: number };
export type CrisisEvent = { readonly type: 'crisisWarned' } | { readonly type: 'waveCame'; readonly wave: number } | { readonly type: 'crisisHeld' | 'crisisLost' | 'tideCame' | 'highTide' | 'enginesOut' | 'caretakersCame' | 'caretakersHurry' } | { readonly type: 'glued' | 'freed'; readonly id: number };

/** The fleet: escorts in each wave, how many buildings each fires on, and the days between two waves. */
export const RECALL = { escorts: [3, 4, 2], volleys: 2, apart: 2.5, closer: { hp: 170, volleys: 3, speed: 60 } } as const;
/** Days that the closing ship is over us at the least, also when it finds nothing to fire on. */
const STAYS = 2;
/** Days after a hauler has left that it comes, when the next but one is on its way. */
const ARRIVES = 3.5;
/** The truce is offered this long after the warning. */
const TRUCE_AFTER = 2;

/** Buildings that break when we slip all the way, or when the caretakers have finished with us. */
const BREAKS = 3;
/** The one that threatens this belt. It comes from the seed, so everyone with the same code meets the same one. */
export const crisisOf = (seed: number, among = CRISIS_IDS.length): CrisisId => CRISIS_IDS[Math.floor(createRng(mixSeed(seed, 78)).next() * among)] ?? 'recall';

/** The rivals keep the peace from the warning on, and for the rest of the round if it was held. */
export const isTruce = ({ crisis: { now, over } }: GameState): boolean => now !== null && over !== 'lost';
/** Whoever offers the truce, and sends a ship. */
export const friendOf = ({ seed }: GameState): Rival => (['kryll', 'hollum', 'grund'] as const)[mixSeed(seed, 77) % 3] ?? 'kryll';

function warn(state: GameState, events: GameEvent[]): void {
  Object.assign(state.crisis, { now: crisisOf(state.seed, state.crisis.among), due: state.tick + (state.rules.haulerEvery + ARRIVES) * DAY, news: ['warning'] } satisfies Partial<CrisisState>);
  // Nobody robs us now, not even whoever had planned to.
  state.raid.coming = [];
  // The key for it turns into another one, so nobody could end it.
  if (isTide(state) || isCare(state)) state.rocks[0].alert = false;
  events.push({ type: 'crisisWarned' });
}

function sendWave(state: GameState, events: GameEvent[]): void {
  const { crisis, rocks: [anvil], relations } = state, { escorts, volleys, closer } = RECALL, last = crisis.waves === escorts.length - 1;
  if (last) {
    const ship = { ...newShip(state, 'helion', 'raider', { x: 0, y: -620, heading: Math.PI / 2 }, closer.volleys), hp: closer.hp, most: closer.hp, speed: closer.speed };
    anvil.ships.push(ship);
    crisis.closer = ship.id;
  }
  relations.helper = friendOf(state);
  // It is still here when the wave before has not gone yet.
  if (!anvil.ships.some(({ side, flagship }) => side === 'us' && !flagship)) anvil.ships.push(newShip(state, 'us', 'raider', { x: 330, y: 170, heading: Math.PI + 0.5 }));
  launch(state, anvil, { who: 'helion', ships: escorts[crisis.waves] ?? 0, volleys }, events);
  crisis.waves += 1;
  if (crisis.waves === 1) crisis.news.push('arrival');
  if (last) crisis.news.push('middle');
  events.push({ type: 'waveCame', wave: crisis.waves });
}

function end(state: GameState, over: 'held' | 'lost', events: GameEvent[]): void {
  const { crisis, quick, rocks: [anvil] } = state;
  // A bad fight costs a chance, but never the last one. A good one gives a chance back, or is as good as a full hauler when none is gone.
  crisis.lamp = over === 'held' ? quick.missed > 0 : quick.missed < MISSES - 1;
  if (crisis.lamp) quick.missed += over === 'held' ? -1 : 1;
  else if (over === 'held') quick.filled += 1;
  // One that is here has said what it wants, so the next one pays.
  if (over === 'held') crisis.owed = quick.hauler + (hauler(state).docked ? 1 : 0);
  crisis.closer = null;
  crisis.over = over;
  crisis.news.push(over);
  for (const ship of anvil.ships) if (ship.side === 'helion') ship.mode = 'leave';
  if (crisis.now !== 'recall' && over === 'lost') shakeLoose(state);
  // Whatever they glued comes loose when they go.
  crisis.marks = [];
  events.push({ type: over === 'held' ? 'crisisHeld' : 'crisisLost' });
}

/** Some of what stands breaks as we go down, or as we get it out of the glue: never the command centre, nor an engine, which was built to be shaken. */
function shakeLoose({ seed, nextId, rocks: [anvil] }: GameState): void {
  const loose = anvil.buildings.filter((b) => finished(b) && !b.hurt && b.kind !== 'command' && b.kind !== 'engine');
  for (let n = 0; n < BREAKS && loose.length > 0; n += 1) for (const b of loose.splice(mixSeed(seed, nextId + n) % loose.length, 1)) b.hurt = true;
}

/** They have come to close the belt, not to end the colony: their ships leave the command centre alone, even when nothing else stands. */
function spareCommand({ crisis, tick, rocks: [anvil] }: GameState): void {
  for (const ship of anvil.ships) if (ship.side === 'helion' && ship.target === COMMAND_CELL) { ship.target = null; ship.mode = 'leave'; }
  // The closing ship flies on over us all the same, so that everybody has seen what closed the belt.
  const ship = anvil.ships.find(({ id }) => id === crisis.closer), came = crisis.due + (RECALL.escorts.length - 1) * RECALL.apart * DAY;
  if (ship?.mode === 'leave' && ship.target === null && ship.volleys > 0 && tick < came + STAYS * DAY) { ship.mode = 'away'; ship.coast = 1; }
  anvil.shots = anvil.shots.filter(({ side, sky, target }) => side !== 'helion' || sky || target !== COMMAND_CELL);
}

function step(state: GameState, events: GameEvent[]): void {
  const { crisis, tick } = state;
  if (events.some(({ type }) => type === 'crisisDue')) warn(state, events);
  if (crisis.now === null || state.result !== null) return;
  if (crisis.now === 'recall') spareCommand(state);
  if (crisis.over !== null) return;
  if (tick === crisis.due - (state.rules.haulerEvery + ARRIVES - TRUCE_AFTER) * DAY) crisis.news.push('truce');
  if (crisis.now === 'tide') { const over = stepTide(state, events); if (over !== null) end(state, over, events); return; }
  if (crisis.now === 'caretakers') { const over = stepCare(state, events); if (over !== null) end(state, over, events); return; }
  if (crisis.waves < RECALL.escorts.length && tick >= crisis.due + crisis.waves * RECALL.apart * DAY) sendWave(state, events);
  const { closer } = crisis;
  if (closer === null) return;
  if (events.some((event) => event.type === 'shipDown' && event.ship === closer)) end(state, 'held', events);
  else if (!state.rocks[0].ships.some(({ id }) => id === closer)) end(state, 'lost', events);
}

export const crisis: System = {
  slice: {
    name: 'crisis',
    whole: shape<CrisisState>({ among: count, now: one(null, ...CRISIS_IDS), due: count, news: list(one(...NEWS)), waves: count, closer: orNull(count), over: one(null, 'held', 'lost'), lamp: flag, owed: count, slip: number, hard: flag, fuel: number, lit: flag, marks: list(shape<Mark>({ id: count, glued: flag, due: count, left: number })), first: orNull(count) }),
  },
  start(state) { state.crisis = { among: CRISIS_IDS.length, now: null, due: 0, news: [], waves: 0, closer: null, over: null, lamp: false, owed: 0, slip: 0, hard: false, fuel: 0, lit: false, marks: [], first: null }; },
  apply(state, command: Command) {
    if (command.type === 'giveAll') { if (isFalling(state) || areTidying(state)) state.crisis.hard = !state.crisis.hard; return true; }
    if (command.type === 'sendTo') { sendTo(state, command.cell); return true; }
    if (command.type !== 'newsHeard') return false;
    state.crisis.news.shift();
    return true;
  },
  step,
};
