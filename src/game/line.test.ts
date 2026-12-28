import { describe, expect, it } from 'vitest';
import { harbour, harbourRock } from './harbour';
import { BREATH, carried, DARK, FADES, isLine, isOut, laid, LAMPS, LINE_DAY, LINE_DAYS, QUIET, reach, SAILS, SILENCE, WARNING, type LineState } from './line';
import { newGame } from './newGame';
import { PLAIN } from './rules';
import type { GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import type { Tale } from './tale';

const ALL: Tale = { kept: [1, 2, 3, 4], burned: [], vex: 'asked', elder: 'asked' }, LEAST: Tale = { kept: [], burned: [1, 2, 3, 4], vex: 'asked', elder: 'pushed' };
function called(tale: Tale = ALL): { state: GameState; line: LineState } {
  const state = newGame('7', 4, { ...PLAIN, tale }), there = harbourRock(state);
  Object.assign(state.belt.map[0] ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(state);
  apply(state, { type: 'playEvidence' });
  apply(state, { type: 'chooseEnd', end: 'choice' });
  const { line } = state.harbour;
  if (line === null) throw new Error('No call');
  return { state, line };
}
const lay = (state: GameState, ...path: number[]): GameEvent[] => apply(state, { type: 'lay', path });
const wait = (state: GameState, ticks: number): GameEvent[] => Array.from({ length: ticks }, () => step(state)).flat();
const UP = [0, 1, 4, 6, 9, 12, 15] as const;
/** The whole way up, past the first lesson, with nobody at the plugs for now. */
function held(tale: Tale = ALL): ReturnType<typeof called> { const now = called(tale); lay(now.state, ...UP); Object.assign(now.line, { taught: true, plug: 1e6, raid: 1e6 }); return now; }

describe('the call', () => {
  it('goes from lamp to lamp, and nowhere else', () => {
    const { state, line } = called();
    lay(state, 0, 4);
    lay(state, 1, 4);
    expect(line.cord).toEqual([0]);
    lay(state, 0, 1, 4);
    expect(line.cord).toEqual([0, 1, 4]);
  });
  it('never joins two lamps that are not neighbours, whatever of it was still glowing', () => {
    const { state, line } = called(), joined = (): boolean => line.cord.every((n, i) => i === 0 || LAMPS[line.cord[i - 1] ?? 0]?.to.includes(n) === true);
    lay(state, 0, 1, 17, 7, 4, 5);
    lay(state, 1, 17, 4, 6);
    expect([line.cord, line.loose]).toEqual([[0, 1, 17, 4, 6], []]);
    lay(state, 0, 1, 4, 7);
    expect([line.cord, joined()]).toEqual([[0, 1, 4, 7], true]);
  });
  it('a day only counts while somebody hears it, and most while somebody new does', () => {
    const { state, line } = held(), from = line.heard;
    wait(state, LINE_DAY);
    expect(line.heard - from).toBeCloseTo(1 / LINE_DAYS);
    line.cord = [0, 1];
    const before = line.heard;
    wait(state, LINE_DAY);
    expect(line.heard).toBeLessThan(before);
  });
  it('no day goes by on the belt meanwhile, and nothing else can be done', () => {
    const { state } = held(), { tick, rocks: [{ alert }] } = state;
    apply(state, { type: 'alert', rock: 0 });
    wait(state, 200);
    expect([state.tick, state.rocks[0].alert]).toEqual([tick, alert]);
  });
  it('whoever believes us puts out more lamps, and so does what we kept', () => {
    const lamps = ({ line }: { line: LineState }): number => Array.from({ length: 30 }, (_, n) => n).filter((n) => isOut(line, n)).length;
    const most = called(), least = called(LEAST), before = lamps(least);
    expect(lamps(most)).toBeGreaterThan(before);
    least.line.heard = 0.5;
    expect(lamps(least)).toBe(before + 4);
  });
});

describe('the plugs', () => {
  it('he pulls none before somebody hears us, and the first one waits until we have gone round it', () => {
    const { state, line } = called();
    lay(state, 0, 1, 4);
    expect(wait(state, 600).filter(({ type }) => type === 'plugSeen')).toEqual([]);
    expect(lay(state, 4, 6, 9)).toContainEqual({ type: 'deckHears', deck: 2 });
    // He says two things first.
    expect(wait(state, BREATH - 1).filter(({ type }) => type === 'plugSeen')).toEqual([]);
    const seen = wait(state, 60).find((event) => event.type === 'plugSeen'), { heard } = line;
    if (seen?.type !== 'plugSeen') throw new Error('He has pulled nothing');
    wait(state, 1200);
    expect([line.threats.length, line.dark.every((left) => left === 0), line.taught]).toEqual([1, true, false]);
    expect(line.heard).toBeLessThan(heard + 0.01);
    line.cord = [0, 1, 17, 7, 9];
    wait(state, WARNING + 1);
    expect([line.taught, line.dark[seen.lamp] !== 0]).toEqual([true, true]);
  });
  it('the first of them cannot be put off by drawing the line anew', () => {
    const { state, line } = called();
    let seen = false;
    for (let n = 0; n < 4; n += 1) {
      lay(state, 0, 1, 4, 6, 9);
      seen ||= wait(state, BREATH / 2).some(({ type }) => type === 'plugSeen');
      if (seen) break;
      lay(state, 0, 2);
      expect(reach(line)).toBe(0);
      wait(state, 5);
    }
    expect(seen).toBe(true);
  });
  it('what is above a cut still glows, can be taken up again, and is gone after a day', () => {
    const { state, line } = held();
    line.threats = [{ lamp: 9, by: 'plug', left: 1, met: false }];
    step(state);
    expect([line.cord, line.loose, reach(line)]).toEqual([[0, 1, 4, 6], [12, 15], 1]);
    expect(laid(line, [6, 7, 10, 12])).toEqual({ cord: [0, 1, 4, 6, 7, 10, 12, 15], loose: [] });
    wait(state, FADES + 1);
    expect(line.loose).toEqual([]);
    wait(state, DARK);
    expect(line.dark[9]).toBe(0);
  });
  it('a ferry carries it over a dark lamp once it is there, and goes home when the lamp shines again', () => {
    const { state, line } = held();
    line.threats = [{ lamp: 9, by: 'plug', left: 1, met: false }];
    step(state);
    expect(lay(state, 6, 9, 12).map(({ type }) => type)).toContain('ferrySent');
    expect(reach(line)).toBe(1);
    wait(state, SAILS + 1);
    expect([reach(line), carried(line)]).toEqual([4, UP]);
    wait(state, DARK);
    expect([line.ferries.every(({ state: is }) => is === 'home'), reach(line)]).toEqual([true, 4]);
  });
  it('his ships send a ferry home, unless a friend was there first', () => {
    for (const met of [true, false]) {
      const { state, line } = held();
      line.dark[9] = DARK;
      Object.assign(line.ferries[0] ?? {}, { state: 'there', lamp: 9, left: 0 });
      line.threats = [{ lamp: 9, by: 'ships', left: 1, met }];
      expect(step(state).map(({ type }) => type)).toContain(met ? 'shipsMet' : 'ferryHit');
      expect(reach(line)).toBe(met ? 4 : 1);
    }
  });
});

describe('how it ends', () => {
  it('three days of silence bring us back to the gate, and cost nothing', () => {
    const { state, line } = held();
    line.cord = [0];
    const events = wait(state, SILENCE + 1).map(({ type }) => type);
    expect(events).toContain('backAtTheGate');
    expect(state.harbour).toMatchObject({ phase: 'gate', line: null, tries: 1 });
    expect(state.result).toBeNull();
  });
  it('the decks that have opened stay open, and the next call goes on from there', () => {
    const { state, line } = held();
    line.heard = 0.55;
    line.cord = [0];
    wait(state, SILENCE + 1);
    expect(state.harbour).toMatchObject({ phase: 'gate', cutOff: true, streets: ['open', 'open', 'lit', 'lit'] });
    apply(state, { type: 'chooseEnd', end: 'choice' });
    expect(state.harbour.line?.heard).toBe(0.5);
    lay(state, ...UP);
    expect(wait(state, 1).filter(({ type }) => type === 'street')).toEqual([]);
    Object.assign(state.harbour.line ?? {}, { taught: true, plug: 1e6, raid: 1e6, heard: 0.75 });
    wait(state, 1);
    expect(state.harbour.streets).toEqual(['open', 'open', 'open', 'lit']);
  });
  it('a street that has opened stays open, however long nobody hears us', () => {
    const { state, line } = held();
    line.heard = 0.26;
    line.cord = [0];
    wait(state, SILENCE - 1);
    expect([line.heard, state.harbour.streets[0]]).toEqual([0.25, 'open']);
  });
  it('once they all believe us he has a moment to himself, and then the last street opens', () => {
    const { state, line } = held();
    line.heard = 1;
    Object.assign(line.ferries[0] ?? {}, { state: 'there', lamp: line.cord[1] });
    line.dark[line.cord[1] ?? 0] = DARK;
    expect(wait(state, 4).map(({ type }) => type)).toEqual(['street', 'street', 'street', 'nobodyLeft']);
    expect(line.ferries.map(({ state: is }) => is)).toEqual(['home', 'home', 'home']);
    wait(state, QUIET - 1);
    expect([state.harbour.settled, state.harbour.streets]).toEqual([false, ['open', 'open', 'open', 'lit']]);
    wait(state, 1);
    expect(state.harbour).toMatchObject({ settled: true, streets: ['open', 'open', 'open', 'open'] });
  });
});

it('what is written down goes on just the same, in the middle of everything', () => {
  const { state, line } = held();
  Object.assign(line, { heard: 0.55, plug: 1, raid: 1 });
  wait(state, 100);
  const back = JSON.parse(JSON.stringify(state)) as GameState;
  expect(harbour.slice?.whole(back.harbour)).toBe(true);
  wait(state, 2000);
  wait(back, 2000);
  expect(back).toEqual(state);
});
it('nothing that is damaged is taken for whole', () => {
  const { line } = called();
  expect(isLine(line)).toBe(true);
  for (const bad of [{ cord: [] }, { cord: [0, 99] }, { dark: [0] }, { quiet: -1 }, { threats: [{}] }, { ferries: [{ state: 'lost', lamp: 0, left: 0 }] }]) expect(isLine({ ...line, ...bad }), JSON.stringify(bad)).toBe(false);
});
