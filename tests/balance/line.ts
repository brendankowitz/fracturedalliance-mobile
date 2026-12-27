/** Somebody who holds the call open: looks at it every so often, and draws one lamp at a time. */
import { apply, step } from '@game/step';
import { carried, isLit, laid, LAMPS, reach, TOP, wayTo, type LineState } from '@game/line';
import type { GameState } from '@game/state';

export interface Hand {
  /** Seconds between seeing something and having a finger on it, and from one lamp to the next. */
  readonly sees: number;
  readonly draws: number;
  /** Goes round a lamp that is only about to be put out. */
  readonly ahead: boolean;
  /** Uses ferries. */
  readonly ferries: boolean;
}
export const GOOD: Hand = { sees: 0.7, draws: 0.25, ahead: true, ferries: true };
export const CLUMSY: Hand = { sees: 3, draws: 0.9, ahead: false, ferries: false };
export const ASLEEP: Hand = { sees: 1e9, draws: 1, ahead: false, ferries: false };

/** What this hand would draw now, or null when all is well. */
function plan(line: LineState, { ahead, ferries }: Hand): readonly number[] | null {
  const on = carried(line), end = on.at(-1) ?? 0, bad = line.threats.map(({ lamp }) => lamp), up = (n: number): boolean => LAMPS[n]?.deck === TOP;
  const threat = on.findIndex((n) => bad.includes(n));
  if ((ahead || !line.taught) && threat > 0) {
    const from = on[threat - 1] ?? 0, way = wayTo(line, from, (n) => on.indexOf(n) > threat && !bad.includes(n), [...on.slice(0, threat - 1), ...bad]) ?? wayTo(line, from, up, [...on.slice(0, threat - 1), ...bad]);
    if (way !== null) return way;
  }
  if (reach(line) === TOP || line.cord.length > on.length) return null;
  const free = on.slice(0, -1), way = wayTo(line, end, (n) => up(n) || line.loose.includes(n), free);
  if (way !== null) return way;
  if (ferries && line.ferries.some(({ state }) => state === 'home')) {
    const dark = LAMPS[end]?.to.find((n) => !isLit(line, n) && line.loose.length > 0 && laid(line, [end, n]) !== null);
    if (dark !== undefined) return [end, dark];
  }
  // Nothing goes on from here, so begin again further down.
  for (const from of [...free].reverse()) { const round = wayTo(line, from, up, free); if (round !== null) return round; }
  return null;
}
export interface Played { readonly seconds: number; readonly deaf: number; readonly laid: number; readonly state: GameState }
/** Until it is over, one way or the other, or for so many minutes. */
export function hold(state: GameState, hand: Hand, minutes = 20): Played {
  let wait = hand.sees * 30, path: readonly number[] = [], ticks = 0, deaf = 0, count = 0;
  const { tries } = state.harbour;
  while (!state.harbour.settled && state.harbour.tries === tries && ticks < minutes * 1800) {
    const { line } = state.harbour;
    if (line === null) break;
    ticks += 1;
    if (reach(line) === 0) deaf += 1;
    wait -= 1;
    if (wait <= 0) {
      if (path.length < 2) { path = plan(line, hand) ?? []; wait = path.length < 2 ? hand.sees * 30 : hand.draws * 30; } else {
        const [from, to, ...later] = path, live = carried(line).at(-1) === from;
        // From the middle it is drawn in one go.
        apply(state, { type: 'lay', path: live && from !== undefined && to !== undefined ? [from, to] : path });
        count += 1;
        path = live && to !== undefined ? [to, ...later] : [];
        wait = path.length < 2 ? hand.sees * 30 : hand.draws * 30;
      }
    }
    step(state);
  }
  return { seconds: Math.round(ticks / 30), deaf: Math.round(deaf / 30), laid: count, state };
}
