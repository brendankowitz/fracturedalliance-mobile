import { statSync } from 'node:fs';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIGURES, PASSING, type FigureId } from '@render/figures';
import { HABITS, lengthOf, POSE, waitOf } from './alive';
import { Figure } from './Figure';

const everybody = Object.keys(HABITS) as FigureId[];
beforeEach(() => {
  vi.useFakeTimers();
  let dice = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => { dice = (dice * 16_807) % 2_147_483_647; return dice / 2_147_483_647; });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

type Pose = Readonly<Record<string, string>>;
/** How every piece is now, by its name and by what of it changes. */
function look(): Pose {
  return Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-piece]')].flatMap((piece) => (['transform', 'opacity'] as const).map((what) => [`${piece.dataset['piece'] ?? ''} ${what}`, piece.style[what]])));
}
/** So many poses, one after another. */
const film = (poses: number): Pose[] => Array.from({ length: poses }, () => { vi.advanceTimersByTime(POSE); return look(); });
const atRest = (pose: Pose): boolean => Object.values(pose).every((value) => value === '');
const hide = (hidden: boolean): void => { vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden); document.dispatchEvent(new Event('visibilitychange')); };
/** The poses at which something begins to be seen. */
const starts = (seen: readonly Pose[], key: string): number[] => seen.flatMap((pose, n) => ((pose[key] ?? '') !== '' && (seen[n - 1]?.[key] ?? '') === '' ? [n] : []));
/** What only the habit moves, and moves first. */
const SIGN: Readonly<Record<FigureId, string>> = { racer: 'bob transform', union: 'hat transform', smuggler: 'lamp opacity', botanist: 'leaves transform', cartographer: 'bob transform', debtor: 'lock transform', kryll: 'feeler1 transform', motkaj: 'hat transform', odo_blanket: 'hat transform', wren: 'coat transform', brakkat: 'glow opacity' };

describe.each(everybody)('%s', (who) => {
  it('has a baked piece for everything that they do, and shows no piece twice', () => {
    const { container } = render(<Figure who={who} />), shown = [...container.querySelectorAll<HTMLElement>('i')].map((piece) => piece.dataset['piece'] ?? '');
    expect([...shown].sort()).toEqual(Object.keys(FIGURES[who].parts).sort());
    for (const piece of ['half', 'shut', 'left', 'right', ...HABITS[who].map((move) => move.piece)]) expect([...shown, 'bob']).toContain(piece);
  });
  it('is a light download', () => { expect(statSync(`design/art/figure-${who}.webp`).size).toBeLessThan(60_000); });
  it('changes on the clock and at no other time', () => {
    render(<Figure who={who} />);
    for (let n = 0; n < 300; n += 1) {
      const before = look();
      vi.advanceTimersByTime(POSE - 1);
      expect(look()).toEqual(before);
      vi.advanceTimersByTime(1);
    }
    expect(atRest(look())).toBe(false);
  });
  it('blinks by way of half, a pose each, at uneven times', () => {
    render(<Figure who={who} />);
    const seen = film(1800), shuts = starts(seen, 'shut opacity');
    for (const n of shuts) expect([-2, -1, 0, 1, 2].map((d) => [seen[n + d]?.['half opacity'], seen[n + d]?.['shut opacity']])).toEqual([['', ''], ['1', ''], ['1', '1'], ['1', ''], ['', '']]);
    expect(shuts.length).toBeGreaterThan(8);
    expect(new Set(shuts.slice(1).map((at, n) => at - (shuts[n] ?? 0))).size).toBeGreaterThan(shuts.length / 3);
  });
  it('shows a habit soon and then now and then, and never while they look aside or blink', () => {
    render(<Figure who={who} />);
    const [soonest, latest] = waitOf(who), seen = film(latest * 13), long = lengthOf(HABITS[who]), begins = starts(seen, SIGN[who]).filter((at, n, all) => n === 0 || at - (all[n - 1] ?? 0) > long);
    expect(begins[0]).toBeLessThan(20);
    expect(begins.length).toBeGreaterThan(11);
    for (const [n, at] of begins.entries()) {
      // It waits for a glance, which takes a second and a half at most.
      if (n > 0) { const wait = at - (begins[n - 1] ?? 0); expect(wait).toBeGreaterThanOrEqual(soonest); expect(wait).toBeLessThan(latest + 22); }
      const before = seen[at - 1] ?? {};
      expect(['left', 'right', 'half', 'shut'].filter((piece) => (before[`${piece} opacity`] ?? '') !== '')).toEqual([]);
      expect(['left', 'right', 'shut'].filter((piece) => (seen[at]?.[`${piece} opacity`] ?? '') !== '')).toEqual([]);
    }
  });
  it('never trembles: what turns back has been held', () => {
    render(<Figure who={who} />);
    const seen = film(1800);
    for (const key of Object.keys(seen[0] ?? {}).filter((name) => name.endsWith('transform') && !name.startsWith('sprout'))) {
      const scales = seen.some((pose) => (pose[key] ?? '').startsWith('scale'));
      const turns = seen.map((pose) => Number(/(-?[\d.]+)[^\d]*(?:, 1\)\)\))?$/.exec(pose[key] ?? '')?.[1] ?? (scales ? 1 : 0)));
      if (/^(nod|chest|neck|bob)/.test(key) && !(who === 'brakkat' && key.startsWith('bob'))) expect(new Set(turns).size).toBeGreaterThan(2);
      for (let n = 1; n < turns.length - 1; n += 1) { const [a = 0, b = 0, c = 0] = turns.slice(n - 1, n + 2); expect((b - a) * (c - b) < 0, `${key} at ${n}: ${a}, ${b}, ${c}`).toBe(false); }
    }
  });
});

it('keeps the habit to whoever is picked', () => {
  render(<Figure who="botanist" habit={false} />);
  const seen = film(720);
  expect(starts(seen, 'shut opacity').length).toBeGreaterThan(3);
  expect(starts(seen, 'sprout opacity')).toEqual([]);
});
it('stops at once, in the middle of a habit, for whoever asks for less movement, and goes on when they change their mind', async () => {
  const page = (calm: boolean) => <main className={calm ? 'calm' : 'lively'}><Figure who="union" /></main>, { rerender } = render(page(false));
  while (look()['hat transform'] === '') film(1);
  film(4);
  rerender(page(true));
  await Promise.resolve();
  // Before the clock moves again.
  expect(atRest(look())).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  expect(film(700).every(atRest)).toBe(true);
  rerender(page(false));
  await Promise.resolve();
  expect(vi.getTimerCount()).toBe(1);
  expect(film(60).every(atRest)).toBe(false);
});
it('stares and leans in when it has something to hide', () => {
  render(<Figure who="kryll" stares />);
  const seen = film(720);
  for (const piece of ['shut', 'half', 'left', 'right']) expect(starts(seen, `${piece} opacity`)).toEqual([]);
  expect(starts(seen, 'feeler1 transform')).toEqual([]);
  expect(starts(seen, 'lean transform').length).toBeGreaterThan(0);
});
it('moves the mouth of whoever talks, by way of half open, and only then', () => {
  const { rerender } = render(<Figure who="wren" />);
  expect(starts(film(300), 'say1 opacity')).toEqual([]);
  rerender(<Figure who="wren" talks />);
  const seen = film(300), opens = starts(seen, 'say2 opacity');
  expect(opens.length).toBeGreaterThan(15);
  for (const n of opens) expect([seen[n - 1]?.['say1 opacity'], seen[n]?.['say1 opacity']]).toEqual(['1', '1']);
});
it('has one clock for all, which stops while nobody can see it, and when they are gone', () => {
  const { unmount } = render(<><Figure who="debtor" /><Figure who="racer" /><Figure who="kryll" /></>);
  expect(vi.getTimerCount()).toBe(1);
  film(20);
  hide(true);
  expect(vi.getTimerCount()).toBe(0);
  hide(false);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
it('says the name until the picture is there', () => {
  const { container, queryByText } = render(<Figure who="racer" name="The racer" />), picture = container.querySelector('img');
  expect(queryByText('The racer')).not.toBeNull();
  if (picture !== null) fireEvent.error(picture);
  expect(queryByText('The racer')).not.toBeNull();
  if (picture !== null) fireEvent.load(picture);
  expect(queryByText('The racer')).toBeNull();
});
it('keeps the mouth shut while nobody talks', () => {
  const { container } = render(<Figure who="wren" />);
  expect([...container.querySelectorAll<HTMLElement>('i:not(.passing)')].map((piece) => piece.dataset['piece'])).toEqual(['body', 'coat', 'hand', 'head']);
});
it('lets Wren straighten his coat only rarely', () => {
  render(<Figure who="wren" />);
  const begins = starts(film(Math.round(180_000 / POSE)), SIGN.wren);
  expect(begins.length).toBeGreaterThan(3);
  // In poses: never twice within 15 seconds.
  for (const [n, at] of begins.entries()) if (n > 0) expect(at - (begins[n - 1] ?? 0)).toBeGreaterThan(15_000 / POSE);
});
it('has every head on its shoulders, and nothing of the chest baked into it', () => {
  for (const who of everybody) {
    const { frame: [, high], parts: { body, head } } = FIGURES[who];
    if (body === undefined || head === undefined) throw new Error(`${who} has no body or no head`);
    const chin = head[1] + head[3];
    expect(chin, who).toBeGreaterThan(body[1]);
    expect(chin, who).toBeLessThan(body[1] + body[3] - high / 10);
  }
});
it('has a face at rest without anything that passes', () => {
  for (const who of everybody) expect(Object.keys(FIGURES[who].parts).filter((piece) => !PASSING.has(piece))).toEqual(expect.arrayContaining(['body', 'head']));
});
