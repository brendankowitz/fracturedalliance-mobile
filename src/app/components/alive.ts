/**
 * What the nine faces do by themselves: they blink at uneven times, look aside, and each has one habit of their own.
 * Every movement is an opacity or a transform of a baked piece, so the browser can do it without drawing anything again.
 * Breathing and swaying never stop, and are in figure.css.
 */
import type { CaptainId } from '../../story/captains';

export type FigureId = CaptainId | 'kryll' | 'motkaj' | 'brakkat';
interface Move { readonly piece: string; /** When it starts, and how long it takes, in ms. */ readonly at: number; readonly ms: number; readonly frames: Keyframe[] }
interface Ways { /** The shortest and the longest wait between blinks, in ms, and how long one takes. */ readonly blinks: readonly [min: number, max: number, takes: number]; readonly trait: readonly Move[] }

/** Seen for a while, and gone again. */
const show = (piece: string, at: number, ms: number): Move => ({ piece, at, ms, frames: [{ opacity: 1 }, { opacity: 1 }] });
const swell = (piece: string, at: number, ms: number): Move => ({ piece, at, ms, frames: [{ opacity: 0 }, { opacity: 1, offset: 0.35, easing: 'linear' }, { opacity: 1, offset: 0.55 }, { opacity: 0 }].map((frame) => ({ easing: 'ease-in-out', ...frame })) });
/** Goes through these one after another, evenly, and ends as it was. */
const through = (piece: string, at: number, ms: number, transforms: readonly string[]): Move => ({ piece, at, ms, frames: ['none', ...transforms, 'none'].map((transform) => ({ transform, easing: 'ease-in-out' })) });
const turn = (piece: string, at: number, ms: number, ...degrees: readonly number[]): Move => through(piece, at, ms, degrees.map((d) => `rotate(${d}deg)`));
/** A lamp that is on at rest, and goes dark from time to time. */
const flicker = (at: number, ms: number, ...lit: readonly number[]): Move => ({ piece: 'lamp', at, ms, frames: lit.map((opacity) => ({ opacity, easing: 'step-end' })) });

export const WAYS: Readonly<Record<FigureId, Ways>> = {
  // An engine only they can hear. The scarf hears it too.
  racer: { blinks: [2200, 5600, 170], trait: [
    through('bob', 0, 1900, [0.5, -0.9, 0.6, -1.1, 0.8, -1.3, 0.8, -1.3, 0.7, -0.9, 0.4].map((y) => `translateY(${y}%)`)),
    turn('scarf', 100, 1800, -5, 3, -7, 4, -7, 3, -3), show('flash1', 760, 90), show('flash2', 850, 130), show('flash1', 1500, 70), show('flash2', 1570, 110),
  ] },
  // The lamp fails, the helmet slips, the moustache has an opinion, and the helmet is knocked right.
  union: { blinks: [3000, 7000, 200], trait: [
    flicker(0, 1700, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1), ...['hat', 'lamp'].map((piece) => ({ piece, at: 350, ms: 1650, frames: [0, -5, -4.4, -4.4, 2.4, -1.2, 0].map((d, n) => ({ transform: `rotate(${d}deg)`, offset: [0, 0.16, 0.24, 0.74, 0.82, 0.91, 1][n] ?? 1, easing: 'ease-in-out' })) })),
    ...[700, 940, 1180].flatMap((at) => [show('twitch1', at, 120), show('twitch2', at + 120, 120)]), turn('bob', 1500, 500, 1.6, -0.6),
  ] },
  // The eye behind the patch looks round before the tooth does its work.
  smuggler: { blinks: [2600, 6200, 170], trait: [
    flicker(0, 2000, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0), show('sweep1', 700, 420), show('sweep2', 1240, 420), swell('glint', 2100, 620), turn('bob', 1900, 900, -1.2, -1.4),
  ] },
  // A leaf comes out to be looked at, and is.
  botanist: { blinks: [2400, 5800, 180], trait: [
    turn('leaves', 0, 3400, 7, 13, 11, 13, 8), { piece: 'sprout', at: 250, ms: 3000, frames: [[0, 0], [1.12, 0.26], [1, 0.34], [1, 0.84], [0, 1]].map(([size = 0, offset = 0]) => ({ opacity: 1, transform: `rotate(${size * 9}deg) scale(${size})`, offset, easing: 'ease-in-out' })) },
    show('peek', 900, 1700), turn('bob', 800, 2100, -1.6, -2.2, -2),
  ] },
  // The loupe is brought to bear on you.
  cartographer: { blinks: [2800, 6400, 190], trait: [
    show('focus1', 200, 2300), show('focus2', 420, 620), show('focus2', 1250, 1000), through('bob', 100, 2500, ['scale(1.012)', 'scale(1.02)', 'scale(1.03)', 'scale(1.03)', 'scale(1.015)']),
  ] },
  // The company's padlock ticks. They look at it, and then at you, and it is fine.
  debtor: { blinks: [3200, 7600, 260], trait: [
    ...['lock', 'lit'].map((piece) => turn(piece, 0, 1300, 9, -8, 7, -6, 4, -2)), show('lit', 80, 160), show('lit', 360, 160), show('lit', 640, 160), turn('tag', 200, 2200, 9, -8, 6, -4, 2),
    show('peek', 260, 1050), show('wink', 1650, 420), turn('bob', 1500, 900, 2.2, 2),
  ] },
  kryll: { blinks: [4200, 9500, 160], trait: [
    turn('feeler1', 0, 900, -7, 3, -9, 4, -3), turn('feeler2', 260, 900, 8, -3, 9, -4, 3), through('collar', 800, 560, [0.5, -0.6, 0.6, -0.5, 0.5, -0.4, 0.3].map((x) => `translateX(${x}%) rotate(${x}deg)`)), turn('bob', 760, 520, 0.6, -0.5),
  ] },
  // The hat settles, the monocle goes, and dignity is restored.
  motkaj: { blinks: [2200, 5200, 180], trait: [
    turn('hat', 0, 1300, -3.5, -2.8, -3, -1.5, 0.8), { piece: 'monocle', at: 500, ms: 1900, frames: ['none', 'translateY(5%) rotate(5deg)', 'translateY(4%) rotate(3deg)', 'translateY(4.6%) rotate(4deg)', 'translateY(-1%)', 'none'].map((transform, n) => ({ transform, offset: [0, 0.14, 0.22, 0.74, 0.88, 1][n] ?? 1, easing: 'ease-in-out' })) },
    show('left', 640, 800), show('half', 1600, 260),
  ] },
  brakkat: { blinks: [6000, 13000, 520], trait: [swell('glow', 0, 5200)] },
};

const between = (min: number, max: number): number => min + Math.random() * (max - min);

/** Sets a face going, until the function it returns is called. `habit` is whether they show their trait. */
export function enliven(face: HTMLElement, who: FigureId, habit: boolean): () => void {
  const { blinks: [soonest, latest, takes], trait } = WAYS[who], timers = new Map<string, number>(), running = new Set<Animation>();
  let busy = 0;
  const go = (moves: readonly Move[]): void => {
    for (const { piece, at, ms, frames } of moves) {
      const move = face.querySelector(`[data-piece="${piece}"]`)?.animate(frames, { delay: at, duration: ms });
      if (move === undefined) continue;
      running.add(move);
      move.onfinish = () => { running.delete(move); };
    }
  };
  /** Does it after a while, again and again. It waits until they are done with their trait, and is let pass while they are meant to be still. */
  const every = (name: string, first: number, wait: () => number, act: () => void): void => {
    timers.set(name, window.setTimeout(() => {
      const left = busy - performance.now();
      if (left <= 0 && face.closest('.calm') === null) act();
      every(name, left > 0 ? left + between(100, 900) : wait(), wait, act);
    }, first));
  };
  const blink = (at = 0): Move[] => [show('half', at, takes), show('shut', at + takes * 0.25, takes * 0.45)];
  const start = (soon: boolean): void => {
    if (document.hidden) return;
    const rest = (): number => between(soonest, latest), look = (): number => between(4500, 11_000), habitual = (): number => between(6000, 12_000);
    every('blink', between(600, latest), rest, () => { go(Math.random() < 0.18 ? [...blink(), ...blink(takes + between(70, 160))] : blink()); });
    every('look', look(), look, () => { go([show(Math.random() < 0.5 ? 'left' : 'right', 60, between(500, 1500)), ...(Math.random() < 0.4 ? blink() : [])]); });
    if (habit) every('trait', soon ? between(700, 1500) : habitual(), habitual, () => { busy = performance.now() + Math.max(...trait.map(({ at, ms }) => at + ms)) + 200; go(trait); });
  };
  const stop = (): void => {
    for (const timer of timers.values()) clearTimeout(timer);
    for (const move of running) move.cancel();
    timers.clear();
    running.clear();
    busy = 0;
  };
  const seen = (): void => { stop(); start(false); };
  // The player may ask for less movement while they are in the middle of something. The name of the class is on the whole game.
  const game = face.closest('main'), asked = new MutationObserver(() => { if (game?.classList.contains('calm') === true) seen(); });
  if (game !== null) asked.observe(game, { attributeFilter: ['class'] });
  start(true);
  document.addEventListener('visibilitychange', seen);
  return () => { asked.disconnect(); document.removeEventListener('visibilitychange', seen); stop(); };
}
