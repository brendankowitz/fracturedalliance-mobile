/** What the colony has, needs and may build. Everything here only reads the state. */
import { touches } from './board';
import {
  BUILDINGS, COMFORT, COMMAND, DAY, HAULER, HOUSING, NOISY_HOUSING, ORES, REFINERY_REACH, RENT, SOLAR_POWER,
  SUPPLY, TANK, UPKEEP, VAULT_STORE, type Kind, type Ore,
} from './content';
import { at, contractOf, finished, type Building, type GameState } from './state';

const NOISY: ReadonlySet<Kind> = new Set<Kind>(['mine', 'refinery']);

export const stored = (state: GameState): number => ORES.reduce((sum, ore) => sum + state.stores[ore], 0);
export const storeSize = (state: GameState): number =>
  COMMAND.store + VAULT_STORE * state.buildings.filter((b) => b.kind === 'vault' && finished(b)).length;

export function isNoisy(state: GameState, cell: number): boolean {
  return state.buildings.some((b) => NOISY.has(b.kind) && touches(b.cell, cell));
}

export interface Supply {
  readonly housing: number;
  readonly air: number;
  readonly water: number;
  readonly power: number;
  readonly powerUsed: number;
  readonly workersUsed: number;
}

/** What is working now, or with `planned`, what will be once everything is finished and mended. */
export function supply(state: GameState, planned = false): Supply {
  const live = state.buildings.filter((b) => planned || b.on);
  const count = (kind: Kind): number => live.filter((b) => b.kind === kind).length;
  const tank = (until: number): number => (until > state.tick ? TANK.people : 0);
  return {
    housing: COMMAND.housing + live.filter((b) => b.kind === 'habitat')
      .reduce((sum, b) => sum + (isNoisy(state, b.cell) ? NOISY_HOUSING : HOUSING), 0),
    air: COMMAND.air + SUPPLY * count('life') + tank(state.tanks.air),
    water: COMMAND.water + SUPPLY * count('water') + tank(state.tanks.water),
    power: COMMAND.power + SOLAR_POWER * count('solar'),
    powerUsed: live.reduce((sum, b) => sum + BUILDINGS[b.kind].power, 0),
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
export const isComfortable = (state: GameState, s = supply(state)): boolean => roomIn(s) - state.people >= COMFORT;
export const rent = (state: GameState): number => state.people * RENT * (isComfortable(state) ? 2 : 1);
/** What is damaged costs nothing to run, so a bad raid cannot bleed a colony dry. */
export const upkeep = (state: GameState): number => state.buildings.filter((b) => b.kind !== 'command' && !b.hurt).length * UPKEEP;

/** The mines that refineries double: each refinery takes the oldest it touches that no other has. */
export function doubledMines(state: GameState): ReadonlySet<number> {
  const doubled = new Set<number>();
  for (const refinery of state.buildings) {
    if (refinery.kind !== 'refinery' || !refinery.on) continue;
    state.buildings
      .filter((b) => b.kind === 'mine' && !doubled.has(b.id) && touches(b.cell, refinery.cell))
      .slice(0, REFINERY_REACH).forEach((b) => doubled.add(b.id));
  }
  return doubled;
}

export function oreUnder(state: GameState, cell: number): Ore | null {
  const seam = state.site.seams[cell];
  return seam === undefined || seam === null || seam === 'ice' ? null : seam;
}

/** Crates a day from every mine now working. */
export function digging(state: GameState): number {
  if (state.alert) return 0;
  const doubled = doubledMines(state);
  return state.buildings.reduce((sum, b) => sum + (b.kind === 'mine' && b.on ? (doubled.has(b.id) ? 2 : 1) : 0), 0);
}

/** Whether the ground suits a building, whatever it costs. */
export function fits(state: GameState, kind: Kind, cell: number): boolean {
  if (at(state, cell) !== undefined || state.site.craters.includes(cell)) return false;
  if (kind === 'mine') return oreUnder(state, cell) !== null;
  if (kind === 'water') return state.site.seams[cell] === 'ice';
  return state.site.seams[cell] === null;
}

/** Why this cannot be afforded or run, in words for the player. Null when it can. */
export function lacking(state: GameState, kind: Kind): string | null {
  const def = BUILDINGS[kind], plan = supply(state, true);
  const power = def.power - (plan.power - plan.powerUsed), workers = def.workers - (state.people - plan.workersUsed);
  if (def.power > 0 && power > 0) return `Needs ${power} more power`;
  if (def.workers > 0 && workers > 0) return `Needs ${workers} more ${workers === 1 ? 'worker' : 'workers'}`;
  if (def.cost > state.credits) return `Short ${Math.ceil(def.cost - state.credits)} cr`;
  return null;
}

export const canBuild = (state: GameState, kind: Kind, cell: number): boolean =>
  state.result === null && contractOf(state).buildings.includes(kind) && fits(state, kind, cell) && lacking(state, kind) === null;

/** What standing here would mean, for the ghost. */
export function effectHere(state: GameState, kind: Kind, cell: number): string {
  const beside = (of: Kind): Building[] => state.buildings.filter((b) => b.kind === of && touches(b.cell, cell));
  if (kind === 'habitat') return isNoisy(state, cell) ? `Noisy: houses only ${NOISY_HOUSING}` : `Quiet: houses ${HOUSING}`;
  if (kind === 'refinery') {
    const doubled = doubledMines(state);
    const mines = Math.min(REFINERY_REACH, beside('mine').filter((b) => !doubled.has(b.id)).length);
    return `${mines === 0 ? 'Touches no mine' : `Doubles ${mines} ${mines === 1 ? 'mine' : 'mines'}`}${beside('habitat').length > 0 ? ', disturbs housing' : ''}`;
  }
  if (kind === 'mine') return beside('habitat').length > 0 ? 'Disturbs the housing beside it' : BUILDINGS.mine.rule;
  if (kind === 'shield') {
    const covered = state.buildings.filter((b) => touches(b.cell, cell)).length;
    return `Covers ${covered} ${covered === 1 ? 'building' : 'buildings'}`;
  }
  return BUILDINGS[kind].rule;
}

export interface HaulerClock {
  readonly docked: boolean;
  /** Ticks since it docked, or until it does. */
  readonly ticks: number;
  /** Ticks since the last one left. Only means something once one has. */
  readonly sinceLeft: number;
}
export function hauler(state: GameState): HaulerClock {
  const every = HAULER.every * DAY, stays = HAULER.stays * DAY, t = state.tick - (HAULER.first - 1) * DAY;
  if (t < 0) return { docked: false, ticks: -t, sinceLeft: Infinity };
  const k = t % every;
  return k < stays ? { docked: true, ticks: k, sinceLeft: Infinity } : { docked: false, ticks: every - k, sinceLeft: k - stays };
}

/** Ticks until the next raid, or null when there are none to come. */
export function nextRaid(state: GameState): number | null {
  const raid = contractOf(state).raids[state.raids];
  return raid === undefined ? null : (raid.day - 1) * DAY - state.tick;
}
