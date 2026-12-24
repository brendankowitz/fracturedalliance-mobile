/**
 * Everything that crosses the belt map: scouts, settlers, freighters, fleets, raids, missiles and agents. Whoever sends
 * one off says when it is due. The belt moves them, and tells when one arrives with `{ type: 'arrived', journey }`.
 * The system that owns the kind acts on it in the same tick.
 */
import type { Point } from './board';
import { missilesLoad, type MissilesLoad } from './barrage';
import { scoutLoad, settlersLoad, type ScoutLoad, type SettlersLoad } from './belt';
import { count, isRecord, one, orNull, shape, type Check } from './check';
import { fleetLoad, type FleetLoad } from './fleet';
import { freighterLoad, type FreighterLoad } from './freight';
import { raidLoad, type RaidLoad } from './raid';
import { agentLoad, type AgentLoad } from './relations';
import type { GameState, Side } from './state';
import type { GameEvent } from './systems';

/** What each kind carries. The type and its check are in the file of the system that owns the kind. */
interface Loads {
  scout: ScoutLoad;
  settlers: SettlersLoad;
  freighter: FreighterLoad;
  fleet: FleetLoad;
  raid: RaidLoad;
  missiles: MissilesLoad;
  agent: AgentLoad;
}
export type JourneyKind = keyof Loads;
const KINDS: readonly JourneyKind[] = ['scout', 'settlers', 'freighter', 'fleet', 'raid', 'missiles', 'agent'];
/** Looked up only when a save is read, because these files import one another. */
const loads = (): Readonly<Record<JourneyKind, Check>> => ({
  scout: scoutLoad, settlers: settlersLoad, freighter: freighterLoad, fleet: fleetLoad, raid: raidLoad, missiles: missilesLoad, agent: agentLoad,
});

interface JourneyOf<Kind extends JourneyKind> {
  readonly id: number;
  readonly kind: Kind;
  readonly side: Side;
  /** A rock on the map, or null for somewhere beyond it. */
  readonly from: number | null;
  readonly to: number;
  /** The ticks it left and will arrive. */
  readonly left: number;
  readonly due: number;
  readonly load: Loads[Kind];
}
/** Told apart by `kind`, which also says what `load` is. */
export type Journey = { [Kind in JourneyKind]: JourneyOf<Kind> }[JourneyKind];
type Plan = { [Kind in JourneyKind]: Omit<JourneyOf<Kind>, 'id' | 'left'> }[JourneyKind];

export type JourneyEvent = { readonly type: 'setOff' | 'arrived'; readonly journey: Journey };

const outline = shape<Journey>({
  id: count, kind: one(...KINDS), side: one('us', 'kryll', 'hollum', 'grund', 'helion'), from: orNull(count), to: count, left: count, due: count, load: isRecord,
});
/** A function and not a constant, because the files that use it load before this one does. */
export function journey(value: unknown): boolean { return outline(value) && loads()[(value as Journey).kind]((value as Journey).load); }

export function sendOff(state: GameState, plan: Plan, events: GameEvent[]): Journey {
  // In a wreck field raiders come from anywhere, whoever sends them.
  const from = plan.kind === 'raid' && state.belt.shape === 'wrecks' ? null : plan.from, sent: Journey = { ...plan, from, id: state.nextId, left: state.tick };
  state.nextId += 1;
  state.belt.journeys.push(sent);
  events.push({ type: 'setOff', journey: sent });
  return sent;
}

/** Called by the belt, once a tick. */
export function moveJourneys(state: GameState, events: GameEvent[]): void {
  const { journeys } = state.belt;
  if (!journeys.some(({ due }) => due <= state.tick)) return;
  state.belt.journeys = journeys.filter(({ due }) => due > state.tick);
  for (const done of journeys) if (done.due <= state.tick) events.push({ type: 'arrived', journey: done });
}

/** Where ships come from that have no rock on the map. In a wreck field that is any side of it. */
const BEYOND: readonly [Point, ...Point[]] = [{ x: 50, y: -12 }, { x: 112, y: 40 }, { x: -12, y: 70 }, { x: 112, y: 100 }, { x: -12, y: 20 }];
export function endsOf({ belt: { map, shape: kind }, burn: { aims } }: GameState, { id, from, to }: Journey): readonly [Point, Point] {
  const place = (rock: number | null): Point => map.find((other) => other.id === rock) ?? BEYOND[kind === 'wrecks' ? id % BEYOND.length : 0] ?? BEYOND[0];
  // A raid goes to where we were, and not to where we have flown since.
  return [place(from), aims.find((aim) => aim.id === id) ?? place(to)];
}
/** Where on the map it is now. `part` is how far it is to the next tick. */
export function whereIs(state: GameState, journey: Journey, part = 0): Point {
  const { left, due } = journey, [a, b] = endsOf(state, journey), gone = Math.min(1, (state.tick + part - left) / Math.max(1, due - left));
  return { x: a.x + (b.x - a.x) * gone, y: a.y + (b.y - a.y) * gone };
}

/** Whether the player may see it: anything of ours, anything on its way to a rock of ours, and what passes near what we have seen. */
export function inSight(state: GameState, { side, from, to }: Journey): boolean {
  const ours = state.rocks.some((colony) => colony.rock === to && colony.owner === 'us');
  return side === 'us' || ours || state.belt.map.some((rock) => rock.seen && (rock.id === from || rock.id === to));
}
