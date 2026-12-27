/** One rock: what it has, needs and may build, and the days going by on it. */
import type { Effect } from '../story/types';
import { CELLS, COMMAND_CELL, CRATERS, ENGINE_CELLS, dealSite, touches, type Point } from './board';
import { SMALL_ENGINE, BUILD_TICKS, BUILDINGS, CANTEEN, COMFORT, COMMAND, DAY, DRILL, HOUSING, ORES, REFINERY_REACH, RENT, TAB, TANK, UPKEEP, VAULT_STORE, type Kind, type Ore } from './content';
import { isRich } from './finds';
import { isAllOut, markOn, stuck } from './glue';
import { isKept, wayBetween } from './pieces';
import { createRng } from './rng';
import { at, colonyAt, contractOf, dayOf, deadlineOf, finished, newBuilding, type Building, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { FALL, HARD } from './tide';
import { hasPlans, isTurret } from './turrets';

const NOISY: ReadonlySet<Kind> = new Set<Kind>(['mine', 'refinery']);

export type ColonyCommand =
  | { readonly type: 'build'; readonly rock: number; readonly kind: Kind; readonly cell: number }
  | { readonly type: 'repair' | 'scrap'; readonly rock: number; readonly cell: number }
  | { readonly type: 'alert'; readonly rock: number };

export type ColonyEvent =
  | { readonly type: 'placed' | 'built' | 'repaired' | 'scrapped'; readonly rock: number; readonly cell: number }
  | { readonly type: 'dug'; readonly rock: number; readonly cell: number; readonly ore: Ore }
  /** Upkeep could not be paid, for the first time since the last tab was paid. */
  | { readonly type: 'tabOpened' }
  /** `crewPaid`: the tab is down far enough for the crew to be paid again. */
  | { readonly type: 'tabPaid' | 'crewPaid' }
  | { readonly type: 'full' | 'powerCut' | 'alert'; readonly rock: number }
  /** A seam has nothing left in it. */
  | { readonly type: 'dry'; readonly rock: number; readonly cell: number; readonly ore: Ore }
  | { readonly type: 'salvaged'; readonly rock: number; readonly ore: Ore; readonly crates: number; readonly at: Point };

export const stored = (colony: Colony): number => ORES.reduce((sum, ore) => sum + colony.stores[ore], 0);
export const storeSize = (colony: Colony): number =>
  COMMAND.store + VAULT_STORE * colony.buildings.filter((b) => b.kind === 'vault' && finished(b)).length;

export function isNoisy(colony: Colony, cell: number): boolean {
  return colony.buildings.some((b) => NOISY.has(b.kind) && touches(b.cell, cell));
}

export const costOf = (state: GameState, kind: Kind): number => (kind === 'engine' && state.mode === 'quick' ? SMALL_ENGINE : BUILDINGS[kind].cost) * state.rules.buildCost;
/** The first engine on Anvil, with the blueprint for a cold one. */
const coldOne = (state: GameState, kind: Kind): boolean => kind === 'engine' && state.rules.freeEngine && !state.rocks[0].buildings.some((b) => b.kind === kind);
/** What putting one up costs now. The open belt gives some away. */
export const costToBuild = (state: GameState, kind: Kind): number => (coldOne(state, kind) || state.quick.free.includes(kind) ? 0 : costOf(state, kind));
/** What scrapping one pays, damaged or not. What was free pays nothing, or it could be built and scrapped for ever. */
export const refundOf = (state: GameState, b: Building): number => (b.gift === true ? 0 : costOf(state, b.kind) / 2);
export const powerOf = (state: GameState, kind: Kind): number =>
  kind === 'habitat' ? state.rules.habitatPower : state.rules.turretsNeedAlert && isTurret({ kind }) ? 0 : BUILDINGS[kind].power;
/** What one building houses here. */
export const housesHere = (state: GameState, colony: Colony, cell: number): number => (isNoisy(colony, cell) ? state.rules.noisyHousing : HOUSING);

export interface Supply {
  readonly housing: number;
  readonly air: number;
  readonly water: number;
  readonly power: number;
  readonly powerUsed: number;
  readonly workersUsed: number;
}

/** What is working now, or with `planned`, what will be once everything is finished and mended. */
export function supply(state: GameState, colony: Colony, planned = false): Supply {
  const { rules } = state, live = colony.buildings.filter((b) => (planned && b.shut !== true) || b.on);
  const count = (kind: Kind): number => live.filter((b) => b.kind === kind).length;
  const tank = (until: number): number => (until > state.tick ? TANK.people : 0);
  return {
    housing: COMMAND.housing + live.filter((b) => b.kind === 'habitat').reduce((sum, b) => sum + housesHere(state, colony, b.cell), 0),
    air: COMMAND.air + rules.airSupply * count('life') + tank(colony.tanks.air),
    water: COMMAND.water + rules.waterSupply * count('water') + tank(colony.tanks.water),
    power: COMMAND.power + rules.solarPower * count('solar'),
    powerUsed: live.reduce((sum, b) => sum + powerOf(state, b.kind), 0),
    workersUsed: live.reduce((sum, b) => sum + BUILDINGS[b.kind].workers, 0),
  };
}

export const roomIn = (s: Supply): number => Math.min(s.housing, s.air, s.water);
export type Need = 'housing' | 'air' | 'water';
/** The need that is keeping the colony small. */
export function tightest(s: Supply): Need {
  const room = roomIn(s);
  return s.housing === room ? 'housing' : s.air === room ? 'air' : 'water';
}
export interface Lack { readonly need: Need; readonly places: number }
/** What people here still want before they are comfortable: the most places first, and nothing once they are. */
export function wanting(colony: Colony, s: Supply): readonly Lack[] {
  return (['housing', 'air', 'water'] as const).map((need) => ({ need, places: colony.people + COMFORT - s[need] })).filter(({ places }) => places > 0).sort((a, b) => b.places - a.places);
}
export const isComfortable = (state: GameState, colony: Colony): boolean => wanting(colony, supply(state, colony)).length === 0;

/** What one rock brings and costs a day. The rules pay by it, and the player reads the same figures. */
export interface Daily {
  /** What each person pays, which can be half a credit. */
  readonly each: number;
  /** A red alert has halved it, or a tab that leaves the crew unpaid. */
  readonly halved: boolean;
  readonly rent: number;
  /** Habitats that eat in a canteen, as far as there are people to fill them, and what they spend there. */
  readonly eating: number;
  readonly canteen: number;
  /** Buildings that cost something. What is damaged costs nothing to run, so a bad raid cannot bleed a colony dry. */
  readonly running: number;
  readonly upkeep: number;
}
export const rentsOf = ({ rules }: GameState): { readonly crowded: number; readonly comfortable: number } => RENT[rules.fussy ? 'festival' : 'usual'];
/** At the end of the day, which is when it is paid. */
export function daily(state: GameState, colony: Colony, comfortable = isComfortable(state, colony)): Daily {
  const pays = rentsOf(state), each = comfortable ? pays.comfortable : pays.crowded, halved = state.crewUnpaid || colony.crossUntil > Math.ceil(state.tick / DAY) * DAY;
  const running = colony.buildings.filter((b) => b.kind !== 'command' && !b.hurt && b.shut !== true).length;
  const eating = Math.min(fedHabitats(state, colony).size, Math.floor(colony.people / HOUSING));
  return { each, halved, rent: Math.floor(colony.people * each * (halved ? 0.5 : 1)), eating, canteen: eating * CANTEEN.spends, running, upkeep: running * UPKEEP };
}

/** What the buildings of one kind serve of another: each takes the oldest it touches that no other has. */
function beside(colony: Colony, kind: Kind, of: Kind, reach: number, able: (b: Building) => boolean = () => true): ReadonlySet<number> {
  const served = new Set<number>();
  for (const server of colony.buildings) {
    if (server.kind !== kind || !server.on) continue;
    colony.buildings
      .filter((b) => b.kind === of && able(b) && !served.has(b.id) && touches(b.cell, server.cell))
      .slice(0, reach).forEach((b) => served.add(b.id));
  }
  return served;
}
/** The mines that refineries double. */
export const doubledMines = (colony: Colony): ReadonlySet<number> => beside(colony, 'refinery', 'mine', REFINERY_REACH);
const isQuiet = (state: GameState, colony: Colony, cell: number): boolean => housesHere(state, colony, cell) === HOUSING;
/** The quiet habitats that have a canteen to eat in. */
export const fedHabitats = (state: GameState, colony: Colony): ReadonlySet<number> =>
  beside(colony, 'canteen', 'habitat', CANTEEN.reach, (b) => b.on && isQuiet(state, colony, b.cell));

export function oreUnder(colony: Colony, cell: number): Ore | null {
  const seam = colony.site.seams[cell];
  return seam === undefined || seam === null || seam === 'ice' ? null : seam;
}

/** Whether the next hit on Anvil's command centre ends it all. */
export const commandHurt = ({ rocks: [anvil] }: GameState): boolean => anvil.buildings.some(({ kind, hurt }) => kind === 'command' && hurt);
/** Whether a seam still gives twice as much, while mines dig double for some days. */
const isFresh = ({ rules: { richDays } }: GameState, colony: Colony, cell: number): boolean => colony.owner === 'us' && (colony.worn[cell] ?? 0) < richDays * DAY;
/** Crates a day from one mine that is running: twice as many beside a refinery, in a rich vein, and while the rock is rich. */
export function digs(state: GameState, colony: Colony, mine: Building, doubled = doubledMines(colony)): number {
  if (oreUnder(colony, mine.cell) === null) return 0;
  const { quick: { deep } } = state, twice = (yes: boolean): number => (yes ? 2 : 1);
  return twice(doubled.has(mine.id)) * twice(isFresh(state, colony, mine.cell)) * twice(isRich(state, colony.rock)) + (deep.includes(mine.id) ? DRILL.crates : 0);
}
/** Nobody digs over a red alert, or when everybody is talking to the caretakers. */
export const isIdle = (state: GameState, colony: Colony): boolean => colony.alert || isAllOut(state);
/** Crates a day from every mine now working. */
export function digging(state: GameState, colony: Colony): number {
  if (isIdle(state, colony)) return 0;
  const doubled = doubledMines(colony);
  return colony.buildings.reduce((sum, b) => sum + (b.kind === 'mine' && b.on ? digs(state, colony, b, doubled) : 0), 0);
}
/** How many more days a seam lasts, or null when it lasts for ever. */
export const daysLeft = (state: GameState, colony: Colony, cell: number): number | null =>
  (!isFresh(state, colony, cell) ? null : Math.ceil(state.rules.richDays - (colony.worn[cell] ?? 0) / DAY));

/** Whether the ground suits a building, whatever it costs. */
export function fits(state: GameState, colony: Colony, kind: Kind, cell: number): boolean {
  const seam = colony.site.seams[cell];
  if (at(colony, cell) !== undefined || colony.site.craters.includes(cell) || isKept(state, colony.rock, cell)) return false;
  if (kind === 'mine') return oreUnder(colony, cell) !== null;
  // It sits right on top of its bell, whatever lies there. No other rock has bells.
  if (kind === 'engine') return colony.rock === 0 && ENGINE_CELLS.includes(cell);
  if (kind === 'water') return seam === 'ice' || (state.rules.waterAnywhere && seam === null);
  return seam === null;
}
/** The squares that wait for a kind: none until the plans for it are here. */
export const openTo = (state: GameState, colony: Colony, kind: Kind): readonly number[] => (hasPlans(state, kind) ? colony.site.seams.flatMap((_, cell) => (fits(state, colony, kind, cell) ? [cell] : [])) : []);

/** Why this cannot be built, afforded or run yet, in words for the player. Null when it can. */
export function lacking(state: GameState, colony: Colony, kind: Kind): string | null {
  const { later } = contractOf(state), from = later?.[kind] ?? 0;
  if (dayOf(state) < from) return `From day ${from}`;
  const needs = powerOf(state, kind), hands = BUILDINGS[kind].workers, cost = costToBuild(state, kind), plan = supply(state, colony, true);
  const power = needs - (plan.power - plan.powerUsed), workers = hands - (colony.people - plan.workersUsed);
  if (!hasPlans(state, kind)) return 'Needs the plans';
  if (needs > 0 && power > 0) return `Needs ${power} more power`;
  if (hands > 0 && workers > 0) return `Needs ${workers} more ${workers === 1 ? 'worker' : 'workers'}`;
  if (cost > state.credits) return `Short ${Math.ceil(cost - state.credits)} cr`;
  return null;
}

export const canBuild = (state: GameState, colony: Colony, kind: Kind, cell: number): boolean =>
  state.result === null && colony.owner === 'us' && contractOf(state).buildings.includes(kind) && fits(state, colony, kind, cell) && lacking(state, colony, kind) === null;

/** What a building does under the rules of this game, which are not always the usual ones. */
export function ruleOf({ rules, mode }: GameState, kind: Kind): string {
  switch (kind) {
    case 'mine': return `Digs ${rules.richDays > 0 ? 2 : 1} ${rules.richDays > 0 ? 'crates' : 'crate'} a day${rules.richDays > 0 ? `, for ${rules.richDays} days` : ''}. Needs an ore seam.`;
    case 'solar': return `Makes ${rules.solarPower} power.`;
    case 'habitat': return rules.noisyHousing < HOUSING ? BUILDINGS.habitat.rule : `Houses ${HOUSING} people, anywhere.`;
    case 'life': return `Makes air for ${rules.airSupply} people.`;
    case 'water': return `Makes water for ${rules.waterSupply} people.${rules.waterAnywhere ? '' : ' Needs ice.'}`;
    case 'vault': return `Stores ${VAULT_STORE} more crates.${rules.vaultsHidden ? ' Raiders cannot find it.' : ' Raiders go for it first.'}`;
    case 'engine': return mode === 'quick' ? `Holds us in the great tide. Burns ${FALL.ember} ember a day while it lasts, and ${FALL.ember * HARD} with Burn on.` : BUILDINGS.engine.rule;
    case 'silo': return `Holds ${rules.siloHolds} warheads.`;
    default: return `${BUILDINGS[kind].rule}${rules.turretsNeedAlert && isTurret({ kind }) ? ' Only on red alert.' : ''}`;
  }
}

export interface Canteen { /** Credits a day, after its own upkeep. */ readonly brings: number; /** Until it has paid for itself, the day it takes to build included. */ readonly days: number; /** Until the contract ends. */ readonly left: number }
/** What a canteen would come to on this spot, with the people and habitats there are now. */
export function canteenHere(state: GameState, colony: Colony, cell: number): Canteen {
  const left = ({ canteen, upkeep }: Daily): number => canteen - upkeep, built = { ...newBuilding(state.nextId, 'canteen', cell, BUILD_TICKS), on: true };
  const brings = left(daily(state, { ...colony, buildings: [...colony.buildings, built] })) - left(daily(state, colony));
  const days = brings > 0 ? BUILD_TICKS / DAY + Math.ceil(costToBuild(state, 'canteen') / brings) : Infinity;
  return { brings, days, left: deadlineOf(state) - dayOf(state) };
}

/** The best spot for a canteen that could go up now and would pay for itself in time, or null. The open belt has no last day to count to, so nobody can promise it there. */
export function canteenSpot(state: GameState, colony: Colony): number | null {
  if (deadlineOf(state) === Infinity) return null;
  const all = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => canBuild(state, colony, 'canteen', cell)).map((cell) => ({ cell, ...canteenHere(state, colony, cell) }));
  return all.filter(({ days, left }) => days <= left).sort((a, b) => b.brings - a.brings)[0]?.cell ?? null;
}

/** What standing here would mean, for the ghost. */
export function effectHere(state: GameState, colony: Colony, kind: Kind, cell: number): string {
  const near = (of: Kind): Building[] => colony.buildings.filter((b) => b.kind === of && touches(b.cell, cell));
  if (kind === 'habitat') {
    const houses = housesHere(state, colony, cell);
    return houses < HOUSING ? `Noisy: houses only ${houses}` : `Quiet: houses ${houses}`;
  }
  if (kind === 'refinery') {
    const doubled = doubledMines(colony);
    const mines = Math.min(REFINERY_REACH, near('mine').filter((b) => !doubled.has(b.id)).length);
    return `${mines === 0 ? 'Touches no mine' : `Doubles ${mines} ${mines === 1 ? 'mine' : 'mines'}`}${near('habitat').length > 0 ? ', disturbs housing' : ''}`;
  }
  if (kind === 'canteen') {
    const fed = fedHabitats(state, colony), hungry = near('habitat').filter((b) => !fed.has(b.id) && isQuiet(state, colony, b.cell)), { brings, days, left } = canteenHere(state, colony, cell);
    if (hungry.length === 0) return 'Touches no quiet habitat that needs one. It would earn nothing here.';
    const s = supply(state, colony), dark = s.powerUsed + powerOf(state, kind) > s.power;
    if (dark || hungry.every((b) => !b.on)) {
      const why = (dark ? colony.buildings.filter((b) => b.kind === 'solar') : hungry).some((b) => b.hurt) ? 'Repair what is damaged first' : dark ? 'Needs more power first' : 'Get the habitats here running first';
      return `${why}. Until then it earns nothing here.`;
    }
    if (brings <= 0) return 'Earns nothing until more people fill the habitats here.';
    return `Brings ${brings} a day for ${BUILDINGS.canteen.workers} worker. Pays for itself in ${days} days${days > left ? `, but only ${left} ${left === 1 ? 'is' : 'are'} left` : ''}.`;
  }
  if (kind === 'mine') return near('habitat').length > 0 ? 'Disturbs the housing beside it' : ruleOf(state, 'mine');
  if (kind === 'shield') {
    const covered = colony.buildings.filter((b) => touches(b.cell, cell)).length;
    return `Covers ${covered} ${covered === 1 ? 'building' : 'buildings'}`;
  }
  return ruleOf(state, kind);
}

/** Shares out power and workers, oldest building first. Returns whether something has just gone off for lack of them. */
export function share(state: GameState, colony: Colony): boolean {
  // Rivals always have what they need, until nobody is left to run it.
  if (colony.owner !== 'us') {
    const run = colony.buildings.some((b) => b.kind === 'command');
    for (const b of colony.buildings) b.on = run && finished(b) && !b.hurt;
    return false;
  }
  let power = COMMAND.power + state.rules.solarPower * colony.buildings.filter((b) => b.kind === 'solar' && finished(b) && !b.hurt && b.shut !== true && markOn(state, b) !== 'glue').length;
  let workers = colony.people, cut = false;
  for (const b of colony.buildings) {
    const needs = powerOf(state, b.kind), hands = BUILDINGS[b.kind].workers, able = finished(b) && !b.hurt && b.shut !== true && markOn(state, b) !== 'glue';
    const run = able && needs <= power && hands <= workers;
    if (run) { power -= needs; workers -= hands; }
    if (able && b.on && !run) cut = true;
    b.on = run;
  }
  return cut;
}

/** Whether a cost can be paid. Something that is not a cost always can. */
export function affords(state: GameState, colony: Colony, effect: Effect): boolean {
  if ('credits' in effect) return state.credits + effect.credits >= 0;
  if ('crates' in effect) return colony.stores[effect.crates.ore] + effect.crates.n >= 0;
  if ('people' in effect) return colony.people + effect.people >= 0;
  return true;
}

/** The effects that are a rock's business. The rest belong to other systems. */
const isMine = (effect: Effect): boolean => ['credits', 'crates', 'people', 'tank', 'hurt'].some((name) => name in effect);
function take(state: GameState, colony: Colony, effect: Effect): void {
  if ('credits' in effect) state.credits += effect.credits;
  else if ('crates' in effect) {
    const { ore, n } = effect.crates;
    colony.stores[ore] += Math.min(n, Math.max(0, storeSize(colony) - stored(colony)));
  } else if ('people' in effect) colony.people = Math.max(0, colony.people + effect.people);
  else if ('tank' in effect) fillTank(state, colony, effect.tank);
  else if ('hurt' in effect) {
    const rng = createRng(state.rng);
    for (let n = 0; n < effect.hurt; n += 1) {
      const whole = colony.buildings.filter((b) => b.kind !== 'command' && finished(b) && !b.hurt), b = whole[Math.floor(rng.next() * whole.length)];
      if (b !== undefined) b.hurt = true;
    }
    state.rng = rng.state;
  }
}
export function fillTank(state: GameState, colony: Colony, of: 'air' | 'water'): void {
  colony.tanks[of] = Math.max(state.tick, colony.tanks[of]) + TANK.days * DAY;
}

function apply(state: GameState, command: Command, events: GameEvent[]): boolean {
  switch (command.type) {
    case 'build': case 'repair': case 'scrap': case 'alert': case 'effect': break;
    default: return false;
  }
  if (command.type === 'effect' && !isMine(command.effect)) return false;
  const { rock } = command, colony = colonyAt(state, rock);
  if (colony?.owner !== 'us') return true;
  switch (command.type) {
    case 'build': {
      if (!canBuild(state, colony, command.kind, command.cell)) break;
      const cost = costToBuild(state, command.kind);
      if (!coldOne(state, command.kind)) state.quick.free = state.quick.free.filter((kind, n, all) => kind !== command.kind || all.indexOf(kind) !== n);
      colony.buildings.push({ ...newBuilding(state.nextId, command.kind, command.cell), ...(cost === 0 && { gift: true }) });
      state.credits -= cost;
      state.nextId += 1;
      events.push({ type: 'placed', rock, cell: command.cell });
      break;
    }
    case 'repair': {
      const b = at(colony, command.cell);
      if (b === undefined || !b.hurt || state.credits < state.rules.repairCost) break;
      state.credits -= state.rules.repairCost;
      b.hurt = false;
      events.push({ type: 'repaired', rock, cell: command.cell });
      break;
    }
    case 'scrap': {
      const b = at(colony, command.cell);
      if (b === undefined || b.kind === 'command' || stuck(state, b) !== null) break;
      state.credits += refundOf(state, b);
      colony.buildings = colony.buildings.filter((other) => other !== b);
      events.push({ type: 'scrapped', rock, cell: command.cell });
      break;
    }
    case 'alert': {
      // The guns of rocks that lie together shoot as one, so they are all called up, and all sent home.
      const on = !colony.alert;
      for (const each of [colony, ...state.rocks.filter((other) => wayBetween(state, rock, other.rock) !== null)]) {
        if (each !== colony && on && !each.buildings.some(isTurret)) continue;
        each.alert = on;
        if (on) each.crossUntil = state.tick + state.rules.alertRentDays * DAY;
      }
      events.push({ type: 'alert', rock });
      break;
    }
    case 'effect':
      if (!affords(state, colony, command.effect)) break;
      take(state, colony, command.effect);
      events.push(command);
      break;
  }
  return true;
}

/** Banks what was earned, less what goes to pay the tab. Returns what is left. */
export function bank(state: GameState, earned: number, events: GameEvent[]): number {
  const taken = Math.min(state.tab, earned * TAB.share);
  state.tab -= taken;
  state.credits += earned - taken;
  if (state.crewUnpaid && state.tab <= TAB.paid) { state.crewUnpaid = false; events.push({ type: 'crewPaid' }); }
  if (taken > 0 && state.tab === 0) events.push({ type: 'tabPaid' });
  return earned - taken;
}

/** How many squares a mine for this ore stands on, or could. A crash leaves craters on seams as well, and nobody digs under an engine. */
const placesFor = ({ site: { seams, craters }, buildings }: Colony, ore: Ore): number =>
  seams.filter((seam, cell) => seam === ore && !craters.includes(cell) && !buildings.some((b) => b.cell === cell && b.kind !== 'mine')).length;

function dig(state: GameState, colony: Colony, events: GameEvent[]): void {
  if (isIdle(state, colony)) return;
  const doubled = doubledMines(colony), { rock } = colony, { richDays } = state.rules;
  let room = storeSize(colony) - stored(colony);
  for (const b of colony.buildings) {
    const ore = oreUnder(colony, b.cell);
    if (b.kind !== 'mine' || !b.on || ore === null || room <= 0) continue;
    b.dug += digs(state, colony, b, doubled);
    if (isFresh(state, colony, b.cell)) {
      const worn = (colony.worn[b.cell] ?? 0) + 1;
      colony.worn[b.cell] = worn;
      // The last of an ore stays, and gives what a seam usually does. Buyers name the ore they want, and whoever has none left could never fill their orders.
      if (worn >= richDays * DAY && placesFor(colony, ore) > 1) {
        colony.site = { ...colony.site, seams: colony.site.seams.map((seam, cell) => (cell === b.cell ? null : seam)) };
        events.push({ type: 'dry', rock, cell: b.cell, ore });
      }
    }
    if (b.dug < DAY) continue;
    b.dug -= DAY;
    colony.stores[ore] += 1;
    room -= 1;
    events.push({ type: 'dug', rock, cell: b.cell, ore });
    if (room <= 0) events.push({ type: 'full', rock });
  }
}

function step(state: GameState, events: GameEvent[]): void {
  const ours = state.rocks.filter((colony) => colony.owner === 'us');
  for (const colony of state.rocks) {
    for (const b of colony.buildings) {
      if (finished(b)) continue;
      b.built += 1;
      if (finished(b)) events.push({ type: 'built', rock: colony.rock, cell: b.cell });
    }
    if (share(state, colony)) events.push({ type: 'powerCut', rock: colony.rock });
  }
  for (const colony of ours) {
    const s = supply(state, colony);
    colony.short = colony.people > Math.min(s.air, s.water) ? colony.short + 1 : Math.max(0, colony.short - 3);
    dig(state, colony, events);
  }
  if (state.tick % DAY !== 0) return;
  // Nobody slides into debt. What cannot be paid goes on the tab, which only ever takes a part of what is earned.
  const net = ours.reduce((sum, colony) => { const { rent, canteen, upkeep } = daily(state, colony); return sum + rent + canteen - upkeep; }, 0);
  if (net > 0) bank(state, net, events);
  else {
    const credits = state.credits + net, tab = Math.min(TAB.most, state.tab + Math.max(0, Math.min(state.credits, 0) - credits));
    state.credits = Math.max(Math.min(state.credits, 0), credits);
    if (state.tab === 0 && tab > 0) events.push({ type: 'tabOpened' });
    state.tab = tab;
    if (tab === TAB.most) state.crewUnpaid = true;
  }
  events.push({ type: 'day' });
}

/** What is left of a raider shot down over a rock of ours. Its hold had one ore in it. */
export function salvage(state: GameState, colony: Colony, ship: number, at: Point, events: GameEvent[]): void {
  const ore = ORES[ship % ORES.length] ?? 'greyline', crates = Math.min(state.rules.salvage, storeSize(colony) - stored(colony));
  if (colony.owner !== 'us' || crates <= 0) return;
  colony.stores[ore] += crates;
  events.push({ type: 'salvaged', rock: colony.rock, ore, crates, at });
}

/** More would leave too little ground to build on. */
const MOST_CRATERS = 6;
/** Makes a crater where something came down too hard. Nothing can stand there again, in this contract or the next. */
export function addCrater(colony: Colony, cell: number): void {
  const { seams, craters } = colony.site;
  if (cell === COMMAND_CELL || craters.includes(cell)) return;
  colony.buildings = colony.buildings.filter((b) => b.cell !== cell);
  colony.site = { seams: seams.map((seam, n) => (n === cell ? null : seam)), craters: [...craters, cell] };
}

export const colony: System = {
  start: () => undefined,
  carryIn(state, { craters }) {
    const made = craters.filter((cell) => cell !== COMMAND_CELL && !CRATERS.includes(cell)).slice(-MOST_CRATERS);
    if (made.length > 0) state.rocks[0].site = dealSite(state.seed, { ...state.rules, craters: [...CRATERS, ...made] });
  },
  carryOut: ({ rocks: [anvil] }) => ({ craters: anvil.site.craters.filter((cell) => !CRATERS.includes(cell)) }),
  apply,
  step,
};
