/** The great tide: for some days the belt falls inward, and only engines that burn hold Anvil where it is. */
import { ENGINE_CELLS } from './board';
import { DAY } from './content';
import type { Building, GameState } from './state';
import type { GameEvent } from './systems';

/**
 * How far it pulls in a day, how far one engine pushes back, how far we may slip before we are lost, and the ember an
 * engine burns in a day. In the middle the pull is greater, and that is what the ember has to last for.
 */
export const FALL = { days: 10, pull: 1, high: { from: 4, days: 3, pull: 2 }, push: 0.45, slips: 6, ember: 0.5 } as const;
/** How many times as much an engine burns, and pushes, when it burns hard. */
export const HARD = 2;
/** Into how many parts the forecast cuts a day. */
const PARTS = 36;

/** From the warning to the end: engines can be built, and Odo sells ember at cost. */
export const isTide = ({ crisis: { now, over } }: Pick<GameState, 'crisis'>): boolean => now === 'tide' && over === null;
/** While it pulls. */
export const isFalling = (state: GameState): boolean => isTide(state) && state.tick >= state.crisis.due;
/** Whole days since it came. */
const dayOfTide = ({ tick, crisis }: GameState): number => Math.floor((tick - crisis.due) / DAY);
export const isHigh = (state: GameState): boolean => isFalling(state) && dayOfTide(state) >= FALL.high.from && dayOfTide(state) < FALL.high.from + FALL.high.days;

/** The engines that have power and somebody to run them. */
export const enginesHere = ({ rocks: [anvil] }: GameState): Building[] => anvil.buildings.filter(({ kind, on }) => kind === 'engine' && on);
/** Ember they burn in a day, as they burn now. */
export const emberADay = (state: GameState): number => enginesHere(state).length * FALL.ember * (state.crisis.hard ? HARD : 1);
/** Whether they burn. Without ember none of them does. */
export const areBurning = (state: GameState): boolean => isFalling(state) && emberADay(state) > 0 && (state.crisis.fuel >= emberADay(state) || state.rocks[0].stores.ember > 0);
/** The squares over the bells that have no engine yet. */
export const openBells = ({ rocks: [anvil] }: GameState): readonly number[] => ENGINE_CELLS.filter((cell) => !anvil.buildings.some((b) => b.cell === cell && b.kind === 'engine'));

/** One tick of it. Says how it ended, when it has. */
export function stepTide(state: GameState, events: GameEvent[]): 'held' | 'lost' | null {
  const { crisis, rocks: [anvil], tick } = state;
  if (!isFalling(state)) return null;
  if (tick === crisis.due) { crisis.news.push('arrival'); events.push({ type: 'tideCame' }); }
  if (tick === crisis.due + FALL.high.from * DAY) { crisis.news.push('middle'); events.push({ type: 'highTide' }); }
  if (tick >= crisis.due + FALL.days * DAY) return 'held';
  // A crate goes into the fire at a time, and lasts one engine a day.
  const burning = areBurning(state), burns = emberADay(state);
  if (burning) {
    if (crisis.fuel < burns) { anvil.stores.ember -= 1; crisis.fuel += DAY; }
    crisis.fuel -= burns;
  }
  if (crisis.lit && !burning) events.push({ type: 'enginesOut' });
  crisis.lit = burning;
  crisis.slip = Math.max(0, crisis.slip + ((isHigh(state) ? FALL.high.pull : FALL.pull) - (burning ? (burns / FALL.ember) * FALL.push : 0)) / (FALL.slips * DAY));
  return crisis.slip >= 1 ? 'lost' : null;
}

/** How far we will have slipped at the worst with so many engines from now on, burning hard or not. Told `endless`, it leaves out that the ember runs out. */
export function forecast(state: GameState, engines: number, hard: boolean, endless = false): number {
  const { crisis, rocks: [anvil], tick } = state, burns = engines * FALL.ember * (hard ? HARD : 1);
  let { slip } = crisis, worst = slip, left = endless ? Infinity : crisis.fuel / DAY + anvil.stores.ember;
  // A few ticks at a time are fine enough to go by. The last of the ember may not last through all of them.
  for (let at = tick; at < crisis.due + FALL.days * DAY; at += DAY / PARTS) {
    const burning = burns > 0 ? Math.min(1, (left * PARTS) / burns) : 0, day = (at - crisis.due) / DAY;
    if (burning > 0) left -= (burning * burns) / PARTS;
    slip = Math.max(0, slip + ((day >= FALL.high.from && day < FALL.high.from + FALL.high.days ? FALL.high.pull : FALL.pull) - burning * (burns / FALL.ember) * FALL.push) / (FALL.slips * PARTS));
    worst = Math.max(worst, slip);
  }
  return worst;
}
