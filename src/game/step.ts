/** The only two ways the game moves on: a player's command, and the passing of one tick. */
import {
  BUILDINGS, COMMAND, DAY, HAULER, LOAN, ORE, ORES, PRICE_RETURN, REPAIR, RESERVE_DAYS, SALE_DROP, SOLAR_POWER, TANK, type Kind, type Ore,
} from './content';
import {
  canBuild, doubledMines, hauler, oreUnder, rent, roomIn, stored, storeSize, supply, upkeep,
} from './colony';
import { stepRaid } from './raid';
import { createRng } from './rng';
import { at, contractOf, dayOf, finished, newBuilding, type GameEvent, type GameState } from './state';

export type Command =
  | { readonly type: 'build'; readonly kind: Kind; readonly cell: number }
  | { readonly type: 'repair' | 'scrap'; readonly cell: number }
  | { readonly type: 'load'; readonly ore: Ore; readonly crates: number }
  | { readonly type: 'tank'; readonly of: 'air' | 'water' }
  | { readonly type: 'focus'; readonly ship: number }
  | { readonly type: 'alert' | 'loan' };

export const priceOf = (state: GameState, ore: Ore): number => ORE[ore].price * state.prices[ore].level;
export const canBorrow = (state: GameState): boolean => !state.loan.taken && state.credits < LOAN.below;

/** Shares out power and workers, oldest building first. */
function share(state: GameState): boolean {
  let power = COMMAND.power + SOLAR_POWER * state.buildings.filter((b) => b.kind === 'solar' && finished(b) && !b.hurt).length;
  let workers = state.people, cut = false;
  for (const b of state.buildings) {
    const def = BUILDINGS[b.kind], able = finished(b) && !b.hurt;
    const run = able && def.power <= power && def.workers <= workers;
    if (run) { power -= def.power; workers -= def.workers; }
    if (able && b.on && !run) cut = true;
    b.on = run;
  }
  return cut;
}

function sell(state: GameState, ore: Ore, crates: number, events: GameEvent[]): void {
  for (let n = Math.min(crates, state.stores[ore]); n > 0; n -= 1) {
    const owed = state.loan.owed > 0, credits = owed ? 0 : priceOf(state, ore);
    if (owed) state.loan.owed -= 1; else state.prices[ore].level *= SALE_DROP;
    state.stores[ore] -= 1;
    state.credits += credits;
    state.shipped += 1;
    events.push({ type: 'sold', ore, credits });
  }
  if (state.shipped >= contractOf(state).goal) { state.result = 'won'; events.push({ type: 'won' }); }
}

export function apply(state: GameState, command: Command): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.result !== null) return events;
  switch (command.type) {
    case 'build':
      if (!canBuild(state, command.kind, command.cell)) break;
      state.credits -= BUILDINGS[command.kind].cost;
      state.buildings.push(newBuilding(state.nextId, command.kind, command.cell));
      state.nextId += 1;
      events.push({ type: 'placed', cell: command.cell });
      break;
    case 'repair': {
      const b = at(state, command.cell);
      if (b === undefined || !b.hurt || state.credits < REPAIR) break;
      state.credits -= REPAIR;
      b.hurt = false;
      events.push({ type: 'repaired', cell: command.cell });
      break;
    }
    case 'scrap': {
      const b = at(state, command.cell);
      if (b === undefined || b.kind === 'command') break;
      state.credits += BUILDINGS[b.kind].cost / 2;
      state.buildings = state.buildings.filter((other) => other !== b);
      events.push({ type: 'scrapped', cell: command.cell });
      break;
    }
    case 'load':
      if (hauler(state).docked) sell(state, command.ore, command.crates, events);
      break;
    case 'tank':
      if (!hauler(state).docked || state.credits < TANK.cost) break;
      state.credits -= TANK.cost;
      state.tanks[command.of] = Math.max(state.tick, state.tanks[command.of]) + TANK.days * DAY;
      events.push({ type: 'bought' });
      break;
    case 'loan':
      if (!canBorrow(state)) break;
      state.credits += LOAN.credits;
      state.loan = { taken: true, owed: LOAN.crates };
      events.push({ type: 'loan' });
      break;
    case 'alert':
      state.alert = !state.alert;
      events.push({ type: 'alert' });
      break;
    case 'focus':
      state.focus = state.focus === command.ship ? null : command.ship;
      break;
  }
  share(state);
  return events;
}

function dig(state: GameState, events: GameEvent[]): void {
  if (state.alert) return;
  const doubled = doubledMines(state);
  let room = storeSize(state) - stored(state);
  for (const b of state.buildings) {
    const ore = oreUnder(state, b.cell);
    if (b.kind !== 'mine' || !b.on || ore === null || room <= 0) continue;
    b.dug += doubled.has(b.id) ? 2 : 1;
    if (b.dug < DAY) continue;
    b.dug -= DAY;
    state.stores[ore] += 1;
    room -= 1;
    events.push({ type: 'dug', cell: b.cell, ore });
    if (room <= 0) events.push({ type: 'full' });
  }
}

function newDay(state: GameState, events: GameEvent[]): void {
  state.credits = Math.max(Math.min(state.credits, 0), state.credits + rent(state) - upkeep(state));
  const rng = createRng(state.rng);
  for (const ore of ORES) {
    const price = state.prices[ore];
    price.level += (1 - price.level) * PRICE_RETURN + (rng.next() * 2 - 1) * ORE[ore].drift;
    price.level = Math.max(0.4, Math.min(1.7, price.level));
    price.history = [...price.history.slice(-19), price.level];
  }
  state.rng = rng.state;
  events.push({ type: 'day' });
}

function callHauler(state: GameState, events: GameEvent[]): void {
  const clock = hauler(state), s = supply(state);
  if (clock.docked && clock.ticks === 0) {
    events.push({ type: 'docked' });
    const people = Math.min(HAULER.seats, Math.max(0, roomIn(s) - state.people));
    if (people > 0) { state.people += people; events.push({ type: 'arrived', people }); }
  } else if (!clock.docked && clock.sinceLeft === 0) {
    events.push({ type: 'undocked' });
    const people = state.people - Math.min(s.air, s.water);
    if (people > 0 && state.short >= RESERVE_DAYS * DAY) {
      state.people -= people;
      state.short = 0;
      events.push({ type: 'left', people });
    }
  }
}

const isOver = (state: GameState): boolean => state.result !== null;

/** Moves the game on by one tick of a thirtieth of a second. */
export function step(state: GameState): GameEvent[] {
  const events: GameEvent[] = [];
  if (isOver(state)) return events;
  state.tick += 1;
  for (const b of state.buildings) {
    if (finished(b)) continue;
    b.built += 1;
    if (finished(b)) events.push({ type: 'built', cell: b.cell });
  }
  if (share(state)) events.push({ type: 'powerCut' });
  const s = supply(state);
  state.short = state.people > Math.min(s.air, s.water) ? state.short + 1 : Math.max(0, state.short - 3);
  dig(state, events);
  if (state.tick % DAY === 0) newDay(state, events);
  callHauler(state, events);
  stepRaid(state, events);
  if (!isOver(state) && dayOf(state) > contractOf(state).deadline) {
    state.result = 'lost';
    events.push({ type: 'lost' });
  }
  return events;
}
