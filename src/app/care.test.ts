/** The caretakers, from their warning to what they leave behind. */
import { describe, expect, it } from 'vitest';
import { readRun } from '@progress/check';
import { nextCall, NO_CHARTER } from './story';
import { broke } from './money';
import { crisisTells, crisisWatch } from './tells/crisis';
import { raidTells } from './tells/raid';
import { colonyTells } from './tells/colony';
import { areBehind, CARE, gluedNow, isFlagLate, talkers } from '@game/care';
import { digging, supply } from '@game/colony';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { crisisOf, isTruce } from '@game/crisis';
import { markOn } from '@game/glue';
import { newGame } from '@game/newGame';
import { MISSES, setupOf } from '@game/quick';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { newWarship } from '@game/hulls';

/** The first belt that has them, in which hauler 7 is about to leave. */
const SEED = Array.from({ length: 30 }, (_, n) => n).find((seed) => crisisOf(seed) === 'caretakers') ?? 0;
function belt(): GameState {
  const state = newGame('2', SEED, { ...setupOf(SEED), shape: 'ring', condition: null }, 'quick');
  state.quick.hauler = 7;
  return state;
}
/** Steps for as long as it is so, with nothing else to end the round. */
function during(state: GameState, going: (state: GameState) => boolean): GameState {
  for (let t = 0; going(state); t += 1) {
    if (t > 60 * DAY) throw new Error('It never ends');
    const { missed } = state.quick;
    step(state);
    if (state.crisis.over === null) state.quick.missed = Math.min(missed, MISSES - 1);
    state.finds.open = null;
  }
  return state;
}
const warned = (): GameState => during(belt(), ({ crisis: { now } }) => now === null);
/** A colony that runs, with so many people, on the day they come. */
function tidying(people: number, kinds: readonly Kind[] = [...Array<Kind>(6).fill('solar'), 'mine', 'mine', 'mine', 'vault', 'vault', 'vault', 'life', 'life', 'water', 'water', 'habitat', 'habitat']): GameState {
  const state = during(warned(), ({ tick, crisis: { due } }) => tick <= due), [anvil] = state.rocks, cells = Array.from({ length: 36 }, (_, cell) => cell).filter((cell) => cell !== 14);
  anvil.buildings = [newBuilding(state.nextId, 'command', 14, BUILD_TICKS), ...kinds.map((kind, n) => newBuilding(state.nextId + n + 1, kind, cells[n] ?? 0, BUILD_TICKS))];
  state.nextId += kinds.length + 1;
  anvil.people = people;
  state.crisis.marks = [];
  state.crisis.news = [];
  return state;
}
const mark = (state: GameState, kind: Kind, glued: boolean, nth = 0): number => {
  const b = state.rocks[0].buildings.filter((one) => one.kind === kind)[nth];
  if (b === undefined) throw new Error('No such building');
  state.crisis.marks.push({ id: b.id, glued, due: state.tick + DAY, left: 9 * DAY });
  return b.id;
};

describe('the caretakers', () => {
  it('keep to new rounds: one from before them has the crisis that its seed gave it then', () => {
    const save = (): { crisis?: Record<string, unknown> } => JSON.parse(JSON.stringify(belt())) as { crisis: Record<string, unknown> };
    const old = save(), older = save();
    for (const added of ['among', 'marks', 'first']) Reflect.deleteProperty(old.crisis ?? {}, added);
    delete older.crisis;
    for (const saved of [old, older]) {
      const state = readRun(saved);
      if (state === null) throw new Error('It is refused');
      expect(during(state, ({ crisis: { now } }) => now === null).crisis.now).toBe(crisisOf(SEED, 2));
    }
    expect(during(readRun(save()) ?? belt(), ({ crisis: { now } }) => now === null).crisis.now).toBe('caretakers');
  });
  it('end a red alert, and nobody raids us', () => {
    const state = belt();
    state.rocks[0].alert = true;
    during(state, ({ crisis: { now } }) => now === null);
    expect(state.rocks[0].alert).toBe(false);
    expect(isTruce(state)).toBe(true);
    apply(state, { type: 'giveAll' });
    expect(state.crisis.hard).toBe(false);
  });
  it('put up a flag a day before they glue anything, and what is glued stands still until somebody has talked it free', () => {
    const state = tidying(0), flagged = new Map<number, number>();
    during(state, () => {
      for (const { id, glued } of state.crisis.marks) {
        if (!flagged.has(id)) { expect(glued).toBe(false); flagged.set(id, state.tick); }
        if (glued) expect(state.tick - (flagged.get(id) ?? 0)).toBeGreaterThanOrEqual(DAY - 1);
      }
      return gluedNow(state) === 0 && state.crisis.over === null;
    });
    const stuck = state.rocks[0].buildings.find((b) => markOn(state, b) === 'glue');
    step(state);
    expect(stuck?.on).toBe(false);
    expect(readRun(JSON.parse(JSON.stringify(state)))).toEqual(state);
    state.rocks[0].people = 40;
    if (stuck !== undefined) apply(state, { type: 'sendTo', cell: stuck.cell });
    for (let t = 0; t < DAY; t += 1) step(state);
    expect(stuck === undefined ? 'glue' : markOn(state, stuck)).not.toBe('glue');
    step(state);
    expect(stuck?.on).toBe(true);
  });
  it('never touch the command centre, nor leave anyone without the air, the water or the bed they had', () => {
    // Too few beds must not be a reason to take the water, and the other way round.
    for (const [people, kinds] of [[4], [12], [20], [28], [28, [...Array<Kind>(9).fill('solar'), ...Array<Kind>(4).fill('life'), ...Array<Kind>(4).fill('water'), 'habitat']], [28, [...Array<Kind>(9).fill('solar'), ...Array<Kind>(4).fill('life'), 'water', ...Array<Kind>(4).fill('habitat')]]] as const) {
      const state = tidying(people, kinds), [anvil] = state.rocks;
      step(state);
      const had = supply(state, anvil);
      during(state, () => {
        anvil.people = people;
        // Nobody talks them out of anything.
        for (const one of state.crisis.marks) one.left = 99 * DAY;
        const now = supply(state, anvil);
        for (const need of ['air', 'water', 'housing'] as const) expect(now[need], need).toBeGreaterThanOrEqual(Math.min(people, had[need]));
        expect(anvil.buildings.filter((b) => b.kind === 'command').map((b) => markOn(state, b))).toEqual([null]);
        return state.crisis.over === null;
      });
    }
  });
  it('are talked to by whoever has no job, and by everybody once we go all out, when nobody digs', () => {
    const state = tidying(20), [anvil] = state.rocks;
    step(state);
    const { workersUsed } = supply(state, anvil);
    expect(workersUsed).toBeGreaterThan(0);
    expect(talkers(state)).toBe(20 - workersUsed + CARE.lent);
    apply(state, { type: 'giveAll' });
    expect(talkers(state)).toBe(20 + CARE.lent);
    expect(digging(state, anvil)).toBe(0);
  });
  it('are first asked about what the player tapped', () => {
    const state = tidying(20);
    mark(state, 'vault', false);
    const id = mark(state, 'mine', true), cell = state.rocks[0].buildings.find((b) => b.id === id)?.cell ?? 0;
    apply(state, { type: 'sendTo', cell });
    // On bare ground it says nothing.
    apply(state, { type: 'sendTo', cell: 35 });
    const left = (): number[] => state.crisis.marks.map((one) => one.left), [vault, mine] = left();
    step(state);
    expect(left()[0]).toBe(vault);
    expect(left()[1]).toBeLessThan(mine ?? 0);
  });
  it.each([[0, 'lost'], [60, 'held']] as const)('are held off by enough people: %i of them, and it is %s', (people, over) => {
    const state = tidying(people);
    during(state, () => { state.rocks[0].people = people; return state.crisis.over === null; });
    expect(state.crisis).toMatchObject({ over, marks: [] });
    if (over === 'lost') expect(state.rocks[0].buildings.filter(({ hurt }) => hurt)).toHaveLength(3);
    expect(state.result).toBeNull();
  });
  it('let nobody scrap or upgrade what they have glued, or what has a flag, until it is talked free', () => {
    const state = tidying(20, ['solar', 'solar', 'vault', 'popgun']), [anvil] = state.rocks, kinds = (): Kind[] => anvil.buildings.map(({ kind }) => kind);
    state.plans.owned = ['turret'];
    state.credits = 2000;
    const cellOf = (kind: Kind): number => anvil.buildings.find((b) => b.kind === kind)?.cell ?? -1, had = kinds();
    for (const glued of [true, false]) {
      state.crisis.marks = [];
      mark(state, 'vault', glued);
      mark(state, 'popgun', glued);
      apply(state, { type: 'scrap', rock: 0, cell: cellOf('vault') });
      apply(state, { type: 'upgrade', rock: 0, cell: cellOf('popgun') });
      expect(kinds()).toEqual(had);
      expect(state.credits).toBe(2000);
    }
    state.crisis.marks = [];
    apply(state, { type: 'scrap', rock: 0, cell: cellOf('vault') });
    apply(state, { type: 'upgrade', rock: 0, cell: cellOf('popgun') });
    expect(kinds()).toEqual(['command', 'solar', 'solar', 'turret']);
  });
  it('are counted in the header, and the advice says when to go all out and when to stop', () => {
    const state = tidying(4), [anvil] = state.rocks, urgent = (): string | null | undefined => crisisTells.urgent?.(state, anvil);
    expect(crisisWatch(state)).toMatchObject({ text: `Tidied 0 of ${CARE.most}`, near: false, part: 0 });
    expect(urgent()).toBeNull();
    for (let n = 0; n < 3; n += 1) mark(state, 'solar', false, n);
    expect(areBehind(state)).toBe(true);
    expect(urgent()).toContain('Tap All out!');
    apply(state, { type: 'giveAll' });
    expect(urgent()).toBeNull();
    state.crisis.marks = [];
    expect(urgent()).toContain('Tap All out again');
    for (let n = 0; n < 4; n += 1) mark(state, 'solar', true, n);
    expect(crisisWatch(state)).toMatchObject({ text: `Tidied 4 of ${CARE.most}`, near: true });
    apply(state, { type: 'giveAll' });
    // Nothing new is coming, so nobody is too slow.
    expect(urgent()).toBe('4 buildings are glued. Tap All out to talk them free!');
  });
  it('are not to be shot at, whoever may still be in the sky', () => {
    const state = tidying(20), [anvil] = state.rocks;
    anvil.buildings.push(newBuilding(state.nextId, 'popgun', 30, BUILD_TICKS));
    step(state);
    anvil.ships.push(newWarship(state, 'kryll', 'raider', { x: 0, y: -200, heading: 0 }));
    expect(raidTells.urgent?.(state, anvil)).not.toContain('Alert');
  });
  it('do not have us scrap anything while only All out keeps the mines still', () => {
    const state = tidying(20), [anvil] = state.rocks;
    anvil.site = { ...anvil.site, seams: anvil.site.seams.map(() => 'greyline') };
    state.credits = 0;
    step(state);
    apply(state, { type: 'giveAll' });
    expect(broke(state)).toBe('No credits left. Your mines dig again once All out ends.');
  });
  it('do not have us told to build what only has to be freed', () => {
    const state = tidying(10, ['solar', 'solar', 'life', 'water', ...Array<Kind>(12).fill('habitat')]), [anvil] = state.rocks;
    mark(state, 'solar', true);
    mark(state, 'solar', true, 1);
    step(state);
    expect(colonyTells.urgent?.(state, anvil)).toBe('Some buildings have no power. Tap the glued solar, and our people go there first.');
    state.crisis.marks = [];
    mark(state, 'life', true);
    step(state);
    expect(colonyTells.urgent?.(state, anvil)).toBe('Not enough air. Tap the glued life dome, and our people go there first.');
  });
  it('leave the only waterworks alone while a hired tank stands in for it', () => {
    const state = tidying(12, ['solar', 'solar', 'solar', 'life', 'water', 'habitat', 'habitat', 'vault']), [anvil] = state.rocks;
    step(state);
    anvil.tanks.water = state.tick + 9 * DAY;
    const { water } = supply(state, { ...anvil, tanks: { air: 0, water: 0 } });
    during(state, () => {
      anvil.people = 12;
      for (const one of state.crisis.marks) one.left = 99 * DAY;
      expect(supply(state, { ...anvil, tanks: { air: 0, water: 0 } }).water).toBeGreaterThanOrEqual(Math.min(12, water));
      return state.crisis.over === null;
    });
  });
  it('get ahead of us when the player sends everybody to a glued building first', () => {
    const state = tidying(12);
    step(state);
    state.crisis.marks = [];
    const id = mark(state, 'mine', true), flag = mark(state, 'vault', false), [glue, next] = state.crisis.marks, pace = talkers(state, false);
    if (glue === undefined || next === undefined) throw new Error('Nothing is marked');
    Object.assign(glue, { left: pace * DAY });
    Object.assign(next, { left: pace * DAY * 0.8, due: state.tick + DAY });
    expect(areBehind(state)).toBe(false);
    state.crisis.first = id;
    expect(areBehind(state)).toBe(true);
    state.crisis.first = flag;
    expect(areBehind(state)).toBe(false);
  });
  it('get ahead of us exactly when the game says so, to the tick', () => {
    // Work that does not divide evenly, so that each building costs a tick that is only partly used.
    for (const chosen of [false, true]) for (let spare = -3; spare <= 3; spare += 1) {
      const state = tidying(12);
      step(state);
      state.crisis.marks = [];
      const glue = mark(state, 'mine', true), flag = mark(state, 'vault', false);
      // Whoever worked in the mine has joined the others by then.
      step(state);
      const [first, second] = state.crisis.marks, pace = talkers(state, false), takes = (chosen ? 11 : 0) + 11;
      if (first === undefined || second === undefined) throw new Error('Nothing is marked');
      Object.assign(first, { left: pace * 10 + 1 });
      Object.assign(second, { left: pace * 10 + 1, due: state.tick + takes + spare });
      if (chosen) state.crisis.first = glue;
      const said = isFlagLate(state);
      let glued = false;
      while (state.crisis.marks.some(({ id }) => id === flag)) { if (step(state).some((event) => event.type === 'glued' && event.id === flag)) glued = true; if (glued) break; }
      expect(said, `${spare} ticks to spare`).toBe(glued);
      expect(said).toBe(spare <= 0);
    }
  });
  it('leave before the glue of their last flag comes', () => {
    const state = tidying(60);
    during(state, ({ tick, crisis: { due } }) => { state.rocks[0].people = 60; return tick < due + CARE.days * DAY - 1; });
    expect(state.crisis.over).toBeNull();
    state.crisis.marks = [];
    for (let n = 0; n < 5; n += 1) mark(state, 'solar', true, n);
    mark(state, 'vault', false);
    for (const one of state.crisis.marks) Object.assign(one, { left: 99 * DAY, due: one.glued ? 0 : state.crisis.due + CARE.days * DAY });
    while (state.crisis.over === null) step(state);
    expect(state.crisis.over).toBe('held');
  });
  it('are never taken for the recall', () => {
    for (const state of [during(belt(), ({ crisis: { now } }) => now === null), tidying(20)]) expect(crisisTells.calm?.(state, state.rocks[0])).toBeNull();
  });
  it('ring with each call once', () => {
    const state = belt(), rang: string[] = [];
    during(state, () => {
      const call = nextCall(state, [], NO_CHARTER);
      if (call?.id.startsWith('caretakers') === true) {
        rang.push(call.id);
        let last = call;
        for (let after = last.replies[0]?.after; after !== undefined; after = last.replies[0]?.after) last = after;
        for (const command of last.replies[0]?.then ?? []) apply(state, command);
      }
      state.quick.missed = 0;
      return !['caretakers-held', 'caretakers-lost'].includes(rang.at(-1) ?? '');
    });
    expect(rang).toEqual([...new Set(rang)]);
    expect(rang.slice(0, 3)).toEqual(['caretakers-warning', 'caretakers-truce', 'caretakers-arrival']);
  });
});
