import { beforeAll, describe, expect, it } from 'vitest';
import type { Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { harbourRock } from '@game/harbour';
import { carried, DARK, isOut, LAMPS, stepLine, WARNING, type LineState } from '@game/line';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { apply, step } from '@game/step';
import type { Line } from '@render/joining/Line';
import { Session } from '../Session';
import { loadTale, taleWords } from '../story/told';
import { lineView, MEANWHILE, press, saidNow } from './LineView';

beforeAll(loadTale);
/** As large as it is on the smallest phone. */
const SCALE = 1.2, place = (n: number): Point => { const { x, y } = LAMPS[n] ?? { x: 0, y: 0 }; return { x: x * SCALE, y: y * SCALE }; };
const scene = {
  place,
  nearest(at: Point, of: readonly number[], within: number): number | null {
    return of.map((n) => ({ n, off: Math.hypot(place(n).x - at.x, place(n).y - at.y) })).filter(({ off }) => off <= within).sort((a, b) => a.off - b.off)[0]?.n ?? null;
  },
} as unknown as Line;
function begun(): { session: Session; line: LineState } {
  const state = newGame('7', 4, { ...PLAIN, tale: { kept: [1, 2], burned: [3, 4], vex: 'asked', elder: 'asked' } }), there = harbourRock(state);
  Object.assign(state.belt.map[0] ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(state);
  apply(state, { type: 'playEvidence' });
  apply(state, { type: 'chooseEnd', end: 'choice' });
  const session = new Session(state, [], false), { line } = state.harbour;
  if (line === null) throw new Error('No call');
  return { session, line };
}
/** A finger that goes over these places, and is lifted at the last one. */
function draw(session: Session, ...over: readonly Point[]): void {
  const [from = { x: 0, y: 0 }] = over, to = over.at(-1) ?? from, held = lineView.grab?.(scene, from) ?? null;
  for (const at of over.slice(1)) lineView.drag?.(session, scene, { from, to: at, held, phase: 'move' });
  lineView.drag?.(session, scene, { from, to, held, phase: 'drop' });
}
const off = (n: number, x: number, y: number): Point => ({ x: place(n).x + x, y: place(n).y + y });

describe('drawing the call on', () => {
  it('goes from lamp to lamp under one finger, which need not be exact', () => {
    const { session, line } = begun();
    draw(session, off(0, 20, 12), off(1, -14, 12), off(4, 15, -10), off(6, 0, 14), off(9, 10, 10));
    expect(line.cord).toEqual([0, 1, 4, 6, 9]);
    expect(session.looks.line).toBeNull();
  });
  it('takes the lamp that it would reach when it is lifted on the way there', () => {
    const { session, line } = begun(), a = place(0), b = place(1);
    draw(session, a, { x: a.x + (b.x - a.x) * 0.65, y: a.y + (b.y - a.y) * 0.65 });
    expect(line.cord).toEqual([0, 1]);
  });
  it('a tap does it as well', () => {
    const { session, line } = begun();
    for (const n of [1, 4, 5, 8]) lineView.tap?.(session, scene, place(n));
    expect(line.cord).toEqual([0, 1, 4, 5, 8]);
  });
  it('goes round a lamp before it is put out, and nobody misses a word', () => {
    const { session, line } = begun();
    draw(session, ...[0, 1, 4, 6, 9, 12, 15].map(place));
    line.taught = true;
    line.threats = [{ lamp: 9, by: 'plug', left: WARNING, met: false }];
    draw(session, ...[6, 7, 10, 12].map(place));
    expect(line.cord).toEqual([0, 1, 4, 6, 7, 10, 12, 15]);
  });
  it('meets what is left above a cut, and has all of that again', () => {
    const { session, line } = begun();
    draw(session, ...[0, 1, 4, 6, 9, 12, 15].map(place));
    Object.assign(line, { taught: true, plug: 900, threats: [{ lamp: 9, by: 'plug', left: 1, met: false }] });
    stepLine(session.state, line, []);
    expect([carried(line), line.loose, line.dark[9]]).toEqual([[0, 1, 4, 6], [12, 15], DARK]);
    draw(session, ...[6, 7, 10, 12].map(place));
    expect([line.cord, line.loose]).toEqual([[0, 1, 4, 6, 7, 10, 12, 15], []]);
  });
  it('no whole line is broken by a finger that stops halfway', () => {
    const { session, line } = begun();
    draw(session, ...[0, 1, 4, 6, 9, 12, 15].map(place));
    draw(session, ...[4, 5].map(place));
    expect(line.cord).toEqual([0, 1, 4, 6, 9, 12, 15]);
  });
  it('sends a ferry to a dark lamp, and the call waits until it is there', () => {
    const { session, line } = begun();
    draw(session, ...[0, 1, 4, 6].map(place));
    line.dark[9] = DARK;
    draw(session, ...[6, 9, 12].map(place));
    expect([line.cord, carried(line)]).toEqual([[0, 1, 4, 6, 9, 12], [0, 1, 4, 6]]);
    for (let n = 0; n < 70; n += 1) step(session.state);
    expect(carried(line)).toEqual([0, 1, 4, 6, 9, 12]);
  });
});

describe('without a hand over the picture', () => {
  it('a thumb that comes down below the lamps draws on from the end of the line, and further than it goes itself', () => {
    const { session, line } = begun(), from = { x: place(0).x - 150, y: place(0).y + 20 }, way = (n: number): Point => ({ x: from.x + (place(n).x - place(0).x) / 1.5, y: from.y + (place(n).y - place(0).y) / 1.5 });
    draw(session, from, ...[1, 4, 6, 9].map(way));
    expect(line.cord).toEqual([0, 1, 4, 6, 9]);
    expect(session.looks.line).toBeNull();
  });
  it('and begins before a lamp that he is after, so that it goes round it', () => {
    const { session, line } = begun();
    draw(session, ...[0, 1, 4, 6, 9, 12, 15].map(place));
    Object.assign(line, { taught: true, threats: [{ lamp: 9, by: 'plug', left: WARNING, met: false }] });
    const from = { x: place(0).x - 150, y: place(0).y }, way = (n: number): Point => ({ x: from.x + (place(n).x - place(6).x) / 1.5, y: from.y + (place(n).y - place(6).y) / 1.5 });
    draw(session, from, ...[7, 10, 12].map(way));
    expect(line.cord).toEqual([0, 1, 4, 6, 7, 10, 12, 15]);
  });
  it('the arrows do the same', () => {
    const { session, line } = begun();
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp']) expect(press(session, key)).toBe(true);
    expect(line.cord).toHaveLength(5);
    draw(session, ...line.cord.map(place));
    const { cord } = line, third = cord[3] ?? 0;
    Object.assign(line, { taught: true, threats: [{ lamp: third, by: 'plug', left: WARNING, met: false }] });
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp']) press(session, key);
    expect(line.cord).not.toContain(third);
    expect(press(session, 'a')).toBe(false);
  });
});

describe('the first lesson with the arrows', () => {
  /** He is after the fourth lamp, and waits with his plug until nothing of ours hangs on it. */
  function lesson(): ReturnType<typeof begun> {
    const now = begun();
    draw(now.session, ...[0, 1, 4, 6, 9].map(place));
    now.line.threats = [{ lamp: 6, by: 'plug', left: WARNING, met: false }];
    return now;
  }
  it('lays the way round by itself as soon as it reaches as high as before', () => {
    const { session, line } = lesson();
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowUp']) press(session, key);
    expect(line.cord.slice(0, 3)).toEqual([0, 1, 4]);
    expect(line.cord).not.toContain(6);
    expect(session.looks.line).toBeNull();
    for (let n = 0; n <= WARNING; n += 1) step(session.state);
    expect(line.taught).toBe(true);
  });
  it('and lays with Enter what does not reach that high yet', () => {
    const { session, line } = lesson();
    line.cord = [0, 1, 4, 6, 9, 12];
    press(session, 'ArrowRight');
    expect(line.cord).toEqual([0, 1, 4, 6, 9, 12]);
    expect(press(session, 'Enter')).toBe(true);
    expect([line.cord.includes(6), session.looks.line]).toEqual([false, null]);
    expect(press(session, 'Enter')).toBe(false);
  });
});

it('everybody who has something to say meanwhile has one moment for it, and only if they are with us', () => {
  const { session, line } = begun(), all = taleWords().TALE_ENDINGS.choice.during.flatMap(({ voiced }) => voiced ?? []), seen = new Set<string>();
  const look = (): void => { const id = saidNow(session, line); if (id !== null) seen.add(id); };
  draw(session, ...[0, 1, 4, 6].map(place));
  for (let plug = 360; plug > 0; plug -= 30) { line.plug = plug; look(); }
  line.taught = true;
  for (let day = 0; day < 20; day += 0.25) { line.heard = day / 20; session.state.harbour.streets.fill('open', 0, Math.floor(day / 5)); look(); }
  line.quiet = 0;
  look();
  expect([...seen].sort()).toEqual([...all].sort());
  const { tale } = session.state;
  if (tale !== null) Object.assign(tale, { vex: 'stormed', elder: 'pushed' });
  line.quiet = null;
  for (const { open, id } of MEANWHILE.filter((each) => 'friend' in each)) { line.heard = open / 4; session.state.harbour.streets.fill('lit').fill('open', 0, open); expect(saidNow(session, line)).not.toBe(id); }
});

it('Wren says both his lines, one after the other, before he pulls his first plug', () => {
  const { session, line } = begun(), said: (string | null)[] = [];
  draw(session, ...[0, 1, 4, 6].map(place));
  while (line.threats.length === 0 && said.length < 600) { said.push(saidNow(session, line)); step(session.state); }
  expect(said.filter((id, n) => id !== null && id !== said[n - 1])).toEqual(['choice-cut', 'choice-which']);
  // Each of them has the time that its voice takes.
  for (const id of ['choice-cut', 'choice-which']) expect(said.filter((each) => each === id).length).toBeGreaterThan(4 * TICKS_PER_SECOND);
});

it('every lamp has room for a thumb on the smallest phone, and leads somewhere and back', () => {
  // 360 px wide, with 25 px on both sides, and 380 px of height between the panels.
  const xs = LAMPS.map(({ x }) => x), ys = LAMPS.map(({ y }) => y), scale = Math.min(310 / (Math.max(...xs) - Math.min(...xs)), 380 / (Math.max(...ys) - Math.min(...ys)));
  LAMPS.forEach((a, n) => {
    LAMPS.forEach((b, m) => { if (m > n) expect(Math.hypot(a.x - b.x, a.y - b.y) * scale, `${String(n)} and ${String(m)}`).toBeGreaterThanOrEqual(44); });
    for (const m of a.to) expect(LAMPS[m]?.to, `${String(n)} to ${String(m)}`).toContain(n);
  });
  expect(isOut(begun().line, 0)).toBe(true);
});
