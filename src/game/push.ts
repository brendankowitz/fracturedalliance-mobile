/**
 * The harbour pushed in, one deck after another. Whoever does it sounds the siren first, waits until every ferry is out,
 * and only then leans on it, while everything he still has comes down on us. Our guns go where the thumb is.
 * No day goes by meanwhile, and nobody is ever hurt. Times are in seconds.
 */
import { SLOW } from './approach';
import { ground } from './board';
import { count, flag, list, number, one, shape, type Check } from './check';
import { TICKS_PER_SECOND } from './content';
import { inPicture, strike } from './raid';
import { createRng } from './rng';
import type { Building, GameState } from './state';
import type { GameEvent } from './systems';
import { shootsShips } from './turrets';

/** One of his that comes down on us: a shot, or a ship that turns round when our guns have found it. */
export interface Threat {
  readonly kind: 'shot' | 'ship';
  /** Where along our edge it will come down, from -1 to 1. */
  readonly lane: number;
  /** Seconds until it is here, which stand still once that is decided, and how long our guns have been on it. */
  left: number;
  /** And how many it takes altogether. */
  readonly flight: number;
  held: number;
  state: 'coming' | 'stopped' | 'through';
  /** Seconds since that was decided. */
  age: number;
}
/** Buildings that pushing the harbour in has cost us, and the ids of those that it damaged and that still stood then. */
export interface Toll { gone: number; hurt: number[] }
export const isToll: Check = shape<Toll>({ gone: count, hurt: list(count) });
const PHASES = ['closing', 'siren', 'clearing', 'pushing', 'quiet', 'resting'] as const;
export interface Push {
  phase: (typeof PHASES)[number];
  age: number;
  since: number;
  /** Steps of the board between the two edges. */
  gap: number;
  speed: number;
  /** The one big button is down. */
  on: boolean;
  /** Where the thumb wants the guns, and where they are by now, from -1 to 1. */
  aim: number;
  guns: number;
  threats: Threat[];
  /** Seconds until he sends another, how many he has sent, and where the last one was going. */
  next: number;
  sent: number;
  lane: number;
  /** The deck that is in front of us, from 0. At `DECKS` there is none left. */
  deck: number;
  /** Ferries that are still in it, and seconds until the next one leaves. */
  inside: number;
  lift: number;
  /** How often somebody pushed while there were people in there. */
  hurried: number;
  /** How hard we push, how much of this deck is done, and how hot the seam is, all from 0 to 1. */
  power: number;
  worked: number;
  heat: number;
  scorch: number;
  /** What our edge can still take. With nothing left we have to go back to the gate. */
  edge: number;
}
export type PushCommand =
  /** From -1 to 1 along our edge. */
  | { readonly type: 'swing'; readonly across: number }
  /** The one big button. It holds the engines back on the way, and pushes once a deck is empty. */
  | { readonly type: 'drive'; readonly on: boolean }
  | { readonly type: 'sound' }
  /** Has seen what became of it. */
  | { readonly type: 'stepOut' };
export type PushEvent =
  /** Somebody pushed while there were ferries in there, and the engines were taken off at once. */
  | { readonly type: 'hurried'; readonly inside: number }
  | { readonly type: 'ferryOut'; readonly deck: number; readonly inside: number }
  | { readonly type: 'threat'; readonly now: 'stopped' | 'through'; readonly kind: Threat['kind']; readonly lane: number };
export const pushes = ({ type }: { readonly type: string }): boolean => type === 'swing' || type === 'drive' || type === 'sound' || type === 'stepOut';

export const DECKS = 4, EDGE = 6, GAP = 300;
/** Whoever has been driven back before knows better where to stand: so much more our edge takes for each time, up to so often. */
const LEARNT = 2, OFTEN = 3;
/** The ferries in each deck. */
export const FERRIES = [3, 3, 4, 4] as const;
/** Seconds of siren before the first of them leaves, between two of them, and from the last one until its lamps go out. */
const SIREN = 2.4, LIFT = 2.1, LAST = 1.6;
/** For so long nobody dares to leave after somebody has pushed too soon. */
const HUSH = 2.5;
/** From when it is sent until it is here, and how long our guns have to be on it. */
export const FLIGHT = { shot: 3.8, ship: 5 } as const;
/** How much slower the first of them come, so that anybody can see how it is done. */
const LEARNING = [2, 1.5] as const;
const NEEDS = { shot: 0.45, ship: 0.95 } as const;
/** Our guns reach whatever is this near. */
export const RANGE = 2.3;
/** Seconds between two of them, on the way and then for each deck. */
const EVERY = [3.4, 3, 2.7, 2.4, 2.2] as const;
/** How fast the seam cools, each second. */
const COOLS = 0.42;
const FAST = 19, CREEP = 7.5, WORK = 6;
/** The edge can be this hot for so long before something beside it gives way. */
const SCORCH = 1.6;
/** Until everybody has understood that it is over, and has seen how dark it is. */
const QUIET = 8;
/** Half as wide as the edge that they come down on, in the picture. */
export const WIDE = 170;

const TICK = 1 / TICKS_PER_SECOND;
const towards = (seconds: number): number => TICK / (TICK + seconds);
export const newPush = (tries: number): Push => ({
  phase: 'closing', age: 0, since: 0, gap: GAP, speed: 9, on: false, aim: 0, guns: 0, threats: [], next: 1.5, sent: 0, lane: 0,
  deck: 0, inside: 0, lift: 0, hurried: 0, power: 0, worked: 0, heat: 0, scorch: 0, edge: EDGE + LEARNT * Math.min(OFTEN, tries),
});
export const isPush: Check = shape<Push>({
  phase: one(...PHASES), age: number, since: number, gap: number, speed: number, on: flag, aim: number, guns: number,
  threats: list(shape<Threat>({ kind: one('shot', 'ship'), lane: number, left: number, flight: number, held: number, state: one('coming', 'stopped', 'through'), age: number })),
  next: number, sent: count, lane: number, deck: count, inside: count, lift: number, hurried: count, power: number, worked: number, heat: number, scorch: number, edge: count,
});

/** How far to each side of where they point our guns cover. Every turret that works makes that wider. */
export const coverOf = (state: GameState): number => 0.15 + 0.02 * Math.min(5, state.rocks[0].buildings.filter((b) => b.on && shootsShips(b)).length);
/** The one that is here first. */
export const nearest = ({ threats }: Push): Threat | undefined => threats.filter(({ state }) => state === 'coming').sort((a, b) => a.left - b.left)[0];
/** The way that is done, over all of it, from 0 to 1. */
export const pushedIn = ({ deck, worked, phase }: Push): number => (phase === 'closing' ? 0 : Math.min(1, (deck + worked) / DECKS));

/** What stands nearest to where something comes down. The command centre is only hit once there is nothing else. */
function inTheWay(buildings: readonly Building[], lane: number): Building | undefined {
  const far = ({ cell, kind }: Building): number => { const { x, y } = inPicture(ground(cell)); return Math.abs(x - lane * WIDE) + (y + 120) * 0.5 + (kind === 'command' ? 1e4 : 0); };
  return [...buildings].sort((a, b) => far(a) - far(b))[0];
}
/** One gets through. A shield that still stands takes it, and then our edge feels nothing. */
function land(state: GameState, push: Push, lane: number, events: GameEvent[]): void {
  const [anvil] = state.rocks, building = inTheWay(anvil.buildings.filter(({ kind }) => kind !== 'command'), lane), before = events.length;
  if (building !== undefined) strike(state, anvil, building.cell, { x: lane * WIDE - 60, y: -190 }, events);
  const done = events.slice(before).map(({ type }) => type), { toll } = state.harbour;
  if (building !== undefined && toll !== undefined) {
    if (done.includes('hit')) toll.hurt.push(building.id);
    if (done.includes('destroyed')) { toll.gone += 1; toll.hurt = toll.hurt.filter((id) => id !== building.id); }
  }
  if (!done.includes('shielded')) push.edge = Math.max(0, push.edge - 1);
}

function send(state: GameState, push: Push): void {
  const rng = createRng(state.rng);
  // Never twice to the same place, or nobody would have to move.
  let lane = push.lane;
  while (Math.abs(lane - push.lane) < 0.35) lane = (rng.next() * 2 - 1) * 0.86;
  state.rng = rng.state;
  push.sent += 1;
  push.lane = lane;
  push.next = EVERY[push.phase === 'closing' ? 0 : push.deck + 1] ?? 3;
  const kind = push.sent % 3 === 0 ? 'ship' : 'shot';
  const flight = FLIGHT[kind] * (LEARNING[push.sent - 1] ?? 1);
  push.threats.push({ kind, lane, left: flight, flight, held: 0, state: 'coming', age: 0 });
}
function defend(state: GameState, push: Push, events: GameEvent[]): void {
  const cover = coverOf(state);
  push.guns += (push.aim - push.guns) * towards(0.3);
  for (const threat of push.threats) {
    threat.age += TICK;
    if (threat.state !== 'coming') continue;
    threat.left = Math.max(0, threat.left - TICK);
    if (threat.left <= RANGE && Math.abs(threat.lane - push.guns) <= cover) threat.held += TICK;
    threat.state = threat.held >= NEEDS[threat.kind] ? 'stopped' : threat.left === 0 ? 'through' : 'coming';
    if (threat.state === 'coming') continue;
    threat.age = 0;
    events.push({ type: 'threat', now: threat.state, kind: threat.kind, lane: threat.lane });
    if (threat.state === 'through') land(state, push, threat.lane, events);
  }
  push.threats = push.threats.filter(({ state: now, age }) => now === 'coming' || age < 3);
  push.next -= TICK;
  if (push.next <= 0) send(state, push);
}

function enter(push: Push, phase: Push['phase']): void { push.phase = phase; push.since = 0; push.on = false; }
function close(state: GameState, push: Push, events: GameEvent[]): void {
  push.speed += ((push.on ? CREEP : FAST) - push.speed) * towards(push.on ? 3 : 5);
  push.gap = Math.max(0, push.gap - push.speed * TICK);
  if (push.gap > 0) return;
  // Whoever arrives too fast feels it.
  if (push.speed > SLOW) land(state, push, 0, events);
  enter(push, 'siren');
}
/** They leave one after another. Nobody pushes before the last of them is out, whatever the thumb does. */
function clear(push: Push, events: GameEvent[], dark: () => void): void {
  if (push.on) push.lift = Math.max(push.lift, HUSH);
  push.lift -= TICK;
  if (push.lift > 0) return;
  if (push.inside === 0) { dark(); enter(push, 'pushing'); return; }
  push.inside -= 1;
  push.lift = push.inside === 0 ? LAST : LIFT;
  events.push({ type: 'ferryOut', deck: push.deck, inside: push.inside });
}
/** Stone against steel, for as long as the thumb is down. It never slides back. */
function lean(state: GameState, push: Push, events: GameEvent[]): void {
  push.power += (Number(push.on) - push.power) * towards(0.4);
  push.worked = Math.min(1, push.worked + (TICK * push.power) / WORK);
  push.heat = Math.max(0, Math.min(1, push.heat + TICK * (0.27 * push.power - COOLS * (1 - push.power))));
  push.scorch = push.heat < 1 ? 0 : push.scorch + TICK;
  if (push.scorch >= SCORCH) { push.scorch = 0; land(state, push, push.guns, events); }
  if (push.worked < 1) return;
  Object.assign(push, { worked: 0, power: 0, scorch: 0, deck: push.deck + 1 });
  if (push.deck < DECKS) { enter(push, 'siren'); return; }
  enter(push, 'quiet');
  // Whatever he still had out there goes home.
  for (const threat of push.threats) if (threat.state === 'coming') { threat.state = 'stopped'; threat.age = 0; }
}

/** One tick of it. `dark` is called when the last ferry has left the deck in front of us. False once our edge can take no more. */
export function stepPush(state: GameState, push: Push, events: GameEvent[], dark: () => void): boolean {
  push.age += TICK;
  push.since += TICK;
  if (push.phase !== 'pushing') push.heat = Math.max(0, push.heat - COOLS * TICK);
  if (push.phase === 'quiet' || push.phase === 'resting') {
    for (const threat of push.threats) threat.age += TICK;
    if (push.phase === 'quiet' && push.since >= QUIET) { push.threats = []; enter(push, 'resting'); }
    return true;
  }
  defend(state, push, events);
  if (push.phase === 'closing') close(state, push, events);
  else if (push.phase === 'clearing') clear(push, events, dark);
  else if (push.phase === 'pushing') lean(state, push, events);
  return push.edge > 0;
}
/** What the thumb does. */
export function handle(push: Push, command: PushCommand, events: GameEvent[], leaving: () => void): void {
  switch (command.type) {
    case 'swing': push.aim = Math.max(-1, Math.min(1, command.across)); return;
    case 'drive':
      if (command.on && !push.on && push.phase === 'clearing') { push.hurried += 1; events.push({ type: 'hurried', inside: push.inside }); }
      push.on = command.on && (push.phase === 'closing' || push.phase === 'clearing' || push.phase === 'pushing');
      return;
    case 'sound':
      if (push.phase !== 'siren') return;
      enter(push, 'clearing');
      push.inside = FERRIES[push.deck] ?? 0;
      push.lift = SIREN;
      leaving();
      return;
    case 'stepOut': return;
  }
}
/** A little after the last tick, for drawing it between that one and the next. */
export function betweenPush(push: Push, part: number): Push {
  const dt = part * TICK;
  return {
    ...push, age: push.age + dt, since: push.since + dt, gap: Math.max(0, push.gap - (push.phase === 'closing' ? push.speed * dt : 0)),
    threats: push.threats.map((threat) => ({ ...threat, left: threat.state === 'coming' ? Math.max(0, threat.left - dt) : threat.left, age: threat.age + dt })),
  };
}
