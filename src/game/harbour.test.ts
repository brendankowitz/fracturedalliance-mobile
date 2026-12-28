import { describe, expect, it } from 'vitest';
import { COMMAND_CELL } from './board';
import { DAY } from './content';
import { goalOf } from './goal';
import { friendsOf, harbour, harbourRock, heardFrom, shutBecause, type End } from './harbour';
import { barred } from './joining';
import { LINE_DAYS } from './line';
import { newGame } from './newGame';
import { newWarship } from './hulls';
import { strike } from './raid';
import { canGift, canSign } from './relations';
import { PLAIN } from './rules';
import { deadlineOf, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';
import type { Tale } from './tale';

const ALL: Tale = { kept: [1, 2, 3, 4], burned: [], vex: 'asked', elder: 'asked' }, NOBODY: Tale = { kept: [], burned: [1, 2, 3, 4], vex: 'stormed', elder: 'pushed' };
const begin = (tale: Tale = ALL): GameState => newGame('7', 4, { ...PLAIN, tale });
const types = (events: readonly GameEvent[]): string[] => events.map(({ type }) => type);
/** Our rock lies beside theirs, and nobody is over it. */
function atGate(tale: Tale = ALL): GameState {
  const state = begin(tale), there = harbourRock(state), [anvil] = state.belt.map;
  if (there === undefined || anvil === undefined) throw new Error('No harbour');
  Object.assign(anvil, { x: there.x + 8, y: there.y });
  expect(types(step(state))).toContain('atTheGate');
  return state;
}
function chosen(end: End, tale: Tale = ALL): GameState { const state = atGate(tale); apply(state, { type: 'playEvidence' }); apply(state, { type: 'chooseEnd', end }); return state; }

describe('the way there', () => {
  it('ends at the gate, and nobody can be late after that', () => {
    const state = begin();
    expect([state.harbour.phase, deadlineOf(state)]).toEqual(['away', 120]);
    expect(deadlineOf(atGate())).toBe(Infinity);
  });
  it('is not over while somebody fights over our heads', () => {
    const state = begin(), there = harbourRock(state), [anvil] = state.belt.map;
    Object.assign(anvil ?? {}, { x: there?.x, y: (there?.y ?? 0) + 8 });
    state.rocks[0].ships.push(newWarship(state, 'hollum', 'raider', { x: 400, y: 0, heading: Math.PI }));
    step(state);
    expect(state.harbour.phase).toBe('away');
  });
  it('is shared by everybody whom we asked, and by nobody else', () => {
    expect([friendsOf(begin()), friendsOf(begin(NOBODY)), friendsOf(begin({ ...ALL, vex: 'stormed' }))]).toEqual([['kryll', 'grund'], [], ['grund']]);
  });
});

describe('the gate', () => {
  it('hears more of us the more was kept, and never nothing at all', () => {
    const all = [NOBODY, { ...NOBODY, kept: [1] as const }, { ...NOBODY, elder: 'asked' as const }, ALL].map(heardFrom);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(all[0]).toBeGreaterThan(0);
    expect(all.at(-1)).toBeLessThan(1);
  });
  it('lets nobody choose before it has heard us', () => {
    const state = atGate();
    apply(state, { type: 'chooseEnd', end: 'force' });
    expect(state.harbour).toMatchObject({ phase: 'gate', end: null });
    expect(types(apply(state, { type: 'playEvidence' }))).toEqual(['evidencePlayed']);
    expect(types(apply(state, { type: 'playEvidence' }))).toEqual([]);
    expect(state.harbour.heard).toBe(heardFrom(ALL));
  });
  it('shuts the call only to whoever pushed both of them', () => {
    expect([shutBecause(atGate(), 'choice'), shutBecause(atGate({ ...NOBODY, vex: 'asked' }), 'choice'), shutBecause(atGate(NOBODY), 'force')]).toEqual([null, null, null]);
    expect(shutBecause(atGate(NOBODY), 'choice')).toMatch(/^We pushed/);
    expect(chosen('choice', NOBODY).harbour).toMatchObject({ phase: 'gate', end: null });
    expect([chosen('choice').harbour.phase, chosen('force').harbour.phase]).toEqual(['line', 'push']);
  });
});

describe('from the gate on', () => {
  it.each(['choice', 'force'] as const)('losing the command brings us back to the gate, and not to the first day: %s', (end) => {
    const state = chosen(end), [anvil] = state.rocks, { tick } = state;
    anvil.ships.push(newWarship(state, 'hollum', 'raider', { x: 400, y: 0, heading: Math.PI }));
    const events: GameEvent[] = [];
    for (let n = 0; n < 2; n += 1) strike(state, anvil, COMMAND_CELL, { x: 0, y: 0 }, events, { pierce: true });
    expect(types(events)).toContain('backAtTheGate');
    step(state);
    expect([state.result, state.tick - tick]).toEqual([null, 1]);
    expect(state.harbour).toMatchObject({ phase: 'gate', end: null, line: null, played: true, tries: 1, streets: ['lit', 'lit', 'lit', 'lit'] });
    expect([anvil.ships, anvil.buildings.find(({ kind }) => kind === 'command')]).toEqual([[], expect.objectContaining({ cell: COMMAND_CELL, hurt: true })]);
  });
  it('on the way there it still loses the contract', () => {
    const state = begin(), [anvil] = state.rocks;
    for (let n = 0; n < 2; n += 1) strike(state, anvil, COMMAND_CELL, { x: 0, y: 0 }, [], { pierce: true });
    expect(state.result).toBe('lost');
  });
  it('the contract is won only once everything after it has been said', () => {
    const state = chosen('choice'), seen: string[] = [];
    // Everybody is convinced. How that is done is played in line.test.ts.
    Object.assign(state.harbour.line ?? {}, { heard: 1 });
    for (let n = 0; n < LINE_DAYS * DAY && !state.harbour.settled; n += 1) { state.rocks[0].ships = []; seen.push(...types(step(state)).filter((type) => type === 'street' || type === 'harbourSettled')); }
    expect(seen).toEqual(['street', 'street', 'street', 'street', 'harbourSettled']);
    expect([state.result, goalOf(state).done]).toEqual([null, 0]);
    expect(types(apply(state, { type: 'closeStory' }))).toContain('won');
    expect(state.harbour).toMatchObject({ phase: 'over', end: 'choice' });
    // Said twice, by a scene that is opened again, it changes nothing.
    const once = JSON.parse(JSON.stringify(state)) as GameState;
    expect(apply(state, { type: 'closeStory' })).toEqual([]);
    harbour.apply(state, { type: 'closeStory' }, []);
    expect(state).toEqual(once);
  });
  it.each(['gate', 'line', 'push'] as const)('what is written down goes on just the same: %s', (phase) => {
    const live = phase === 'gate' ? atGate() : chosen(phase === 'line' ? 'choice' : 'force'), back = JSON.parse(JSON.stringify(live)) as GameState;
    expect(back.harbour.phase).toBe(phase);
    expect(harbour.slice?.whole(back.harbour)).toBe(true);
    for (let n = 0; n < 3 * DAY; n += 1) { step(live); step(back); }
    expect(back).toEqual(live);
  });
  it('nothing that is damaged is taken for whole', () => {
    const { harbour: now } = chosen('choice');
    for (const bad of [{ phase: 'home' }, { streets: ['lit'] }, { streets: ['lit', 'lit', 'lit', 'gone'] }, { line: {} }, { heard: 'much' }]) expect(harbour.slice?.whole({ ...now, ...bad }), JSON.stringify(bad)).toBe(false);
  });
});

describe('who comes along on the way', () => {
  /** Up to the moment that a raid of his is over us. */
  const raided = (tale: Tale): GameState => { const state = begin(tale); state.raid.coming.push({ who: 'hollum', rock: 0, ships: 2, volleys: 2, due: state.tick + 1 }); for (let n = 0; n < 20 * DAY && !step(state).some(({ type }) => type === 'raid'); n += 1); return state; };
  it('everybody we asked, in their own ships, and nobody else', () => {
    const colours = (tale: Tale): unknown[] => [...new Set(raided(tale).rocks[0].ships.filter(({ side }) => side === 'us').map((ship) => ship.colours))];
    expect(colours(ALL)).toEqual(expect.arrayContaining(['kryll', 'grund']));
    expect(colours(NOBODY)).toEqual(expect.not.arrayContaining(['kryll', 'grund']));
  });
  it('and what they send', () => {
    const given = (tale: Tale): number[] => { const state = begin(tale), { credits } = state, [{ stores }] = state.rocks, { ember } = stores; for (let n = 0; n < 4 * DAY; n += 1) step(state); return [state.credits - credits, stores.ember - ember]; };
    const [money = 0, fuel = 0] = given(ALL), [little = 0, none = 0] = given(NOBODY);
    expect(money).toBeGreaterThan(little + 300);
    expect(fuel).toBeGreaterThan(none);
  });
  it('he signs nothing, takes nothing, and nobody fires at the people in there', () => {
    const state = begin(), rock = harbourRock(state)?.id ?? -1;
    Object.assign(state.rocks[0].stores, { ember: 30 });
    state.relations.trust.hollum = 4;
    expect([canSign(state, 'hollum'), canGift(state, 'hollum', 'ember')]).toEqual([false, false]);
    expect(barred(state, rock)).toMatch(/people in there/);
  });
  it('he comes again and again', () => {
    const state = begin();
    for (let n = 0; n < 60 * DAY && state.result === null; n += 1) { state.rocks[0].ships = []; step(state); }
    expect(state.relations.raids.hollum.sent).toBeGreaterThanOrEqual(3);
  });
});
