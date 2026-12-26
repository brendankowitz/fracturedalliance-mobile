/**
 * The faces are puppets, moved by hand: 12 poses a second, on every phone, each held until the next. They breathe,
 * sway, blink, look aside, and each has a habit of their own. Whatever moves slowly has few poses, clear ones, with a
 * rest between. Nothing goes one way and straight back again, because that trembles.
 */
import type { FigureId } from '@render/figures';

/** How long a pose is held, in ms. */
export const POSE = 83;
/** A transform, or how much of the piece is seen, or null for how it is at rest. */
type Look = string | number | null;
type Beat = readonly [look: Look, poses: number];
/** One piece, from so many poses after the start. */
export interface Move { readonly piece: string; readonly at: number; readonly beats: readonly Beat[] }

const move = (piece: string, at: number, ...beats: readonly Beat[]): Move => ({ piece, at, beats });
const as = (wrap: (n: number) => string) => (piece: string, at: number, ...beats: readonly (readonly [n: number, poses: number])[]): Move => move(piece, at, ...beats.map(([n, poses]) => [wrap(n), poses] as const));
const turn = as((n) => `rotate(${n}deg)`), lift = as((n) => `translateY(${n}%)`), grow = as((n) => `scale(${n})`), slip = as((n) => `translateY(${n}%) rotate(${n}deg)`), rattle = as((n) => `translateX(${n}%) rotate(${n}deg)`), stroke = as((n) => `translateX(${n}%) rotate(${n / 2}deg)`);
export const lengthOf = (moves: readonly Move[]): number => Math.max(...moves.map(({ at, beats }) => beats.reduce((sum, [, poses]) => sum + poses, at)));

/** The hat settles, the monocle goes, and dignity is restored. */
const odo = (monocle: Move): readonly Move[] => [turn('hat', 0, [1.5, 2], [-6, 2], [-4.5, 15], [2.5, 2], [-0.8, 2]), monocle, move('left', 7, [1, 10]), move('half', 19, [1, 2]), turn('bob', 17, [0.8, 2], [-1.4, 2], [0.5, 2])];

/** What each does now and then. A little the other way first, then too far, and then right. */
export const HABITS: Readonly<Record<FigureId, readonly Move[]>> = {
  // An engine only they can hear. The scarf hears it too.
  racer: [
    lift('bob', 0, [0.9, 3], [-1.5, 2], [0.4, 2], [-1.5, 2], [0.4, 2], [-1.5, 2], [0.4, 2], [-2.2, 4], [-0.7, 2]), turn('scarf', 0, [4, 3], [-8, 2], [-3, 2], [-9, 2], [-3, 2], [-9, 2], [-3, 2], [-11, 4], [-4, 2]),
    move('flash1', 9, [1, 1], [null, 6], [1, 1]), move('flash2', 10, [1, 2], [null, 5], [1, 3]),
  ],
  // The lamp fails, the helmet slips, the moustache has an opinion, and the helmet is knocked right.
  union: [
    move('lamp', 0, [0, 1], [1, 2], [0, 2], [1, 2], [0, 12]), ...['hat', 'lamp'].map((piece) => turn(piece, 3, [1.2, 2], [-3.5, 1], [-7.5, 2], [-6, 11], [4.5, 2], [-1.5, 2])),
    move('twitch1', 9, [1, 2], [null, 2], [1, 2]), move('twitch2', 11, [1, 2], [null, 2], [1, 2]), turn('bob', 17, [-1, 2], [2.4, 2], [-0.8, 2]),
  ],
  // The eye behind the patch looks round before the tooth does its work.
  smuggler: [
    move('lamp', 0, [0, 1], [1, 2], [0, 21]), move('sweep1', 5, [1, 5], [null, 9], [1, 3]), move('sweep2', 12, [1, 5]), turn('bob', 23, [1.2, 2], [-2.6, 2], [-2, 8], [-0.8, 2]), move('glint', 26, [0.5, 1], [1, 5], [0.5, 1]),
  ],
  // A leaf comes out to be looked at, and is.
  botanist: [
    turn('leaves', 0, [-4, 3], [8, 2], [17, 3], [13, 24], [5, 2]), move('sprout', 7, [1, 26]), move('sprout', 7, ...([[0.35, 2], [0.8, 1], [1.2, 3], [1, 18], [0.6, 1], [0.3, 1]] as const).map(([n, poses]) => [`rotate(${n * 9}deg) scale(${n})`, poses] as const)),
    move('peek', 11, [1, 18]), turn('bob', 9, [0.9, 2], [-3, 3], [-2.3, 16], [-1, 2]),
  ],
  // The loupe is brought to bear on you.
  cartographer: [move('focus1', 3, [1, 28]), move('focus2', 6, [1, 5], [null, 5], [1, 12]), grow('bob', 0, [0.988, 3], [1.02, 2], [1.05, 3], [1.038, 22], [1.012, 2])],
  // The company's padlock ticks. They look at it, and then at you, and it is fine.
  debtor: [
    ...['lock', 'lit'].map((piece) => turn(piece, 0, [12, 2], [3, 1], [-11, 2], [-3, 1], [8, 2], [2, 1], [-6, 2], [3, 3])), move('lit', 0, [1, 2], [null, 4], [1, 2], [null, 4], [1, 2]), turn('tag', 2, [10, 2], [2, 1], [-8, 2], [-1, 1], [6, 2], [-3, 3]),
    move('peek', 3, [1, 13]), move('wink', 20, [1, 6]), turn('bob', 17, [-1.2, 2], [3.4, 2], [2.6, 7], [1, 2]),
  ],
  kryll: [
    turn('feeler1', 0, [4, 2], [-11, 2], [-5, 2], [-12, 2], [-5, 2]), turn('feeler2', 4, [-4, 2], [12, 2], [5, 2], [13, 2], [5, 2]), rattle('collar', 12, [0.9, 2], [-0.9, 2], [0.7, 2], [-0.5, 2]), turn('bob', 10, [-0.9, 2], [1.4, 3], [0.6, 3]),
  ],
  motkaj: odo(slip('monocle', 5, [1.8, 1], [6.4, 2], [4.8, 11], [-1.8, 2], [0.6, 2])),
  // Without its chain the monocle is a smaller piece, so it goes further for its size.
  odo_blanket: odo(lift('monocle', 5, [3, 1], [12, 2], [9, 11], [-3, 2], [1, 2])),
  // The coat over his arm hangs a little askew, and is put right.
  wren: [
    turn('coat', 0, [1.2, 3], [4, 17], [2.4, 3], [-1.2, 3], [-0.5, 3]), move('down', 7, [1, 25]), turn('bob', 7, [0.6, 2], [1.4, 20], [0.6, 3]), stroke('hand', 9, [-1, 2], [-2, 4], [0.5, 2], [3, 2], [4.5, 7], [3, 2], [1, 3]), move('half', 32, [1, 3]),
  ],
  // Something older than all of this is thinking.
  brakkat: [move('glow', 0, [0.15, 3], [0.4, 3], [0.7, 3], [1, 22], [0.75, 3], [0.5, 3], [0.25, 3])],
};

/** The shortest and the longest wait between blinks, in poses. */
const BLINKS: Readonly<Record<FigureId, readonly [min: number, max: number]>> = {
  racer: [26, 66], union: [36, 84], smuggler: [30, 74], botanist: [28, 70], cartographer: [33, 77], debtor: [38, 90], kryll: [50, 114], motkaj: [26, 62], odo_blanket: [26, 62], brakkat: [70, 150], wren: [34, 80],
};
/** The shortest and the longest wait from one habit to the next, in poses. Wren straightens things, but rarely. */
export const waitOf = (who: FigureId): readonly [min: number, max: number] => (who === 'wren' ? [240, 420] : [72, 144]);
const between = (min: number, max: number): number => Math.round(min + Math.random() * (max - min));
/** Open, half, shut, half, open: a pose each. */
const blink = (at: number, twice: boolean): Move[] => [move('half', at, [1, 3], ...(twice ? [[null, 2], [1, 3]] as const : [])), move('shut', at + 1, [1, 1], ...(twice ? [[null, 4], [1, 1]] as const : []))];

/** A few syllables, through a mouth half open, and a breath. */
function talk(): Move[] {
  const words = Array.from({ length: between(2, 5) }, () => between(2, 4)), beats = (piece: string, wide: boolean): Move => move(piece, 0, ...words.flatMap((long) => [[wide ? null : 1, 2], [1, long], [wide ? null : 1, 2], [null, 2]] as const), [null, between(3, 12)]);
  return [beats('say1', false), beats('say2', true)];
}

/** The shoulders rise, are held, and sink, and carry the head with them. */
function breathe(): Move[] {
  const beats = [[0.4, 2], [1, between(7, 12)], [0.5, 3], [0, between(8, 16)]] as const;
  return [move('chest', 0, ...beats.map(([n, poses]) => [`scaleY(${1 + n * 0.026})`, poses] as const)), lift('neck', 0, ...beats.map(([n, poses]) => [n * -0.6, poses] as const))];
}
const leaning = (n: number): string => `translateX(${(n * 0.25).toFixed(2)}%) rotate(calc(${n.toFixed(2)}deg * var(--much, 1)))`;

/** A puppet and the hand that moves it. */
interface Chore { /** The pose at which it is next done. */ due: number; /** Whether it may be done now. Until then it waits. */ readonly free: () => boolean; /** Does it, and tells how many poses later it is due again. */ readonly act: () => number }

const cast = new Map<HTMLElement, () => void>();
const still = (face: HTMLElement): boolean => face.closest('.calm') !== null;
let clock = 0;
/** One clock for every face on the screen, so that the phone draws once for all of them. It stands still while nobody can see it, and while nobody may move. */
function wind(): void {
  clearInterval(clock);
  if (!document.hidden && [...cast.keys()].some((face) => !still(face))) clock = window.setInterval(() => { for (const pose of cast.values()) pose(); }, POSE);
}
document.addEventListener('visibilitychange', wind);

/** Sets a face going, until the function it returns is called. `habit` is whether they show it. Whoever stares does not blink, and leans in. Whoever talks moves their mouth, if they were baked with one that opens. */
export function enliven(face: HTMLElement, who: FigureId, habit: boolean, stares: boolean, talks: boolean): () => void {
  /** What moves now, by the piece and by what of it changes. */
  const moving = new Map<string, { readonly style: CSSStyleDeclaration; readonly what: 'transform' | 'opacity'; readonly from: number; readonly looks: readonly Look[] }>();
  /** The pose they are in, and when the eyes, the scarf and the habit are done. When the next habit is due, nothing small begins before it. */
  let now = 0, eyes = 0, scarf = 0, busy = 0, next = 0, lean = 0, chores: Chore[] = [];

  const go = (moves: readonly Move[]): number => {
    for (const { piece, at, beats } of moves) {
      const what = beats.some(([look]) => typeof look === 'string') ? 'transform' : 'opacity', style = face.querySelector<HTMLElement>(`[data-piece="${piece}"]`)?.style;
      if (style !== undefined) moving.set(`${piece} ${what}`, { style, what, from: now + at, looks: beats.flatMap(([look, poses]) => Array<Look>(poses).fill(look)) });
    }
    return lengthOf(moves);
  };
  const sway = (): number => {
    const from = lean, places = [-1.7, -0.7, 0.5, 1.6].filter((n) => Math.abs(n - from) > 0.5), to = lean = places[between(0, places.length - 1)] ?? 0, way = to - from;
    return go([move('nod', 0, [leaning(from + way * 0.4), 2], [leaning(from + way * 1.15), 3], [leaning(to), between(18, 44)])]);
  };
  const begin = (first: number): void => {
    const [soonest, latest] = BLINKS[who];
    const add = (due: number, free: () => boolean, act: () => number): Chore => ({ due: now + due, free, act }), always = (): boolean => true, idle = (): boolean => now >= busy && now < next, rested = (): boolean => idle() && now >= eyes;
    chores = [add(between(0, 16), always, () => go(breathe())), add(between(0, 16), always, sway)];
    if (talks) chores.push(add(0, always, () => go(talk())));
    if (stares) { chores.push(add(6, always, () => go([grow('lean', 0, [1.13, 3], [1.18, 3], [1.17, between(40, 70)], [1.14, 3], [1.1, between(24, 40)])]))); return; }
    next = habit ? now + first : Infinity;
    if (habit) chores.push(add(first, () => now >= Math.max(eyes, scarf), () => { const wait = between(...waitOf(who)); busy = now + go(HABITS[who]) + 3; next = now + wait; return wait; }));
    if (who === 'racer') chores.push(add(habit ? first + 1 : 0, idle, () => { const long = go([turn('scarf', 0, [1.5, 3], [3, between(3, 8)], [1, 3], [-1.2, between(3, 8)])]); scarf = now + long; return long; }));
    chores.push(add(between(8, latest), rested, () => { eyes = now + go(blink(0, Math.random() < 0.18)) + 2; return between(soonest, latest); }));
    chores.push(add(between(40, 110), rested, () => { eyes = now + go([move(Math.random() < 0.5 ? 'left' : 'right', 1, [1, between(6, 18)]), ...(Math.random() < 0.4 ? blink(0, false) : [])]) + 2; return between(54, 132); }));
  };
  const rest = (): void => {
    for (const { style, what } of moving.values()) style[what] = '';
    moving.clear();
    chores = [];
    eyes = scarf = busy = next = lean = 0;
  };
  const pose = (): void => {
    if (still(face)) return;
    if (chores.length === 0) begin(between(72, 144));
    now += 1;
    for (const chore of chores) if (now >= chore.due && chore.free()) chore.due = now + chore.act();
    for (const [key, { style, what, from, looks }] of moving) {
      if (now < from) continue;
      const look = String(looks[now - from] ?? '');
      if (style[what] !== look) style[what] = look;
      if (now - from >= looks.length) moving.delete(key);
    }
  };
  // The player may ask for less movement while they are in the middle of something, or for more again. The name of the class is on the whole game.
  const game = face.closest('main'), asked = new MutationObserver(() => { if (still(face)) rest(); wind(); });
  if (game !== null) asked.observe(game, { attributeFilter: ['class'] });
  begin(between(8, 18));
  cast.set(face, pose);
  wind();
  return () => { asked.disconnect(); cast.delete(face); rest(); wind(); };
}
