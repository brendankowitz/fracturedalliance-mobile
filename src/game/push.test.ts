import { describe, expect, it } from 'vitest';
import { BUILD_TICKS, TICKS_PER_SECOND } from './content';
import { harbour, harbourRock } from './harbour';
import { newGame } from './newGame';
import { isPart } from './pieces';
import { coverOf, FERRIES, nearest, type Push } from './push';
import { PLAIN } from './rules';
import { colonyAt, newBuilding, type GameState } from './state';
import { apply, step } from './step';
import type { GameEvent } from './systems';

function begin(): GameState {
  const state = newGame('7', 4, { ...PLAIN, tale: { kept: [], burned: [], vex: 'asked', elder: 'asked' } }), there = harbourRock(state), [anvil] = state.belt.map;
  Object.assign(anvil ?? {}, { x: (there?.x ?? 0) + 8, y: there?.y });
  step(state);
  apply(state, { type: 'playEvidence' });
  apply(state, { type: 'chooseEnd', end: 'force' });
  return state;
}
const pushOf = ({ harbour: { push } }: GameState): Push => { if (push === undefined) throw new Error('Nothing is being pushed'); return push; };
/** Goes on for so many seconds, or until something is so. Nothing comes down on us meanwhile, unless it should. */
function wait(state: GameState, seconds: number, until: (push: Push) => boolean = () => false, fire = false): GameEvent[] {
  const events: GameEvent[] = [];
  for (let n = 0; n < seconds * TICKS_PER_SECOND; n += 1) {
    const { push } = state.harbour;
    if (push === undefined || until(push)) break;
    if (!fire) push.next = 9;
    events.push(...step(state));
  }
  return events;
}
const types = (events: readonly GameEvent[]): string[] => events.map(({ type }) => type);
function atFirstDeck(): GameState { const state = begin(); pushOf(state).gap = 0; wait(state, 1); expect(pushOf(state).phase).toBe('siren'); return state; }

describe('a deck', () => {
  it('hears the siren, leaves, goes dark, and is only then pushed in', () => {
    const state = atFirstDeck();
    // No pushing before the siren.
    apply(state, { type: 'drive', on: true });
    wait(state, 3);
    expect(pushOf(state)).toMatchObject({ phase: 'siren', worked: 0, hurried: 0 });
    expect(types(apply(state, { type: 'sound' }))).toEqual(['street']);
    expect(state.harbour.streets[0]).toBe('leaving');
    const left = wait(state, 30, ({ phase }) => phase === 'pushing');
    expect(types(left).filter((type) => type === 'ferryOut')).toHaveLength(FERRIES[0]);
    expect(state.harbour.streets).toEqual(['dark', 'lit', 'lit', 'lit']);
    apply(state, { type: 'drive', on: true });
    wait(state, 20, ({ phase }) => phase === 'siren');
    expect(pushOf(state)).toMatchObject({ deck: 1, worked: 0 });
  });
  it('is not touched while there is anybody in it, and pushing only makes them wait', () => {
    const patient = atFirstDeck(), hasty = atFirstDeck();
    for (const state of [patient, hasty]) { apply(state, { type: 'sound' }); wait(state, 1); }
    expect(types(apply(hasty, { type: 'drive', on: true }))).toEqual(['hurried']);
    wait(hasty, 2);
    expect(pushOf(hasty)).toMatchObject({ phase: 'clearing', inside: FERRIES[0], worked: 0, hurried: 1 });
    apply(hasty, { type: 'drive', on: false });
    const seconds = (state: GameState): number => { wait(state, 60, ({ phase }) => phase === 'pushing'); return pushOf(state).age; };
    expect(seconds(hasty)).toBeGreaterThan(seconds(patient) + 2);
  });
});

describe('what he throws at us', () => {
  const threatened = (): GameState => { const state = atFirstDeck(); pushOf(state).next = 0; step(state); return state; };
  it('is stopped where our guns are, and nowhere else', () => {
    const met = threatened(), missed = threatened(), lane = nearest(pushOf(met))?.lane ?? 0;
    apply(met, { type: 'swing', across: lane });
    apply(missed, { type: 'swing', across: lane > 0 ? lane - 0.8 : lane + 0.8 });
    const now = (state: GameState): unknown[] => wait(state, 8).filter((event) => event.type === 'threat').map((event) => event.now), { edge } = pushOf(met);
    expect([now(met), now(missed)]).toEqual([['stopped'], ['through']]);
    expect([pushOf(met).edge, pushOf(missed).edge]).toEqual([edge, edge - 1]);
  });
  it('is seen coming for more than three seconds', () => { expect(nearest(pushOf(threatened()))?.left).toBeGreaterThan(3); });
  it('is met more easily with turrets', () => {
    const state = begin(), bare = coverOf(state);
    state.rocks[0].buildings.push(newBuilding(state.nextId, 'turret', 3, BUILD_TICKS));
    expect(coverOf(state)).toBeGreaterThan(bare);
  });
  it('drives us back to the gate in the end, and we know better the next time', () => {
    const state = begin(), { edge } = pushOf(state);
    apply(state, { type: 'swing', across: 1 });
    wait(state, 400, undefined, true);
    expect(state.harbour).toMatchObject({ phase: 'gate', end: null, push: undefined, tries: 1 });
    expect(state.result).toBeNull();
    apply(state, { type: 'chooseEnd', end: 'force' });
    expect(pushOf(state).edge).toBe(edge + 2);
  });
});

it('makes one place of all of it, and no day goes by meanwhile', () => {
  const state = begin(), { tick } = state, rock = harbourRock(state)?.id ?? -1, push = pushOf(state);
  // Nothing else can be done meanwhile.
  expect(apply(state, { type: 'build', rock: 0, cell: 3, kind: 'solar' })).toEqual([]);
  Object.assign(push, { phase: 'pushing', deck: 3, worked: 0.99, on: true });
  wait(state, 9, ({ phase }) => phase === 'resting');
  expect([push.phase, state.tick]).toEqual(['resting', tick]);
  expect(types(apply(state, { type: 'stepOut' }))).toEqual(expect.arrayContaining(['joined', 'harbourSettled']));
  expect([isPart(state, 'hollum'), colonyAt(state, rock)?.owner, colonyAt(state, rock)?.people, state.harbour.settled, state.result]).toEqual([true, 'us', 0, true, null]);
  expect(types(apply(state, { type: 'closeStory' }))).toContain('won');
});

it('goes on from a save in the middle of it', () => {
  const state = atFirstDeck();
  apply(state, { type: 'sound' });
  wait(state, 4, undefined, true);
  const back = JSON.parse(JSON.stringify(state)) as GameState;
  expect(harbour.slice?.whole(back.harbour)).toBe(true);
  for (const each of [state, back]) wait(each, 9, undefined, true);
  expect(back).toEqual(state);
  for (const bad of [{ phase: 'home' }, { threats: [{}] }, { edge: -1 }]) expect(harbour.slice?.whole({ ...state.harbour, push: { ...pushOf(state), ...bad } })).toBe(false);
});
