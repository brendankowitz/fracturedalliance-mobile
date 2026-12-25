/** The recall, from its warning to what it leaves behind. */
import { describe, expect, it } from 'vitest';
import { readRun } from '@progress/check';
import { nextCall, NO_CHARTER } from './story';
import { crisisTells } from './tells/crisis';
import { touches } from '@game/board';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { AMONG_BEFORE, crisisOf, isTruce, RECALL } from '@game/crisis';
import { newGame } from '@game/newGame';
import { askOf, MISSES, setupOf } from '@game/quick';
import type { ShapeId } from '@game/shapes';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { hauler } from '@game/trade';
import type { GameEvent } from '@game/systems';
import { shootsShips } from '@game/turrets';

/** The first belt that has the recall. */
const SEED = Array.from({ length: 20 }, (_, n) => n).find((seed) => crisisOf(seed) === 'recall') ?? 0;
/** A belt in which hauler `n` is about to leave. */
function belt(n = 7, shape: ShapeId = 'ring', seed = SEED): GameState {
  const state = newGame('2', seed, { ...setupOf(seed), shape, condition: null }, 'quick');
  state.quick.hauler = n;
  return state;
}
/** Runs until something happens, answering every call. */
function until(state: GameState, type: GameEvent['type'], most = 60 * DAY): GameEvent[] {
  for (let t = 0; t < most; t += 1) {
    const events = step(state);
    if (events.some((event) => event.type === type)) return events;
    state.quick.missed = Math.min(state.quick.missed, MISSES - 2);
    apply(state, { type: 'gift', choice: 0 });
  }
  throw new Error(`No ${type}`);
}
function stand(state: GameState, kind: Kind, cells: readonly number[]): void {
  for (const cell of cells) { state.rocks[0].buildings = state.rocks[0].buildings.filter((b) => b.cell !== cell); state.rocks[0].buildings.push({ ...newBuilding(state.nextId, kind, cell, BUILD_TICKS), on: true }); state.nextId += 1; }
}
const RING = Array.from({ length: 36 }, (_, cell) => cell).filter((cell) => touches(cell, 14));
/** With the closing ship over us. */
function closing(missed = 0): GameState {
  const state = belt();
  until(state, 'crisisWarned');
  while (state.crisis.closer === null) step(state);
  state.quick.missed = missed;
  return state;
}
const closer = (state: GameState): GameState['rocks'][0]['ships'][number] | undefined => state.rocks[0].ships.find(({ id }) => id === state.crisis.closer);

describe('the recall', () => {
  it('is announced when hauler 7 leaves, 5 on the long drift, and comes before hauler 9 has left, or 7', () => {
    for (const [shape, n] of [['ring', 7], ['drift', 5]] as const) {
      const state = belt(n, shape);
      until(state, 'crisisWarned');
      expect(state.quick.hauler).toBe(n + 1);
      expect((state.crisis.due - state.tick) / DAY).toBe(state.rules.haulerEvery + 3.5);
      until(state, 'waveCame');
      expect(state.quick.hauler).toBe(n + 2);
    }
    const early = belt(6);
    until(early, 'undocked');
    expect(early.crisis.now).toBeNull();
  });
  it('stops the raids and the demands from the warning on', () => {
    const state = belt();
    state.raid.coming.push({ who: 'hollum', rock: 0, ships: 3, volleys: 2, due: state.tick + 30 * DAY });
    until(state, 'crisisWarned');
    while (state.crisis.waves === 0) {
      expect(state.raid.coming).toEqual([]);
      expect(state.quick.call).toBeNull();
      step(state);
    }
  });
  it('comes in three waves, with a friend on our side, and the closing ship in the last', () => {
    const state = belt();
    until(state, 'crisisWarned');
    RECALL.escorts.forEach((escorts, n) => {
      const seen = new Set(state.rocks[0].ships.map(({ id }) => id));
      until(state, 'waveCame');
      const came = state.rocks[0].ships.filter(({ id, side }) => side === 'helion' && !seen.has(id));
      expect(came).toHaveLength(escorts + (n === 2 ? 1 : 0));
      expect(state.rocks[0].ships.some(({ side, flagship }) => side === 'us' && !flagship)).toBe(true);
    });
    expect(closer(state)?.hp).toBe(RECALL.closer.hp);
  });
  it.each([[2, 1, 0], [0, 0, 1]])('held after %i misses, leaves %i, and adds %i to the haulers filled', (missed, left, more) => {
    const state = closing(missed), ship = closer(state), { filled } = state.quick;
    if (ship !== undefined) { ship.hp = 0.5; ship.x = 0; ship.y = 0; }
    stand(state, 'turret', RING);
    for (let t = 0; state.crisis.over === null && t < 5 * DAY; t += 1) step(state);
    expect(state.crisis).toMatchObject({ over: 'held', closer: null });
    expect(state.quick.missed).toBe(left);
    expect(state.quick.filled - filled).toBe(more);
    expect(isTruce(state)).toBe(true);
    // The next two haulers ask for a third less, and the one that is here for what it has said.
    const plain = { ...state, crisis: { ...state.crisis, owed: 0 } }, first = state.quick.hauler + (hauler(state).docked ? 1 : 0);
    for (const n of [first - 1, first + 2]) expect(askOf(state, n)).toEqual(askOf(plain, n));
    for (const n of [first, first + 1]) expect(Math.abs(askOf(state, n).crates - (askOf(plain, n).crates * 2) / 3)).toBeLessThan(1);
    expect(state.rocks[0].ships.filter(({ side }) => side === 'helion').every(({ mode }) => mode === 'leave')).toBe(true);
  });
  it.each([[0, 1], [1, 2], [2, 2]])('lost after %i misses, leaves %i, and never ends the round', (missed, left) => {
    const state = closing(missed);
    state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind === 'command' || kind === 'mine');
    for (let t = 0; state.crisis.over === null && t < 60 * DAY; t += 1) { state.quick.full = true; step(state); state.quick.missed = missed; }
    expect(state.crisis.over).toBe('lost');
    step(state);
    expect(state.result).toBeNull();
    expect(isTruce(state)).toBe(false);
    expect(state.rocks[0].buildings.some(({ kind, hurt }) => kind === 'command' && !hurt)).toBe(true);
    // The count is put back above on the tick that ends it, so look at what it says it did.
    expect(state.crisis.lamp).toBe(left > missed);
  });
  it('has the closing ship fly over for two days, also when only the command centre is left', () => {
    const state = closing(), { tick } = state;
    let nearest = -Infinity;
    for (let t = 0; state.crisis.over === null && t < 60 * DAY; t += 1) {
      state.rocks[0].buildings = state.rocks[0].buildings.filter(({ kind }) => kind === 'command');
      step(state);
      nearest = Math.max(nearest, closer(state)?.y ?? -Infinity);
    }
    expect(state.crisis.over).toBe('lost');
    expect((state.tick - tick) / DAY).toBeGreaterThan(2);
    expect(nearest).toBeGreaterThan(-60);
  });
  it('rings with what it means, each call once, and is read back whole from a save', () => {
    const state = belt(), rang: string[] = [];
    until(state, 'crisisWarned');
    for (let t = 0; t < 40 * DAY && !['held', 'lost'].includes(rang.at(-1)?.split('-')[1] ?? ''); t += 1) {
      const call = nextCall(state, [], NO_CHARTER);
      if (call?.id.startsWith('recall') === true) {
        rang.push(call.id);
        let last = call;
        for (let after = last.replies[0]?.after; after !== undefined; after = last.replies[0]?.after) last = after;
        for (const command of last.replies[0]?.then ?? []) apply(state, command);
        expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
      }
      step(state);
      state.quick.missed = 0;
      state.finds.open = null;
    }
    expect(rang.slice(0, 4)).toEqual(['recall-warning', 'recall-truce', 'recall-arrival', 'recall-middle']);
    expect(rang).toHaveLength(5);
  });
  it('asks for a turret when there is none that runs, then for a red alert for as long as they are here', () => {
    const state = closing(), [anvil] = state.rocks, urgent = (): string | null | undefined => crisisTells.urgent?.(state, anvil), plain = (): string | undefined => { state.crisis.news = ['middle']; return nextCall(state, [], NO_CHARTER)?.plain; };
    state.finds.open = null;
    anvil.buildings = anvil.buildings.filter((b) => !shootsShips(b));
    expect(urgent()).toContain('no turret');
    stand(state, 'turret', RING.slice(0, 1));
    for (const b of anvil.buildings.filter(shootsShips)) b.on = false;
    expect(urgent()).toContain('No turret runs');
    stand(state, 'turret', RING.slice(0, 1));
    expect(urgent()).toContain('Tap Alert!');
    expect(plain()).toContain('Tap Alert');
    apply(state, { type: 'alert', rock: 0 });
    expect(urgent()).toBeNull();
    expect(plain()).toContain('Keep the red alert on');
  });
  it('is not in a save from before it, and that save loads', () => {
    const saved = JSON.parse(JSON.stringify(belt())) as Record<string, unknown>;
    saved['crisis'] = { now: null };
    expect(readRun(saved)?.crisis).toEqual({ ...belt().crisis, among: AMONG_BEFORE });
  });
});
