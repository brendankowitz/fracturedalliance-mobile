/**
 * The call that is held open for 20 days, so that the harbour can hear it. It is a cord of light from our ship at the gate
 * up through the four decks of homes, from lamp to lamp. He puts out one lamp after another, and we draw it round the dark
 * ones. No day goes by on the belt meanwhile. All times are in ticks, and all places in pixels of the harbour's picture.
 */
import type { Point } from './board';
import { count, flag, list, number, one, orNull, shape, upTo, type Check } from './check';
import { TICKS_PER_SECOND } from './content';
import { backToGate, friendsOf, openStreet, STREETS } from './harbour';
import { createRng, mixSeed } from './rng';
import type { GameState } from './state';
import type { GameEvent, System } from './systems';

/** How long the line has to be held when nobody believes anything yet, and how long such a day is. Only days on which somebody hears us count. */
export const LINE_DAYS = 20;
export const LINE_DAY = 12 * TICKS_PER_SECOND;

export interface Lamp extends Point { /** The deck it is on, or 0 before the first of them. */ readonly deck: number; readonly to: readonly number[] }
const lamp = (x: number, y: number, deck: number, ...to: number[]): Lamp => ({ x: x / 2 - 240, y: y / 2 - 200, deck, to });
/** Every lamp that can ever be lit, and which it can reach. The first is our own ship. Those from `BASE` on are put out by people who believe us, in this order. */
export const LAMPS: readonly Lamp[] = [
  lamp(690, 668, 0, 1, 2), lamp(728, 566, 0, 0, 2, 4, 17), lamp(566, 612, 0, 0, 1, 3, 18), lamp(500, 520, 0, 2, 5, 8, 18, 19), lamp(735, 474, 0, 1, 5, 6, 7, 17),
  lamp(625, 470, 1, 3, 4, 6, 8), lamp(715, 390, 1, 4, 5, 7, 8, 9), lamp(808, 340, 1, 4, 6, 9, 10, 17, 20),
  lamp(545, 400, 2, 3, 5, 6, 9, 11, 19), lamp(635, 322, 2, 6, 7, 8, 10, 11, 12), lamp(733, 262, 2, 7, 9, 12, 13, 20),
  lamp(455, 308, 3, 8, 9, 12, 14, 19, 21), lamp(550, 242, 3, 9, 10, 11, 13, 14, 15), lamp(646, 178, 3, 10, 12, 15, 16, 20, 22),
  lamp(366, 228, 4, 11, 12, 15, 21), lamp(462, 160, 4, 12, 13, 14, 16), lamp(556, 98, 4, 13, 15, 22),
  lamp(850, 440, 0, 1, 4, 7), lamp(408, 596, 0, 2, 3, 19), lamp(432, 404, 0, 3, 8, 11, 18, 21), lamp(818, 230, 2, 7, 10, 13, 22), lamp(342, 328, 0, 11, 14, 19), lamp(722, 112, 3, 13, 16, 20),
];
const BASE = 17;
/** The highest deck. */
export const TOP = Math.max(...LAMPS.map(({ deck }) => deck));

/** He pulls a plug, or his ships come for something of ours. Until it is done it can be seen coming. */
export interface Threat { readonly lamp: number; readonly by: 'plug' | 'ships'; left: number; /** Whoever we asked will turn these ships away. */ readonly met: boolean }
/** One of three that can carry the call over a dark lamp. */
export interface Ferry { state: 'home' | 'going' | 'there' | 'hurt'; lamp: number; left: number }
export interface LineState {
  /** How far they are convinced by now, from 0 to 1. At 1 he has nobody left. */
  heard: number;
  /** How far they were when it began. */
  readonly begun: number;
  rng: number;
  /** The lamps that carry the call, from our ship on, and those above a cut, which still glow for a while. */
  cord: number[];
  loose: number[];
  fades: number;
  /** For each lamp, how long it stays dark. */
  dark: number[];
  threats: Threat[];
  ferries: Ferry[];
  /** Until he pulls another plug, and until his ships come again. */
  plug: number;
  /** How many he has pulled. There are rather a lot of them, but in the end he has to look for the next one. */
  pulled: number;
  raid: number;
  raids: number;
  /** He has cut us off once, and we have found a way round. The first time he waits until we have. */
  taught: boolean;
  /** How long nobody at all has heard us. */
  silent: number;
  /** How long it has been over, with one plug left in his hand. Null before that. */
  quiet: number | null;
}
export type LineCommand = /** The cord goes along these from the first of them, which carries the call already. */ { readonly type: 'lay'; readonly path: readonly number[] };
export type LineEvent =
  | { readonly type: 'plugSeen' | 'lampOut' | 'shipsSeen' | 'shipsMet' | 'ferryHit' | 'ferrySent' | 'ferryThere' | 'lineLaid'; readonly lamp: number }
  | { readonly type: 'deckHears'; readonly deck: number }
  | { readonly type: 'nobodyLeft' };

const S = TICKS_PER_SECOND;
/** Seconds between two plugs, for each street that is open, and how long one can be seen coming. */
const PLUGS = [12, 10, 8, 6.5] as const;
/** So many he finds at once. Each one after that takes him longer by this part, so that nobody has to hold on for ever. */
const AT_HAND = 22, LONGER = 0.1;
export const WARNING = 3 * S;
const SHIPS = 6 * S;
export const BREATH = 12 * S;
/** So long a lamp stays dark, what is above a cut still glows, a ferry is under way, and one that was hit stays at its pier. */
export const DARK = 2 * LINE_DAY, FADES = LINE_DAY, SAILS = 2 * S, MENDS = 3 * LINE_DAY;
const RAIDS = 3 * LINE_DAY;
/** So long nobody may hear us before he has cut the call for good. */
export const SILENCE = 3 * LINE_DAY;
/** The still moment at the end: he stands there, and then the light goes up from deck to deck. */
export const QUIET = 12 * S;
/** What a day is worth when only those hear us who believe us already, and what is lost on one when nobody does. */
const AGAIN = 0.85, FORGETS = 0.1;
/** How much of the way what we kept takes off, when they believe all of it. */
const AHEAD = 0.2;
const BELIEVED = 0.3;

const upToLamp = upTo(LAMPS.length - 1), lamps: Check = list(upToLamp);
export const isLine: Check = (value) => shape<LineState>({
  heard: number, begun: number, rng: count, cord: lamps, loose: lamps, fades: count, dark: (all) => list(count)(all) && (all as unknown[]).length === LAMPS.length,
  threats: list(shape<Threat>({ lamp: upToLamp, by: one('plug', 'ships'), left: count, met: flag })), ferries: list(shape<Ferry>({ state: one('home', 'going', 'there', 'hurt'), lamp: upToLamp, left: count })),
  plug: count, pulled: count, raid: count, raids: count, taught: flag, silent: count, quiet: orNull(count),
})(value) && (value as LineState).cord[0] === 0;

/** How far they are at the start of a call. Every street that an earlier one has opened is a part of the way behind us. */
const startsAt = (begun: number, open: number): number => Math.max(begun * AHEAD, open / STREETS);
export const newLine = ({ seed, harbour: { heard, tries, streets } }: GameState): LineState => ({
  heard: startsAt(heard, streets.filter((street) => street === 'open').length), begun: heard, rng: mixSeed(seed, tries + 1), cord: [0], loose: [], fades: 0, dark: LAMPS.map(() => 0), threats: [],
  ferries: Array.from({ length: 3 }, () => ({ state: 'home', lamp: 0, left: 0 })), plug: 0, pulled: 0, raid: RAIDS, raids: 0, taught: false, silent: 0, quiet: null,
});

/** The streets that are open by what they have heard. The last one waits for the end. */
const opened = ({ heard }: LineState): number => Math.min(STREETS - 1, Math.floor(heard * STREETS + 1e-9));
/** Whether a lamp has been put out for us at all. */
export const isOut = (line: LineState, n: number): boolean => n < BASE + Number(line.begun >= BELIEVED) + 2 * opened(line);
export const isLit = (line: LineState, n: number): boolean => isOut(line, n) && line.dark[n] === 0;
const ferryAt = ({ ferries }: LineState, n: number): Ferry | undefined => ferries.find((ferry) => ferry.lamp === n && (ferry.state === 'going' || ferry.state === 'there'));
/** So much of the cord carries the call. A ferry has to be there before it does. */
export function carried(line: LineState): readonly number[] {
  const gap = line.cord.findIndex((n) => line.dark[n] !== 0 && ferryAt(line, n)?.state !== 'there');
  return gap < 0 ? line.cord : line.cord.slice(0, gap);
}
/** The highest deck that hears us. 0 is nobody. */
export const reach = (line: LineState): number => (line.quiet !== null ? TOP : Math.max(...carried(line).map((n) => LAMPS[n]?.deck ?? 0)));

/** What the cord becomes when it is drawn along these. Null when it cannot be. */
export function laid(line: LineState, path: readonly number[]): Pick<LineState, 'cord' | 'loose'> | null {
  const [from, ...way] = path, at = from === undefined ? -1 : line.cord.indexOf(from), last = way.at(-1);
  if (at < 0 || last === undefined || line.quiet !== null || new Set(path).size !== path.length) return null;
  const free = line.ferries.filter(({ state }) => state === 'home').length, before = line.cord.slice(0, at + 1), after = line.cord.slice(at + 1);
  if (path.some((n, i) => i > 0 && (!isOut(line, n) || before.includes(n) || LAMPS[path[i - 1] ?? 0]?.to.includes(n) !== true))) return null;
  if (way.filter((n) => line.dark[n] !== 0 && ferryAt(line, n) === undefined).length > free) return null;
  // Wherever it meets what is left of the cord, all above that is a part of it again.
  for (const rest of [after, line.loose]) {
    const meets = rest.indexOf(last);
    if (meets < 0) continue;
    const on = rest.slice(meets + 1), end = on.findIndex((n) => path.includes(n) || before.includes(n));
    return { cord: [...before, ...way, ...(end < 0 ? on : on.slice(0, end))], loose: [] };
  }
  // What still glows ends where the new way crosses it: beyond that nothing joins it to the rest.
  const glows = after.length > 0 ? after : line.loose, crossed = glows.findIndex((n) => way.includes(n));
  return { cord: [...before, ...way], loose: crossed < 0 ? glows : glows.slice(0, crossed) };
}

/** The shortest way between two lamps over lit ones only, or null. */
export function wayTo(line: LineState, from: number, isThere: (n: number) => boolean, not: readonly number[]): readonly number[] | null {
  const ways: (readonly number[])[] = [[from]], seen = new Set([from, ...not]);
  for (const way of ways) {
    const here = way.at(-1) ?? from;
    if (here !== from && isThere(here)) return way;
    for (const next of LAMPS[here]?.to ?? []) if (!seen.has(next) && isLit(line, next)) { seen.add(next); ways.push([...way, next]); }
  }
  return null;
}
/** The highest deck that a line could reach over lit lamps and ferries, without those that he is after. */
export function highestWay(line: LineState): number {
  const seen = [0];
  for (const here of seen) for (const n of LAMPS[here]?.to ?? []) if (!seen.includes(n) && isOut(line, n) && (line.dark[n] === 0 || ferryAt(line, n)?.state === 'there') && !line.threats.some((threat) => threat.lamp === n)) seen.push(n);
  return Math.max(...seen.map((n) => LAMPS[n]?.deck ?? 0));
}
const goal = (line: LineState): number => Math.min(TOP, opened(line) + 1);
/** Whether there is still a way up to whoever has not heard us yet, with these dark as well. Later on a ferry may have to help. */
const isFair = (line: LineState, more: number): boolean =>
  (opened(line) >= 2 && line.ferries.some(({ state }) => state === 'home')) || wayTo(line, 0, (n) => LAMPS[n]?.deck === goal(line), [...line.threats.map(({ lamp: n }) => n), more]) !== null;

function cut(line: LineState, n: number): void {
  const at = line.cord.indexOf(n), above = line.loose.indexOf(n);
  if (above >= 0) line.loose = line.loose.slice(0, above);
  if (at < 0) return;
  line.loose = line.cord.slice(at + 1);
  line.cord = line.cord.slice(0, at);
  line.fades = FADES;
}

/** He looks for a lamp that we need. The first time it is the one that is easiest to go round. */
function pull(line: LineState, chance: () => number, events: GameEvent[]): void {
  const on = carried(line), free = on.slice(1).filter((n) => line.dark[n] === 0 && !line.threats.some((threat) => threat.lamp === n) && isFair(line, n));
  let target = free[Math.floor(chance() * free.length)];
  if (!line.taught) {
    const round = free.flatMap((n) => { const at = on.indexOf(n), before = on[at - 1], after = on[at + 1], way = before === undefined || after === undefined ? null : wayTo(line, before, (each) => each === after, on.filter((each) => each !== after)); return way === null ? [] : [{ n, long: way.length }]; });
    target = round.sort((a, b) => a.long - b.long)[0]?.n;
  }
  if (target === undefined) return;
  line.pulled += 1;
  line.threats.push({ lamp: target, by: 'plug', left: WARNING, met: false });
  events.push({ type: 'plugSeen', lamp: target });
}
/** His ships come for whatever flies or hangs nearest to our own. */
function send(state: GameState, line: LineState, chance: () => number, events: GameEvent[]): void {
  const friends = friendsOf(state).length, near = [...line.ferries.filter((ferry) => ferry.state === 'there').map((ferry) => ferry.lamp), ...carried(line).filter((n, i) => i > 0 && (LAMPS[n]?.deck ?? 0) <= 1 && line.dark[n] === 0 && isFair(line, n))].filter((n) => !line.threats.some((threat) => threat.lamp === n));
  const target = near[Math.floor(chance() * near.length)];
  if (target === undefined) return;
  line.raids += 1;
  // Two friends turn away two of three, and one of them every other one.
  line.threats.push({ lamp: target, by: 'ships', left: SHIPS, met: friends === 2 ? line.raids % 3 !== 0 : friends === 1 && line.raids % 2 === 1 });
  events.push({ type: 'shipsSeen', lamp: target });
}

function land(line: LineState, { lamp: n, by, met }: Threat, events: GameEvent[]): void {
  if (met) { events.push({ type: 'shipsMet', lamp: n }); return; }
  const ferry = ferryAt(line, n);
  if (ferry !== undefined && by === 'ships') { Object.assign(ferry, { state: 'hurt', left: MENDS }); events.push({ type: 'ferryHit', lamp: n }); } else events.push({ type: 'lampOut', lamp: n });
  if (line.dark[n] === 0) line.dark[n] = DARK;
  if (ferry === undefined || by === 'ships') cut(line, n);
}

/** One tick of it, for as long as the phase is 'line'. Opening the last street is what ends it: harbour.ts sees to the rest. */
export function stepLine(state: GameState, line: LineState, events: GameEvent[]): void {
  if (line.quiet !== null) {
    line.quiet += 1;
    if (line.quiet >= QUIET) openStreet(state, events);
    return;
  }
  const rng = createRng(line.rng), chance = (): number => rng.next(), before = reach(line), lesson = !line.taught;
  line.dark = line.dark.map((left) => Math.max(0, left - 1));
  for (const ferry of line.ferries) {
    if (ferry.state === 'home') continue;
    // It lets go as soon as the lamp shines again, or when nobody has any use for it there.
    if (ferry.state !== 'hurt' && (line.dark[ferry.lamp] === 0 || !line.cord.includes(ferry.lamp))) { ferry.state = 'home'; continue; }
    ferry.left = Math.max(0, ferry.left - 1);
    if (ferry.left > 0 || ferry.state === 'there') continue;
    if (ferry.state === 'hurt') { ferry.state = 'home'; continue; }
    ferry.state = 'there';
    events.push({ type: 'ferryThere', lamp: ferry.lamp });
  }
  line.fades = Math.max(0, line.fades - 1);
  if (line.fades === 0) line.loose = [];

  for (const threat of line.threats) {
    // The first plug waits until nothing of ours hangs on that lamp any more.
    if (lesson && threat.by === 'plug' && line.cord.includes(threat.lamp)) continue;
    threat.left -= 1;
    if (threat.left > 0) continue;
    land(line, threat, events);
    if (threat.by === 'plug') line.taught = true;
  }
  line.threats = line.threats.filter(({ left }) => left > 0);

  const now = reach(line), open = opened(line);
  if (now > 0) {
    line.plug -= Number(line.plug > 0);
    if (line.plug === 0 && (!lesson || line.threats.length === 0)) {
      pull(line, chance, events);
      if (!lesson && open >= 2 && chance() < 0.5) pull(line, chance, events);
      line.plug = lesson ? S : Math.round((PLUGS[open] ?? 6.5) * (0.8 + 0.4 * chance()) * (1 + LONGER * Math.max(0, line.pulled - AT_HAND)) * S);
    }
    if (open >= 1) line.raid -= 1;
    if (line.raid <= 0) { send(state, line, chance, events); line.raid = RAIDS; }
  }
  // Whoever has just been heard again has a moment before the next plug.
  if (before === 0 && now > 0) line.plug = Math.max(line.plug, BREATH);
  if (now > before) events.push({ type: 'deckHears', deck: now });
  line.rng = rng.state;

  line.silent = now > 0 || lesson ? 0 : line.silent + 1;
  if (line.silent >= SILENCE) { backToGate(state, state.rocks[0], events, true); return; }
  // While he waits for us with his first plug, no day goes by either.
  const worth = now === 0 ? (lesson ? 0 : -FORGETS) : lesson && line.threats.length > 0 ? 0 : now > open ? 1 : AGAIN;
  // A street that is open stays open.
  line.heard = Math.min(1, Math.max(open / STREETS, line.heard + worth / (LINE_DAYS * LINE_DAY)));
  const doors = state.harbour.streets.filter((street) => street === 'open').length;
  if (doors < opened(line)) { openStreet(state, events); return; }
  if (line.heard < 1) return;
  // Nobody needs the ferries up there any more.
  for (const ferry of line.ferries) if (ferry.state !== 'hurt') ferry.state = 'home';
  Object.assign(line, { quiet: 0, threats: [], loose: [] });
  events.push({ type: 'nobodyLeft' });
}

/** While it lasts nothing else on the belt moves. */
export const isOnLine = ({ harbour: { line, settled } }: GameState): boolean => line !== null && !settled;
export const lays = ({ type }: { readonly type: string }): boolean => type === 'lay';

/** Only what the player does with it. Its state is a part of the harbour's, which also calls `stepLine`. */
export const line: System = {
  start() { /* It begins when the call is made. */ },
  apply(state, command, events) {
    if (command.type !== 'lay') return false;
    const now = state.harbour.line, next = now === null || state.harbour.settled ? null : laid(now, command.path), last = command.path.at(-1);
    if (now === null || next === null || last === undefined) return true;
    const before = reach(now);
    if (next.loose.length > 0 && now.loose.length === 0) now.fades = FADES;
    Object.assign(now, next);
    for (const n of command.path) {
      if (now.dark[n] === 0 || ferryAt(now, n) !== undefined) continue;
      const ferry = now.ferries.find(({ state: is }) => is === 'home');
      if (ferry !== undefined) { Object.assign(ferry, { state: 'going', lamp: n, left: SAILS }); events.push({ type: 'ferrySent', lamp: n }); }
    }
    events.push({ type: 'lineLaid', lamp: last });
    // The step only sees what a ferry or a cut changes.
    const deck = reach(now);
    if (deck > before) events.push({ type: 'deckHears', deck });
    // The first time that anybody hears us he has something to say before he pulls a plug. Only then, or drawing it anew again and again would keep him from it.
    if (before === 0 && deck > 0 && !now.taught && now.heard <= startsAt(now.begun, opened(now))) now.plug = BREATH;
    return true;
  },
  step() { /* The harbour steps it. */ },
};
