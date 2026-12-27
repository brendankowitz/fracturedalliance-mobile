/** Silos, warheads and strikes. A barrage is drawn as a line, crosses the map, and comes down where the line said. */
import { CELLS, distance, FLAT, ground, touches, type Point } from './board';
import { count, list, number, one, orNull, shape } from './check';
import { belt, inPieces } from './belt';
import { addCrater, colony as colonies } from './colony';
import { BUILD_TICKS, BUILDINGS, DAY, type Kind } from './content';
import { sendOff } from './journeys';
import { inPicture, pickTarget, strike, warning } from './raid';
import { provoke } from './relations';
import { arm } from './rival';
import { barred } from './joining';
import { onOurSide, OUR_SIDE } from './sides';
import { barred as closed, courtShield, isCourt, misdrawn } from './storm';
import { at, colonyAt, contractOf, finished, newBuilding, type Colony, type GameState, type Missile, type Side } from './state';
import type { Command, GameEvent, System } from './systems';
import { chance } from './war';

export const WARHEADS = ['blast', 'scatter', 'burner', 'breaker', 'decoy'] as const;
export type Warhead = (typeof WARHEADS)[number];
/** `hp`: one hit of a turret takes 3, so a scatter needs two, and a decoy keeps their turrets busy for four. */
export interface WarheadDef { readonly name: string; readonly cost: number; readonly hp: number; readonly does: string }
export const WARHEAD: Readonly<Record<Warhead, WarheadDef>> = {
  blast: { name: 'Blast', cost: 60, hp: 3, does: 'Flattens one building.' },
  scatter: { name: 'Scatter', cost: 50, hp: 4, does: 'Damages up to three, side by side.' },
  burner: { name: 'Burner', cost: 45, hp: 3, does: 'Starts a fire that spreads.' },
  breaker: { name: 'Breaker', cost: 120, hp: 3, does: 'A blast that ignores shields.' },
  decoy: { name: 'Decoy', cost: 20, hp: 10, does: 'Draws their turrets. No damage.' },
};
type Stock = Record<Warhead, number>;
const none = (): Stock => ({ blast: 0, scatter: 0, burner: 0, breaker: 0, decoy: 0 });

/** One barrage, from its launch to its last missile, and what it came to. */
export interface Salvo {
  /** The id of its journey. */
  readonly id: number;
  readonly side: Side;
  readonly rock: number;
  readonly size: number;
  /** Missiles still to come down, and those that were shot down. */
  left: number;
  down: number;
  /** How many burst on a great shield. */
  soaked: number;
  /** The cells it flattened, and those it set smoking, which the next one could finish. */
  flat: readonly number[];
  hurt: readonly number[];
}
export type Outcome = Pick<Salvo, 'flat' | 'hurt' | 'soaked'>;
interface Fire { readonly rock: number; readonly cell: number; /** The tick it jumps to the building beside it. It does so once, so a fire is a line to chase and not a flood. */ next: number | null }

export interface BarrageState {
  /** The most buildings one barrage has flattened. */
  best: number;
  /** What is in our silos. */
  stock: Stock;
  salvos: Salvo[];
  /** Our last one to land. */
  last: Salvo | null;
  /** Whether one of ours has been mostly shot down. */
  spoiled: boolean;
  fires: Fire[];
  /** A rock that fires on us by its own timetable, and that no truce covers. */
  annex: number | null;
  /** What stood on it at the start. It is always rebuilding, or a player who fired too early could never flatten six at once. */
  plan: { readonly kind: Kind; readonly cell: number }[];
  /** The tick of its next launch, and how many it has made. */
  next: number;
  sent: number;
  /** Whether one of theirs has hit anything of ours. */
  felt: boolean;
}

/** What a strike on the way carries, and the check for it in a save. */
export interface MissilesLoad { readonly shots: readonly { readonly warhead: Warhead; readonly cell: number }[] }
export const missilesLoad = shape<MissilesLoad>({ shots: list(shape<MissilesLoad['shots'][number]>({ warhead: one(...WARHEADS), cell: (value) => count(value) && Number(value) < CELLS })) });

/** What a warhead does under the rules of this game. */
export const warheadDoes = ({ rules }: GameState, kind: Warhead): string => (kind === 'scatter' && rules.scatterSplits ? 'Damages up to six, side by side.' : WARHEAD[kind].does);

export type BarrageCommand =
  | { readonly type: 'loadSilo'; readonly add: readonly Warhead[] }
  /** Draws a barrage from one place on their ground to another, with everything of these kinds that is loaded. */
  | { readonly type: 'barrage'; readonly rock: number; readonly from: Point; readonly to: Point; readonly use: readonly Warhead[] };
export type BarrageEvent =
  | { readonly type: 'loaded' }
  | { readonly type: 'launched'; readonly rock: number; readonly side: Side; readonly size: number }
  | { readonly type: 'landed'; readonly rock: number; readonly salvo: number; readonly cell: number; readonly warhead: Warhead; readonly at: Point }
  /** One of them comes into sight above a rock. */
  | { readonly type: 'falling'; readonly rock: number }
  /** One has burst on a great shield. */
  | { readonly type: 'soaked'; readonly rock: number; readonly salvo: number; readonly at: Point }
  | { readonly type: 'salvoOver'; readonly rock: number; readonly salvo: Salvo }
  | { readonly type: 'spread'; readonly rock: number; readonly cell: number };

/** Days our missiles take, when nothing says they must be seen coming. */
export const OUR_DAYS = 1.7;
/** Ticks between two missiles leaving a silo, the climb of each, and the way down. */
export const LAUNCH = { apart: 7, climb: 75 } as const;
const FALL = { apart: 8, life: 105, high: 330 } as const;
/** Days until a fire jumps. */
const SPREADS = 2;
/** The timetable of the Annex: its first launch, the days between two, and how soon it answers one of ours. */
const TIMETABLE = { first: 28, every: 24, answers: 14 } as const;
/**
 * The great shield of the Annex: how many missiles of each barrage burst on it, by how often the Annex has fired. It has
 * to open to fire, and each time leaves it weaker. Until the first time nothing gets through, so nobody wins in a week,
 * and one silo alone is never enough.
 */
const GREAT_SHIELD = [Infinity, 12, 6, 3, 0] as const;
/** How far down a missile is when it meets that shield. */
const DOME = 0.8;
/** Days between two buildings that the Annex puts back. */
const RESTORES = 4;
/** What Helion pays for each of their barrages that we sit through, so that whoever has lost the silos can always save up for new ones. */
export const DANGER_MONEY = 200;
/** The far corner of a rock, where nothing much stands. */
const CORNER = 0;
/** Craters a contract may add to our own rock. */
const NEW_CRATERS = 3;

export const silos = (colony: Colony): number => colony.buildings.filter((b) => b.kind === 'silo' && b.on).length;
const total = (stock: Stock): number => WARHEADS.reduce((sum, kind) => sum + stock[kind], 0);
export const loadedNow = (state: GameState): number => total(state.barrage.stock);
/** How many warheads there is room for. */
export const siloRoom = (state: GameState): number => state.rules.siloHolds * state.rocks.reduce((sum, colony) => sum + (colony.owner === 'us' ? colony.buildings.filter((b) => b.kind === 'silo' && finished(b)).length : 0), 0);
export const canUse = (state: GameState, warhead: Warhead): boolean => warhead !== 'burner' || state.rules.burners;
export const loadCost = (add: readonly Warhead[]): number => add.reduce((sum, kind) => sum + WARHEAD[kind].cost, 0);

const EVERY_CELL = Array.from({ length: CELLS }, (_, cell) => cell);
/** The cell that a place on the ground is nearest to. */
export const nearest = (p: Point): number => EVERY_CELL.reduce((best, cell) => (distance(ground(cell), p) < distance(ground(best), p) ? cell : best), 0);

/** Where each warhead of a barrage comes down. Decoys go first. The preview and the strike both come from here. */
export function fallOf(stock: Readonly<Stock>, use: readonly Warhead[], from: Point, to: Point): MissilesLoad['shots'] {
  const along = (kinds: readonly Warhead[]): MissilesLoad['shots'] => kinds.map((warhead, n) => {
    const p = kinds.length === 1 ? 0.5 : n / (kinds.length - 1);
    return { warhead, cell: nearest({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }) };
  });
  const armed = use.filter((kind) => kind !== 'decoy').flatMap((kind) => Array.from({ length: stock[kind] }, (_, n) => ({ kind, at: (n + 0.5) / stock[kind] })));
  // Each kind is spread evenly along the line.
  const mixed = armed.sort((a, b) => a.at - b.at || WARHEADS.indexOf(a.kind) - WARHEADS.indexOf(b.kind)).map(({ kind }) => kind);
  return [...along(new Array<Warhead>(use.includes('decoy') ? stock.decoy : 0).fill('decoy')), ...along(mixed)];
}

/** What stands in a cell and beside it, nearest first, for warheads that come apart. Bits of one are not what takes our command centre, however thin its walls, nor do they fall on the courthouse. */
const around = (state: GameState, colony: Colony, cell: number): number[] => [cell, ...colony.buildings.filter((b) => (colony.owner !== 'us' && !isCourt(state, colony.rock)) || b.kind !== 'command').map((b) => b.cell).filter((other) => touches(other, cell)).sort((a, b) => distance(ground(a), ground(cell)) - distance(ground(b), ground(cell)))];
/** The cells one warhead hits, one entry for each hit. */
function cellsHit(state: GameState, colony: Colony, warhead: Warhead, cell: number): number[] {
  switch (warhead) {
    case 'blast': case 'breaker': return [cell, cell];
    case 'scatter': return around(state, colony, cell).slice(0, state.rules.scatterSplits && colony.owner !== 'us' ? 6 : 3);
    case 'burner': return [cell];
    case 'decoy': return [];
  }
}

/** How many missiles of a barrage the great shield over a rock would stop now. */
export const greatShield = (state: GameState, rock: number): number => (rock === state.barrage.annex ? GREAT_SHIELD[Math.min(state.barrage.sent, GREAT_SHIELD.length - 1)] ?? 0 : isCourt(state, rock) ? courtShield(state) : 0);

/** The day the Annex next fires. */
export function firesOn(state: GameState): number {
  const { annex, next } = state.barrage, colony = annex === null ? undefined : colonyAt(state, annex), every = RESTORES * DAY;
  return Math.floor((colony !== undefined && silos(colony) === 0 ? Math.max(next, Math.ceil(state.tick / every) * every) : next) / DAY) + 1;
}

/** A game is what its save holds, so it can be copied as one. */
const copyOf = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState;

/** One tick of a copy of the game in which nobody shoots at missiles. */
function passes(copy: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  copy.tick += 1;
  for (const system of [colonies, belt, barrage]) system.step(copy, events);
  return events;
}
/** The game as it will be when a barrage launched now arrives: by then shields have rested, and buildings are mended or put back. */
export function ahead(state: GameState): GameState {
  const copy = copyOf(state), due = state.tick + flight();
  copy.belt.journeys = copy.belt.journeys.filter(({ kind }) => kind === 'missiles');
  while (copy.tick < due - 1) passes(copy);
  return copy;
}
/** What a barrage launched now does if nothing is shot down: the cells it flattens, and those it only damages. It is fired in a copy of the game, so it cannot say one thing and do another. */
export function foresee(state: GameState, rock: number, shots: MissilesLoad['shots'], then = ahead(state)): Outcome {
  const copy = copyOf(then);
  if (shots.length === 0) return { flat: [], hurt: [], soaked: 0 };
  const { id } = launchSalvo(copy, 'us', 0, rock, shots, copy.tick + 1, []);
  for (;;) for (const event of passes(copy)) if (event.type === 'salvoOver' && event.salvo.id === id) { const { flat, hurt, soaked } = event.salvo; return { flat, hurt, soaked }; }
}
const flight = (): number => Math.ceil(OUR_DAYS * DAY);

function launchSalvo(state: GameState, side: Side, from: number, to: number, shots: MissilesLoad['shots'], due: number, events: GameEvent[]): Salvo {
  const journey = sendOff(state, { kind: 'missiles', side, from, to, due, load: { shots } }, events);
  const salvo: Salvo = { id: journey.id, side, rock: to, size: shots.length, left: shots.length, down: 0, soaked: 0, flat: [], hurt: [] };
  state.barrage.salvos.push(salvo);
  events.push({ type: 'launched', rock: from, side, size: shots.length });
  return salvo;
}

/** Why nothing can be launched at a rock, in words for the player. Null when it can. */
export function grounded(state: GameState, rock: number): string | null {
  const target = colonyAt(state, rock);
  if (target === undefined || target.owner === 'us' || inPieces(state, rock)) return 'Nothing to fire at';
  if (onOurSide(state, rock)) return OUR_SIDE;
  if (barred(state, rock) !== null) return barred(state, rock);
  const court = closed(state, rock, 'missiles');
  if (court !== null) return court;
  if (!state.rocks.some((colony) => colony.owner === 'us' && silos(colony) > 0)) return 'Needs a working silo';
  if (loadedNow(state) === 0) return 'The silos are empty';
  return greatShield(state, rock) === Infinity ? 'Nothing gets in until they fire' : null;
}

/** A silo that is lost takes its warheads with it. */
export function loseStock(state: GameState): void {
  for (const kind of WARHEADS) while (loadedNow(state) > siloRoom(state) && state.barrage.stock[kind] > 0) state.barrage.stock[kind] -= 1;
}

function apply(state: GameState, command: Command, events: GameEvent[]): boolean {
  const { barrage } = state;
  if (command.type === 'loadSilo') {
    const cost = loadCost(command.add);
    if (command.add.length === 0 || cost > state.credits || loadedNow(state) + command.add.length > siloRoom(state) || !command.add.every((kind) => canUse(state, kind))) return true;
    state.credits -= cost;
    for (const kind of command.add) barrage.stock[kind] += 1;
    events.push({ type: 'loaded' });
    return true;
  }
  if (command.type !== 'barrage') return false;
  const target = colonyAt(state, command.rock), shots = fallOf(barrage.stock, command.use, command.from, command.to);
  const home = state.rocks.find((colony) => colony.owner === 'us' && silos(colony) > 0);
  if (target === undefined || home === undefined || grounded(state, command.rock) !== null || misdrawn(state, command.rock, command.from, command.to) !== null || shots.length === 0) return true;
  if (target.owner !== 'us' && target.rock !== barrage.annex) provoke(state, target.owner, events);
  for (const kind of command.use) barrage.stock[kind] = 0;
  launchSalvo(state, 'us', home.rock, target.rock, shots, state.tick + flight(), events);
  if (target.rock === barrage.annex) barrage.next = Math.min(barrage.next, state.tick + TIMETABLE.answers * DAY);
  return true;
}

/** The Annex puts back one building every few days, and a silo before anything else when it has none. */
function restore(state: GameState, annex: Colony): void {
  if (state.tick % (RESTORES * DAY) !== 0) return;
  const gone = state.barrage.plan.filter(({ cell }) => at(annex, cell) === undefined && !annex.site.craters.includes(cell)), lost = (silos(annex) === 0 ? gone.find(({ kind }) => kind === 'silo') : undefined) ?? gone[0];
  if (lost === undefined) return;
  annex.buildings.push(newBuilding(state.nextId, lost.kind, lost.cell, BUILD_TICKS));
  state.nextId += 1;
}

/** What the Annex sends. It grows, for as long as it has the silos. */
function answer(state: GameState, events: GameEvent[]): void {
  const { barrage } = state, annex = barrage.annex === null ? undefined : colonyAt(state, barrage.annex), [anvil] = state.rocks;
  // Once the order that it ran on has been found, it is switched off.
  if (annex === undefined || state.storm.phase !== 'shut') return;
  restore(state, annex);
  if (state.tick < barrage.next) return;
  // It is never more than a colony of this size can mend.
  const many = Math.min(3 + barrage.sent, 6 * silos(annex), Math.ceil(anvil.buildings.length / 4), 7);
  // Without a silo it is late, and fires as soon as it has one again.
  if (many === 0) return;
  barrage.next = state.tick + TIMETABLE.every * DAY;
  barrage.sent += 1;
  const taken = new Set<number | null>(), mix: readonly Warhead[] = barrage.sent < 3 ? ['scatter', 'blast'] : ['scatter', 'blast', 'burner'];
  const shots = Array.from({ length: many }, (_, n) => {
    // A command centre with nothing left around it is let off with a fright, so that there is a way back.
    const cell = anvil.buildings.length === 1 ? CORNER : pickTarget(state, anvil, taken) ?? CORNER;
    taken.add(cell);
    return { warhead: mix[(n + barrage.sent) % mix.length] ?? 'blast', cell };
  });
  launchSalvo(state, annex.owner, annex.rock, 0, shots, state.tick + warning(state), events);
}

/** Puts a barrage into the sky over the rock it was meant for. Each missile has a path of its own. */
function arrive(state: GameState, colony: Colony, side: Side, salvo: number, shots: MissilesLoad['shots']): void {
  shots.forEach(({ warhead, cell }, n) => {
    const { bend, x } = chance(state, (rng) => ({ bend: (rng.next() - 0.5) * 150, x: (rng.next() - 0.5) * 300 }));
    const start = { x: x + (side === 'us' ? 0 : 60), y: -430 };
    colony.missiles.push({ id: state.nextId, side, warhead, target: cell, ...start, start, bend, heading: Math.PI / 2, high: FALL.high, hp: WARHEAD[warhead].hp, salvo, age: -n * FALL.apart, life: FALL.life });
    state.nextId += 1;
  });
}

/** Where a missile is over the rock, so far along its way down: a curve that starts flat and ends steep. */
export function fallAt({ start, target, bend }: Pick<Missile, 'start' | 'target' | 'bend'>, p: number): Point & { readonly high: number } {
  const goal = ground(target), q = 1 - p, side = bend * 4 * p * q;
  return { x: start.x * q + goal.x * p + side, y: start.y * q + goal.y * p, high: FALL.high * (1 - p * p) + 10 };
}

function land(state: GameState, colony: Colony, { warhead, target, start }: Missile, salvo: Salvo, events: GameEvent[]): void {
  const { rock } = colony, from = { x: start.x, y: start.y * FLAT }, hits: GameEvent[] = [], stood = at(colony, target) !== undefined;
  events.push({ type: 'landed', rock, salvo: salvo.id, cell: target, warhead, at: from });
  for (const cell of cellsHit(state, colony, warhead, target)) strike(state, colony, cell, from, hits, { pierce: warhead === 'breaker' });
  if (warhead === 'blast' || warhead === 'breaker') {
    // With nothing left standing there, the ground itself gives way. Not where the Annex builds, or it could never be six buildings again.
    const made = colony.site.craters.length - 3, rebuilt = rock === state.barrage.annex && state.barrage.plan.some(({ cell }) => cell === target);
    if (at(colony, target) === undefined && !stood && colony.site.seams[target] === null && !rebuilt && (colony.owner !== 'us' || made < NEW_CRATERS)) addCrater(colony, target);
  } else if (warhead === 'burner' && at(colony, target)?.hurt === true) light(state, rock, target);
  events.push(...hits);
  for (const hit of hits) {
    if (hit.type === 'hit') salvo.hurt = [...salvo.hurt, hit.cell];
    if (hit.type === 'destroyed') { salvo.flat = [...salvo.flat, hit.cell]; salvo.hurt = salvo.hurt.filter((cell) => cell !== hit.cell); }
  }
  if (salvo.side === 'us') state.barrage.best = Math.max(state.barrage.best, salvo.flat.length);
}

function light(state: GameState, rock: number, cell: number): void {
  if (!state.barrage.fires.some((fire) => fire.rock === rock && fire.cell === cell)) state.barrage.fires.push({ rock, cell, next: state.tick + SPREADS * DAY });
}
/** A fire takes one building beside it after two days, and that one the next. Mending the building puts it out, and so does losing it. */
function burn(state: GameState, events: GameEvent[]): void {
  const { barrage } = state;
  barrage.fires = barrage.fires.filter(({ rock, cell }) => { const colony = colonyAt(state, rock); return colony !== undefined && at(colony, cell)?.hurt === true; });
  for (const fire of [...barrage.fires]) {
    const colony = colonyAt(state, fire.rock);
    if (fire.next === null || state.tick < fire.next || colony === undefined) continue;
    fire.next = null;
    const next = colony.buildings.find((b) => touches(b.cell, fire.cell) && !b.hurt && b.kind !== 'command' && finished(b));
    if (next === undefined) continue;
    next.hurt = true;
    light(state, fire.rock, next.cell);
    events.push({ type: 'spread', rock: fire.rock, cell: next.cell });
  }
}

function fly(state: GameState, colony: Colony, events: GameEvent[]): void {
  if (colony.missiles.length === 0) return;
  for (const missile of [...colony.missiles]) {
    missile.age += 1;
    if (missile.age <= 0) continue;
    if (missile.age === 1) events.push({ type: 'falling', rock: colony.rock });
    const p = Math.min(1, missile.age / missile.life), salvo = state.barrage.salvos.find(({ id }) => id === missile.salvo);
    Object.assign(missile, fallAt(missile, p));
    const soaked = salvo !== undefined && p >= DOME && (missile.age - 1) / missile.life < DOME && salvo.soaked < greatShield(state, colony.rock);
    if (p < 1 && !soaked) continue;
    colony.missiles = colony.missiles.filter((other) => other !== missile);
    if (salvo === undefined) continue;
    if (soaked) { salvo.soaked += 1; events.push({ type: 'soaked', rock: colony.rock, salvo: salvo.id, at: inPicture(missile, missile.high) }); } else land(state, colony, missile, salvo, events);
  }
}

/** Counts what is left of each barrage, and closes those that are over. */
function tally(state: GameState, events: GameEvent[]): void {
  const { barrage } = state;
  for (const salvo of [...barrage.salvos]) {
    if (state.belt.journeys.some(({ id }) => id === salvo.id)) continue;
    const left = colonyAt(state, salvo.rock)?.missiles.filter((missile) => missile.salvo === salvo.id).length ?? 0, landed = events.filter((event) => (event.type === 'landed' || event.type === 'soaked') && event.salvo === salvo.id).length;
    salvo.down += Math.max(0, salvo.left - left - landed);
    salvo.left = left;
    if (left > 0) continue;
    barrage.salvos = barrage.salvos.filter((other) => other !== salvo);
    if (salvo.side === 'us') { barrage.last = salvo; barrage.spoiled ||= salvo.down * 2 > salvo.size; }
    else if (colonyAt(state, salvo.rock)?.owner === 'us') barrage.felt ||= salvo.flat.length + salvo.hurt.length > 0;
    if (salvo.rock === 0) state.credits += DANGER_MONEY;
    events.push({ type: 'salvoOver', rock: salvo.rock, salvo });
  }
}

const salvo = shape<Salvo>({ id: count, side: one('us', 'kryll', 'hollum', 'grund', 'helion'), rock: count, size: count, left: count, down: count, soaked: count, flat: list(count), hurt: list(count) });
export const barrage: System = {
  slice: {
    name: 'barrage',
    whole: shape<BarrageState>({
      best: count, stock: shape<Stock>({ blast: count, scatter: count, burner: count, breaker: count, decoy: count }), salvos: list(salvo), last: orNull(salvo), spoiled: one(true, false),
      fires: list(shape<Fire>({ rock: count, cell: (value) => count(value) && Number(value) < CELLS, next: orNull(count) })), annex: orNull(count), plan: list(shape<BarrageState['plan'][number]>({ kind: (value) => typeof value === 'string' && value in BUILDINGS, cell: (value) => count(value) && Number(value) < CELLS })), next: number, sent: count, felt: one(true, false),
    }),
  },
  start(state) {
    const target = contractOf(state).goal.kind === 'barrage' ? state.rocks.find((colony) => colony.owner !== 'us') : undefined;
    state.barrage = { best: 0, stock: none(), salvos: [], last: null, spoiled: false, fires: [], annex: target?.rock ?? null, plan: [], next: TIMETABLE.first * DAY, sent: 0, felt: false };
    if (target === undefined) return;
    arm(state, target);
    state.barrage.plan = target.buildings.map(({ kind, cell }) => ({ kind, cell }));
    state.belt.map = state.belt.map.map((rock) => (rock.id === target.rock ? { ...rock, name: 'The Annex' } : rock));
  },
  apply,
  step(state, events) {
    for (const event of [...events]) {
      if (event.type !== 'arrived' || event.journey.kind !== 'missiles') continue;
      const { id, to, side, load } = event.journey, colony = colonyAt(state, to);
      if (colony !== undefined) arrive(state, colony, side, id, load.shots);
    }
    for (const colony of state.rocks) fly(state, colony, events);
    loseStock(state);
    tally(state, events);
    burn(state, events);
    answer(state, events);
  },
};
