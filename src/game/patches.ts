/**
 * One of the two open belts after the new story: Concord is in patches, and all four peoples trade. No hauler comes.
 * Two ships dock together, each wants an ore of its own, and there is seldom enough for both. Whoever is left short
 * twice running stays at home, and when two of them do, it is over.
 */
import { count, flag, list, one, shape } from './check';
import { oreUnder, roomIn, supply } from './colony';
import { DAY, ODO, ORES, type Ore } from './content';
import { newShip } from './hulls';
import { mostWanted, raise } from './raise';
import { planRaid } from './raid';
import { createRng, mixSeed } from './rng';
import { at, colonyAt, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { hauler, sell } from './trade';

export const PEOPLES = ['kryll', 'hollum', 'grund', 'us'] as const;
export type People = (typeof PEOPLES)[number];
/** Left short this often in a row, a people stays at home. */
export const PATIENCE = 2;
/** So many of them at home at once end it. */
export const ALONE = 2;
/** Every so many visits all four come to Odo's supper. */
export const SUPPER = 5;
/** What a ship pays for a full hold, on top of its crates, and what it leaves when there is no room for its kind of help. */
export const FULL_PAY = 60, INSTEAD = 150;
/** There is one seam of nightglass, if that, so nobody asks for it at once. */
const RARE_FROM = 4;
const SETTLERS = 6, GUARDS = 2;
/** An order from a people that stays at home, as a share of the usual. */
const DEARER = 1.5;

export interface Order {
  /** Null for the supper, which all four come to. */
  readonly who: People | null;
  readonly ore: Ore;
  readonly crates: number;
  /** From a people that stays at home, and comes again once this is filled. */
  readonly dearer: boolean;
  aboard: number;
}
/** What a full ship has left us: something on a square, people, a guard for the next raid, or credits for want of any use for that. */
export type Help = { readonly cell: number } | { readonly people: number } | { readonly guard: true } | { readonly credits: number };
export interface News {
  readonly who: People;
  /** Helped us, and for one that had stayed at home, comes again. Or left short, or stays at home from now on. */
  readonly what: 'help' | 'again' | 'short' | 'home';
  readonly help?: Help;
}
export interface PatchesState {
  /** The visit that is on, or comes next. The first is 1. */
  visit: number;
  /** What it wants: two orders, or the supper alone. */
  orders: Order[];
  /** How often each was left short in a row. */
  short: Record<People, number>;
  /** Ships of the Chelk stand by for the next raid. */
  guard: boolean;
  /** Seams that have run dry, the oldest first. */
  dry: { readonly cell: number; readonly ore: Ore }[];
  suppers: number;
  ships: number;
}
/** Loads whatever the store has of what one of them wants. */
export interface PatchesCommand { readonly type: 'fillShip'; readonly order: number }
export type PatchesEvent =
  | { readonly type: 'shipFull'; readonly who: People | null }
  /** How it went with each of the two, in one event, because it is told in one breath. */
  | { readonly type: 'shipsLeft'; readonly rock: number; readonly news: readonly News[] }
  | { readonly type: 'supperOver'; readonly held: boolean };

export const isPatches = ({ mode, quick }: GameState): boolean => mode === 'quick' && quick.scenario === 'patches';
export const staysHome = ({ patches }: GameState, who: People): boolean => patches.short[who] >= PATIENCE;
/** Whether it would be over if this one were left short now. */
export const isLast = (state: GameState, who: People): boolean => state.patches.short[who] === PATIENCE - 1 && PEOPLES.filter((other) => staysHome(state, other)).length === ALONE - 1;

/** Whether whoever wants this stays at home if it leaves short once more. */
export const isPressing = (state: GameState, { who }: Order): boolean => who !== null && !staysHome(state, who) && state.patches.short[who] === PATIENCE - 1;

const throwsFor = (seed: number, visit: number, purpose: number): ((sides: number) => number) => {
  const rng = createRng(mixSeed(mixSeed(seed, visit), purpose));
  return (sides) => Math.floor(rng.next() * sides);
};
function mixed<T>(all: readonly T[], roll: (sides: number) => number): T[] {
  const left = [...all];
  return all.flatMap(() => left.splice(roll(left.length), 1));
}

/** Who comes: in every four visits each of them twice. Whoever stays at home sends an order with a ferry each time, in place of the more patient of the two. */
function guestsOf(state: GameState, visit: number): People[] {
  const turn = (visit - 1) % SUPPER, order = mixed(PEOPLES, throwsFor(state.seed, visit - (turn % 2), 11)), pair = order.slice((turn % 2) * 2, (turn % 2) * 2 + 2), away = PEOPLES.find((who) => staysHome(state, who));
  if (away === undefined || pair.includes(away)) return pair;
  const { short } = state.patches, [first, second] = pair as [People, People];
  return short[first] > short[second] ? [first, away] : [away, second];
}
/** How many crates one ship wants. */
const wants = (visit: number): number => 2 + 1.2 * visit + 0.18 * visit * visit;
function deal(state: GameState): void {
  const { patches, seed } = state, { visit } = patches;
  if (visit % SUPPER === 0) { patches.orders = [{ who: null, ore: 'verdite', crates: 4 * Math.round(wants(visit) * 0.35), dearer: false, aboard: 0 }]; return; }
  const roll = throwsFor(seed, visit, 12), ores = mixed(visit < RARE_FROM ? ORES.filter((ore) => ore !== 'nightglass') : ORES, roll);
  const guests = guestsOf(state, visit);
  // Only the Hollum bring workers, and whoever has too few of them cannot dig for nightglass. The other ship asks for that.
  if (ores[guests.indexOf('hollum')] === 'nightglass') ores.unshift(...ores.splice(1, 1));
  patches.orders = guests.map((who, n) => {
    const ore = ores[n] ?? 'greyline', dearer = staysHome(state, who);
    return { who, ore, crates: Math.round(wants(visit) * (ore === 'nightglass' ? 0.5 : 1) * (dearer ? DEARER : 1)), dearer, aboard: 0 };
  });
}

const isFull = ({ aboard, crates }: Order): boolean => aboard >= crates;
/** Loads what the store has for one of them. */
function fill(state: GameState, order: Order, events: GameEvent[]): void {
  const { rocks: [anvil] } = state, crates = Math.min(order.crates - order.aboard, anvil.stores[order.ore]);
  if (isFull(order)) return;
  sell(state, anvil, order.ore, crates, true, events);
  order.aboard += crates;
  if (isFull(order)) { state.credits += FULL_PAY; events.push({ type: 'shipFull', who: order.who }); }
}
/** What each of them would pay for what is in store now, found by loading it in a copy, and what the tab takes of all that. */
export function payOf(state: GameState): { readonly ships: readonly number[]; readonly tab: number } {
  const copy = JSON.parse(JSON.stringify(state)) as GameState;
  const ships = copy.patches.orders.map((order) => { const { credits, tab } = copy; fill(copy, order, []); return copy.credits - credits + tab - copy.tab; });
  return { ships, tab: state.tab - copy.tab };
}

/** What each people does for whoever has filled its ship. */
function help(state: GameState, who: People): Help {
  const { patches, rocks: [anvil] } = state;
  switch (who) {
    case 'kryll': patches.guard = true; return { guard: true };
    case 'hollum': {
      const people = Math.min(SETTLERS, roomIn(supply(state, anvil)) - anvil.people);
      if (people <= 0) break;
      anvil.people += people;
      return { people };
    }
    case 'grund': {
      // One that something has been put up on is lost. When none is dry, they fill up the one that has been dug the longest.
      const free = ({ cell }: { readonly cell: number }): boolean => (at(anvil, cell)?.kind ?? 'mine') === 'mine' && !anvil.site.craters.includes(cell), dry = patches.dry.find(free);
      const cell = dry?.cell ?? Object.entries(anvil.worn).filter(([worn]) => oreUnder(anvil, Number(worn)) !== null).sort(([, a = 0], [, b = 0]) => b - a).map(([worn]) => Number(worn))[0];
      if (cell === undefined) break;
      if (dry !== undefined) {
        anvil.site = { ...anvil.site, seams: anvil.site.seams.map((seam, n) => (n === cell ? dry.ore : seam)) };
        patches.dry = patches.dry.filter((other) => other !== dry);
      }
      anvil.worn[cell] = 0;
      return { cell };
    }
    case 'us': for (const kind of mostWanted(state, anvil)) { const cell = raise(state, anvil, kind); if (cell !== null) return { cell }; }
  }
  state.credits += INSTEAD;
  return { credits: INSTEAD };
}

function leave(state: GameState, events: GameEvent[]): void {
  const { patches } = state, gone = patches.visit, news: News[] = [];
  for (const order of patches.orders) {
    const { who } = order, full = isFull(order);
    if (who === null) {
      patches.ships += Math.floor(order.aboard / (order.crates / PEOPLES.length));
      if (full) { patches.suppers += 1; for (const each of PEOPLES) patches.short[each] = 0; }
      events.push({ type: 'supperOver', held: full });
    } else if (full) {
      patches.ships += 1;
      news.push({ who, what: staysHome(state, who) ? 'again' : 'help', help: help(state, who) });
      patches.short[who] = 0;
    } else if (!staysHome(state, who)) {
      patches.short[who] += 1;
      news.push({ who, what: staysHome(state, who) ? 'home' : 'short' });
    }
  }
  if (news.length > 0) events.push({ type: 'shipsLeft', rock: 0, news });
  if (PEOPLES.filter((who) => staysHome(state, who)).length >= ALONE) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
  patches.visit += 1;
  // The more is wanted, the more of it Odo has found somewhere.
  state.quick.stock = ODO.stock + 2 * gone;
  deal(state);
  // Nobody at the table wants a fight, but there are still those who are paid for one.
  if (gone % 4 === 3) planRaid(state, { who: 'helion', rock: 0, ships: 1 + Math.floor(gone / 5), volleys: 2, due: state.tick + 3.5 * DAY }, events);
}

export const patches: System = {
  slice: {
    name: 'patches',
    whole: shape<PatchesState>({
      visit: count, orders: list(shape<Order>({ who: one(null, ...PEOPLES), ore: one(...ORES), crates: count, dearer: flag, aboard: count })),
      short: shape<Record<People, number>>({ kryll: count, hollum: count, grund: count, us: count }), guard: flag, dry: list(shape({ cell: count, ore: one(...ORES) })), suppers: count, ships: count,
    }),
  },
  start(state) {
    state.patches = { visit: 1, orders: [], short: { kryll: 0, hollum: 0, grund: 0, us: 0 }, guard: false, dry: [], suppers: 0, ships: 0 };
  },
  apply(state, command: Command, events) {
    if (command.type !== 'fillShip') return false;
    const order = state.patches.orders[command.order];
    if (isPatches(state) && order !== undefined && hauler(state).docked) fill(state, order, events);
    return true;
  },
  step(state, events) {
    if (!isPatches(state)) return;
    const { patches } = state;
    if (patches.orders.length === 0) deal(state);
    for (const event of [...events]) {
      if (event.type === 'dry') patches.dry.push({ cell: event.cell, ore: event.ore });
      if (event.type === 'raid' && event.who === 'helion' && patches.guard) {
        patches.guard = false;
        for (let n = 0; n < GUARDS; n += 1) colonyAt(state, 0)?.ships.push({ ...newShip(state, 'us', 'raider', { x: 300 + n * 60, y: 180 + n * 50, heading: Math.PI }), colours: 'kryll' });
      }
    }
    if (events.some(({ type }) => type === 'undocked')) leave(state, events);
  },
};
