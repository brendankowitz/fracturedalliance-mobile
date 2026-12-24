import { statSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WAYS, type FigureId } from './alive';
import { Figure, FIGURES } from './Figure';

const everybody = Object.keys(WAYS) as FigureId[];
/** What moved, and when. */
let moves: { readonly piece: string; readonly at: number; readonly ms: number }[] = [], cancelled = 0;

beforeEach(() => {
  vi.useFakeTimers();
  moves = [];
  cancelled = 0;
  let dice = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => { dice = (dice * 16_807) % 2_147_483_647; return dice / 2_147_483_647; });
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function animate(this: Element, frames, options) {
    const { delay = 0, duration = 0 } = options as KeyframeAnimationOptions;
    for (const frame of frames as Keyframe[]) expect(Object.keys(frame).filter((key) => !['opacity', 'transform', 'offset', 'easing'].includes(key))).toEqual([]);
    moves.push({ piece: this.getAttribute('data-piece') ?? '', at: performance.now() + delay, ms: Number(duration) });
    return { cancel: () => { cancelled += 1; } } as unknown as Animation;
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const timesOf = (piece: string): number[] => moves.filter((move) => move.piece === piece).map(({ at }) => at);
const hide = (hidden: boolean): void => { vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden); document.dispatchEvent(new Event('visibilitychange')); };

describe.each(everybody)('%s', (who) => {
  it('has a baked piece for everything that they do, and shows no piece twice', () => {
    const { container } = render(<Figure who={who} />), shown = [...container.querySelectorAll('i')].map((piece) => piece.getAttribute('data-piece'));
    expect([...shown].sort()).toEqual(Object.keys(FIGURES[who].parts).sort());
    for (const piece of ['half', 'shut', 'left', 'right', ...WAYS[who].trait.map((move) => move.piece)]) expect([...shown, 'bob']).toContain(piece);
  });
  it('is a light download', () => { expect(statSync(`design/art/figure-${who}.webp`).size).toBeLessThan(60_000); });
  it('blinks at uneven times, and shows a trait soon and then every 6 to 12 seconds', () => {
    render(<Figure who={who} />);
    vi.advanceTimersByTime(120_000);
    const blinks = timesOf('shut'), waits = blinks.slice(1).map((at, n) => Math.round(at - (blinks[n] ?? 0)));
    expect(blinks.length).toBeGreaterThan(6);
    expect(new Set(waits).size).toBeGreaterThan(waits.length / 2);
    const own = WAYS[who].trait[0], traits = own === undefined ? [] : timesOf(own.piece).filter((at, n, all) => at - (all[n - 1] ?? -9000) > 5900);
    expect(traits[0]).toBeLessThan(2000);
    expect(traits.length).toBeGreaterThanOrEqual(9);
    for (const [n, at] of traits.entries()) if (n > 0) expect(at - (traits[n - 1] ?? 0)).toBeLessThan(12_100);
  });
});

it('keeps the trait to whoever is picked', () => {
  render(<Figure who="botanist" habit={false} />);
  vi.advanceTimersByTime(60_000);
  expect(timesOf('shut').length).toBeGreaterThan(3);
  expect(timesOf('sprout')).toEqual([]);
});
it('stays still, with its eyes open, for whoever asked for less movement', () => {
  render(<main className="calm"><Figure who="racer" /></main>);
  vi.advanceTimersByTime(60_000);
  expect(moves).toEqual([]);
});
it('stops in the middle of it when the player asks for less movement, and goes on when they change their mind', async () => {
  const { container } = render(<main className="lively"><Figure who="racer" /></main>), game = container.querySelector('main');
  vi.advanceTimersByTime(20_000);
  const before = moves.length;
  expect(before).toBeGreaterThan(0);
  game?.setAttribute('class', 'calm');
  await Promise.resolve();
  expect(cancelled).toBe(before);
  vi.advanceTimersByTime(30_000);
  expect(moves.length).toBe(before);
  game?.setAttribute('class', 'lively');
  await Promise.resolve();
  vi.advanceTimersByTime(20_000);
  expect(moves.length).toBeGreaterThan(before);
});
it('stares when it has something to hide', () => {
  render(<Figure who="kryll" still />);
  vi.advanceTimersByTime(60_000);
  expect(moves).toEqual([]);
});
it('stops while nobody can see it, and when it is taken away', () => {
  const { unmount } = render(<Figure who="debtor" />);
  vi.advanceTimersByTime(20_000);
  const before = moves.length;
  expect(before).toBeGreaterThan(0);
  hide(true);
  expect(cancelled).toBe(before);
  expect(vi.getTimerCount()).toBe(0);
  hide(false);
  vi.advanceTimersByTime(20_000);
  expect(moves.length).toBeGreaterThan(before);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
