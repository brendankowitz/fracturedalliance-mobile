/** A rival who looks for the same rock as we do. He sends one ship at a time, in plain sight, and only settles if we are slow. */
import { distance } from './board';
import { addColony, beltRock, homes, payToll, SCOUT, SETTLERS, ticksTo, type BeltRock } from './belt';
import { count, list, shape } from './check';
import { DAY } from './content';
import { sendOff } from './journeys';
import { planRaid } from './raid';
import { newRival } from './rival';
import { contractOf, dayOf, finished, type Colony, type GameState, type Rival } from './state';
import type { GameEvent } from './systems';

export interface Seeker {
  /** The tick he sends his next ship. */
  next: number;
  /** Rocks he has looked at. */
  looked: number[];
}
export const seeker = shape<Seeker>({ next: count, looked: list(count) });

/** Days he takes between two ships. */
const REST = 3;
/** When we have the rock he wanted, hired ships come to spoil it so many days later. He knows nothing about them. */
const SPITE = { days: 20, ships: 2, volleys: 1 } as const;

/** The rock he would settle: the best he could take from us, and never the last one that we could use. */
function wanted(state: GameState, looked: readonly number[]): BeltRock | null {
  const { belt: { map, journeys } } = state, missing = contractOf(state).belt?.missing, [anvil] = map;
  if (missing === undefined || anvil === undefined) return null;
  const has = map.filter((rock) => rock.rich.includes(missing));
  if (has.some((rock) => rock.owner === 'us')) return null;
  const free = has.filter((rock) => rock.owner === null), open = free.filter((rock) => looked.includes(rock.id) && !journeys.some(({ kind, to }) => kind === 'settlers' && to === rock.id));
  return free.length < 2 ? null : open.sort((a, b) => distance(a, anvil) - distance(b, anvil))[0] ?? null;
}

/** Whether a rock of ours has nothing on it but its command centre. */
export const standsAlone = (colony: Colony): boolean => !colony.buildings.some((b) => b.kind !== 'command' && finished(b));
/** His ships may hurt a command centre away from Anvil, but they turn round before they would destroy it. */
function haveMercy(state: GameState, who: Rival): void {
  for (const colony of homes(state)) {
    const command = colony.buildings.find(({ kind }) => kind === 'command');
    if (colony.rock === 0 || command === undefined || colony.ships.length === 0) continue;
    const last = command.hurt || state.rules.fragile || colony.shots.some(({ side, sky, target }) => side === who && !sky && target === command.cell);
    if (last) for (const ship of colony.ships) if (ship.side === who && (ship.target === command.cell || standsAlone(colony))) ship.mode = 'leave';
  }
}

export function seek(state: GameState, events: GameEvent[]): void {
  const plan = contractOf(state).belt?.seeker, { seeker: him, map } = state.belt;
  if (plan === undefined || him === null) return;
  haveMercy(state, plan.who);
  const { who } = plan, home = map.find((rock) => rock.owner === who && !rock.broken);
  if (home === undefined) return;
  for (const event of [...events]) {
    if (event.type === 'settled' && beltRock(state, event.rock)?.rich.includes(contractOf(state).belt?.missing ?? 'nightglass') === true && state.relations.trust[who] < 3 && !isQuiet(state)) {
      planRaid(state, { who, rock: event.rock, ships: SPITE.ships, volleys: SPITE.volleys, due: state.tick + SPITE.days * DAY }, events);
    }
    if (event.type !== 'arrived' || event.journey.side !== who) continue;
    const { kind, to } = event.journey, rock = beltRock(state, to);
    if (rock === undefined || rock.id === home.id) continue;
    if (kind === 'scout') {
      him.looked.push(to);
      sendOff(state, { kind, side: who, from: to, to: home.id, due: state.tick + ticksTo(state, to, home.id, SCOUT.speed, who), load: {} }, events);
    } else if (kind === 'settlers' && rock.owner === null) {
      addColony(state, newRival(state, to, who, 1));
      events.push({ type: 'claimed', rock: to, who });
    }
  }
  if (state.tick < him.next || state.belt.journeys.some(({ kind, side }) => side === who && (kind === 'scout' || kind === 'settlers'))) return;
  him.next = state.tick + REST * DAY;
  const goal = dayOf(state) >= plan.settles ? wanted(state, him.looked) : null;
  if (goal !== null) {
    payToll(state, who, home.id, goal.id, events);
    sendOff(state, { kind: 'settlers', side: who, from: home.id, to: goal.id, due: state.tick + ticksTo(state, home.id, goal.id, SETTLERS.speed, who), load: { people: SETTLERS.people, kit: true, struck: false } }, events);
    return;
  }
  const next = map.filter((rock) => rock.owner === null && !him.looked.includes(rock.id)).sort((a, b) => distance(a, home) - distance(b, home))[0];
  if (next === undefined) return;
  payToll(state, who, home.id, next.id, events);
  sendOff(state, { kind: 'scout', side: who, from: home.id, to: next.id, due: state.tick + ticksTo(state, home.id, next.id, SCOUT.speed, who), load: {} }, events);
}

/** On a belt of two clusters our side is left in peace, until somebody has crossed the gap to live there. */
export function isQuiet(state: GameState): boolean {
  const near = (id: number): boolean => (beltRock(state, id)?.y ?? 0) > 66;
  return state.belt.shape === 'clusters' && homes(state).every(({ rock }) => near(rock)) && !state.rocks.some(({ rock, owner }) => owner !== 'us' && near(rock));
}
