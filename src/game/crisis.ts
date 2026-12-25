/** What arrives late in the open belt and threatens everyone. So far that is the recall: Helion sends a fleet to close the belt. */
import type { CrisisId } from '../story/crises';
import { COMMAND_CELL } from './board';
import { count, flag, list, one, orNull, shape } from './check';
import { DAY } from './content';
import { newShip } from './hulls';
import { MISSES } from './quick';
import { launch } from './raid';
import { mixSeed } from './rng';
import type { GameState, Rival } from './state';
import type { Command, GameEvent, System } from './systems';

const CRISIS_IDS: readonly CrisisId[] = ['caretakers', 'tide', 'recall'];
/** What somebody rings about, in the order that it happens. */
export const NEWS = ['warning', 'truce', 'arrival', 'middle', 'held', 'lost'] as const;
export type News = (typeof NEWS)[number];

export interface CrisisState {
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
}
export type CrisisCommand = { readonly type: 'newsHeard' };
export type CrisisEvent = { readonly type: 'crisisWarned' } | { readonly type: 'waveCame'; readonly wave: number } | { readonly type: 'crisisHeld' | 'crisisLost' };

/** The fleet: escorts in each wave, how many buildings each fires on, and the days between two waves. */
export const RECALL = { escorts: [3, 4, 2], volleys: 2, apart: 2.5, closer: { hp: 170, volleys: 3, speed: 60 } } as const;
/** Days that the closing ship is over us at the least, also when it finds nothing to fire on. */
const STAYS = 2;
/** Days after a hauler has left that it comes, when the next but one is on its way. */
const ARRIVES = 3.5;
/** The truce is offered this long after the warning. */
const TRUCE_AFTER = 2;

/** The rivals keep the peace from the warning on, and for the rest of the round if it was held. */
export const isTruce = ({ crisis: { now, over } }: GameState): boolean => now !== null && over !== 'lost';
/** Whoever offers the truce, and sends a ship. */
export const friendOf = ({ seed }: GameState): Rival => (['kryll', 'hollum', 'grund'] as const)[mixSeed(seed, 77) % 3] ?? 'kryll';

function warn(state: GameState, events: GameEvent[]): void {
  Object.assign(state.crisis, { now: 'recall', due: state.tick + (state.rules.haulerEvery + ARRIVES) * DAY, news: ['warning'] } satisfies Partial<CrisisState>);
  // Nobody robs us now, not even whoever had planned to.
  state.raid.coming = [];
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
  crisis.closer = null;
  crisis.over = over;
  crisis.news.push(over);
  for (const ship of anvil.ships) if (ship.side === 'helion') ship.mode = 'leave';
  events.push({ type: over === 'held' ? 'crisisHeld' : 'crisisLost' });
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
  if (crisis.now !== 'recall' || state.result !== null) return;
  spareCommand(state);
  if (crisis.over !== null) return;
  if (tick === crisis.due - (state.rules.haulerEvery + ARRIVES - TRUCE_AFTER) * DAY) crisis.news.push('truce');
  if (crisis.waves < RECALL.escorts.length && tick >= crisis.due + crisis.waves * RECALL.apart * DAY) sendWave(state, events);
  const { closer } = crisis;
  if (closer === null) return;
  if (events.some((event) => event.type === 'shipDown' && event.ship === closer)) end(state, 'held', events);
  else if (!state.rocks[0].ships.some(({ id }) => id === closer)) end(state, 'lost', events);
}

export const crisis: System = {
  slice: {
    name: 'crisis',
    whole: shape<CrisisState>({ now: one(null, ...CRISIS_IDS), due: count, news: list(one(...NEWS)), waves: count, closer: orNull(count), over: one(null, 'held', 'lost'), lamp: flag }),
  },
  start(state) { state.crisis = { now: null, due: 0, news: [], waves: 0, closer: null, over: null, lamp: false }; },
  apply(state, command: Command) {
    if (command.type !== 'newsHeard') return false;
    state.crisis.news.shift();
    return true;
  },
  step,
};
