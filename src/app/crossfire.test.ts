/** Contract 6 as the app plays it: the two calls, the choice, what is said along the way, and how it ends. */
import { describe, expect, it } from 'vitest';
import { ENGINE_CELLS } from '@game/board';
import { DAY } from '@game/content';
import { MOST_SHIPS } from '@game/fleet';
import { newGame } from '@game/newGame';
import { FIND, outOfReach } from '@game/goal';
import { PLAIN } from '@game/rules';
import { hauler } from '@game/trade';
import { newWarship } from '@game/hulls';
import { lieBeside } from '@game/move';
import { homeOf } from '@game/relations';
import { newBuilding, type GameState, type Rival } from '@game/state';
import { Session } from './Session';
import { advice } from './advice';
import { lastWord, nextCall, NO_CHARTER } from './story';
import { contract6 } from './story/contract-6';
import { CONTRACT_STORY } from '../story/contracts';
import { FINDS } from '../story/finds';

const HELLO = ['captain-marlow', 'captain-odo', 'captain-elder', 'captain-vex'];
const war = (): GameState => newGame('6', 3, PLAIN);
/** Answers calls with their first reply until one of them has this id. */
function until(session: Session, id: string): Session {
  for (let n = 0; n < 9 && session.call !== null && session.call.id !== id; n += 1) session.answer();
  if (session.call?.id !== id) throw new Error(`${id} never rang`);
  return session;
}
const chosen = (state: GameState, reply: number): Session => { const session = until(new Session(state, HELLO, false), '6-choose'); session.answer(session.call?.replies[reply]); return session; };
const on = (session: Session, days: number): void => { for (let n = 0; n < days * DAY; n += 1) { session.advance(1 / 30); if (session.call !== null) return; } };

describe('the choice', () => {
  it('rings after both have called, and says exactly what each side costs and lends', () => {
    const state = war(), session = new Session(state, HELLO, false), rung = [session.call?.id];
    session.answer(); rung.push(session.call?.id);
    session.answer(); rung.push(session.call?.id);
    expect(rung).toEqual(['6-elder', '6-odo', '6-choose']);
    const sure = session.call?.replies.map((reply) => reply.sure);
    expect(sure?.[0]).toContain('Trust with Odo goes from 2 to 1');
    expect(sure?.[0]).toContain('three slow, tough ships');
    expect(sure?.[1]).toContain('Trust with the Elder goes from 2 to 1');
    expect(sure?.[2]).toContain('no trust');
  });
  it.each([[0, 'grund', 'hollum'], [1, 'hollum', 'grund']] as const)('takes a side, and one point of trust from the other', (reply, ally, other) => {
    const { state } = chosen(war(), reply);
    expect(state.sides.ally).toBe(ally);
    expect([state.relations.trust[ally], state.relations.trust[other]]).toEqual([2, 1]);
  });
  it.each([['ships', 0, '6-ships-elder'], ['ships', 1, '6-ships-odo'], ['ships', 2, '6-ships-crew'], ['missiles', 0, '6-missiles-elder'], ['missiles', 1, '6-missiles-odo'], ['missiles', 2, '6-missiles-crew']] as const)('is followed by a call about the %s lent after reply %i', (loan, reply, id) => {
    const state = war();
    state.sides.loan = loan;
    const session = chosen(state, reply);
    on(session, 4);
    expect(session.call?.id).toBe(id);
  });
});

it('speaks of the lent silo for some days, but not to whoever wants peace', () => {
  const heard = (reply: number, day: number): string => {
    const state = war();
    state.sides.loan = 'missiles';
    const session = chosen(state, reply);
    on(session, 4);
    expect(state.sides.crated).toBe(true);
    state.tick = (day - 1) * DAY;
    return advice(state, state.rocks[0]);
  };
  expect(heard(0, 4)).toContain('The silo we were lent');
  expect(heard(1, 8)).toContain('The silo we were lent');
  expect(heard(0, 9)).not.toContain('silo');
  expect(heard(2, 4)).not.toContain('silo');
});

describe('the warnings before our own command falls', () => {
  it('ring when ships are coming and no turret works, also with Late Fee at home, but not beside a turret that works', () => {
    const rings = (armed: boolean): boolean | undefined => {
      const { state } = chosen(war(), 1), [anvil] = state.rocks;
      if (armed) anvil.buildings.push(newBuilding(900, 'turret', 3, DAY));
      state.raid.coming.push({ who: 'grund', rock: 0, ships: 1, volleys: 1, due: state.tick + 6 * DAY });
      return contract6.when['6-bare']?.(state, NO_CHARTER);
    };
    expect([rings(false), rings(true)]).toEqual([true, false]);
  });
  it('say nothing of the kind while a warship of ours is at home, ready to fly', () => {
    const { state } = chosen(war(), 1);
    state.raid.coming.push({ who: 'grund', rock: 0, ships: 1, volleys: 1, due: state.tick + 6 * DAY });
    state.fleet.ships = [{ id: 901, name: 'Early', hull: 'fighter', parts: [], whole: 1, at: 0, ready: 0, stays: false, flown: false }];
    expect(contract6.when['6-bare']?.(state, NO_CHARTER)).toBe(false);
    state.fleet.ships = state.fleet.ships.map((craft) => ({ ...craft, ready: state.tick + 9 * DAY }));
    expect(contract6.when['6-bare']?.(state, NO_CHARTER)).toBe(true);
  });
  it('ring when the command is damaged, and stay under the rock until it is repaired', () => {
    const { state } = chosen(war(), 1), [anvil] = state.rocks, command = anvil.buildings.find(({ kind }) => kind === 'command');
    if (command === undefined) throw new Error('No command');
    expect(contract6.when['6-hurt']?.(state, NO_CHARTER)).toBe(false);
    command.hurt = true;
    expect(contract6.when['6-hurt']?.(state, NO_CHARTER)).toBe(true);
    expect(advice(state, anvil)).toContain('One more hit and we lose');
    command.hurt = false;
    expect(advice(state, anvil)).not.toContain('One more hit');
  });
});

describe('the end', () => {
  it('is told by whoever lost it, or by whoever won it over us', () => {
    const { state } = chosen(war(), 0);
    expect(lastWord(state, 'command').who).toBe('odo');
    state.relations.broken = ['hollum'];
    expect(lastWord(state, 'won').who).toBe('odo');
    const other = chosen(war(), 1).state;
    other.relations.broken = ['grund'];
    expect(lastWord(other, 'won').who).toBe('elder');
    const peace = chosen(war(), 2).state;
    expect([lastWord(peace, 'won').who, lastWord(peace, 'command').who, lastWord(peace, 'late').who]).toEqual(['crew', 'elder', 'marlow']);
    expect(lastWord(newGame('5b', 3, PLAIN), 'won')).toBeDefined();
  });
});

it('gives the last word to whoever brought our command down, also when we took no side', () => {
  const { state } = chosen(war(), 2);
  for (const [side, who] of [['hollum', 'odo'], ['grund', 'elder']] as const) {
    state.rocks[0].ships = [newWarship(state, side, 'raider', { x: 0, y: 0, heading: 0 })];
    expect(lastWord(state, 'command').who).toBe(who);
  }
});
it('promises more trust after supper only from whoever would give it', () => {
  const said = (grudge: Partial<Record<Rival, number>>): string => {
    const { state } = chosen(war(), 2);
    Object.assign(state.relations.grudge, grudge);
    state.tick = 60 * DAY;
    const { opening, mid } = CONTRACT_STORY['6'];
    return nextCall(state, [...HELLO, ...[...opening, ...mid].map(({ id }) => id).filter((id) => id !== '6-supper')], NO_CHARTER)?.replies[0]?.likely ?? '';
  };
  expect(said({})).toContain('Odo and the Elder both trust us more.');
  expect(said({ hollum: 1 })).toContain('Only the Elder trusts us more.');
  expect(said({ hollum: 1, grund: 1 })).toContain('Neither trusts us more');
});

it('says once that a ship we were lent has no berth, and then goes back to its usual advice', () => {
  const session = chosen(war(), 0), { state } = session, said = new Set<string>();
  state.sides.loan = 'ships';
  while (state.fleet.ships.length < MOST_SHIPS) state.fleet.ships.push({ id: 900 + state.fleet.ships.length, name: 'Spare', hull: 'scout', parts: ['gun'], whole: 1, at: 0, ready: 0, stays: false, flown: false });
  session.watch(() => { said.add(session.note); });
  on(session, 2.5);
  expect(state.sides.waits.ships.length).toBeGreaterThan(0);
  expect([...said].filter((note) => note.includes('berth'))).toHaveLength(1);
  const waiting = advice(state, state.rocks[0]);
  state.sides.waits.ships = [];
  expect(waiting).toBe(advice(state, state.rocks[0]));
});

describe('a contract that cannot be won any more', () => {
  const late = (day: number, reply = 0): Session => { const session = chosen(war(), reply); session.state.tick = (day - 1) * DAY; session.state.fleet.ships = []; return session; };
  it('says so, waits, and says it once', () => {
    expect(outOfReach(late(100).state)).toBeNull();
    const session = late(149);
    for (let n = 0; n < DAY && session.hopeless === null; n += 1) { session.advance(1 / 30); while (session.call !== null) session.answer(); }
    expect(session.hopeless).toContain('Nothing of ours can break a command');
    expect(session.stopped).toBe(true);
    session.playOn();
    expect([session.hopeless, session.stopped]).toEqual([null, false]);
    on(session, 1.5);
    expect(session.hopeless).toBeNull();
  });
  it('shows the sheet in the moment it stops, because nothing is drawn after that', () => {
    const session = late(149);
    let shown = false;
    session.watch(() => { shown = session.hopeless !== null; });
    for (let n = 0; n < DAY && session.hopeless === null; n += 1) { session.advance(1 / 30); while (session.call !== null) session.answer(); }
    expect([session.hopeless !== null, shown]).toEqual([true, true]);
  });
  it('is not given up on while finds could still win both over', () => {
    const { state } = late(149), far = state.belt.map.filter(({ id, owner }) => id !== 0 && owner === null);
    state.belt.map.forEach((rock) => { rock.find = false; });
    expect(outOfReach(state)).not.toBeNull();
    // Four glasses at one table, and one more find on its way.
    Object.assign(state.relations.trust, { hollum: 3, grund: 3 });
    state.finds.open = { id: 'vault-open', rock: 3 };
    expect(outOfReach(state)).toBeNull();
    Object.assign(state.relations.trust, { hollum: 3, grund: 1 });
    expect(outOfReach(state)).not.toBeNull();
    state.finds.coming = [{ id: 'pool', rock: 3, due: state.tick + DAY }];
    expect(outOfReach(state)).toBeNull();
    // One that only turns up after the end is of no use. One that a scout can reach by then is.
    state.finds.coming = [{ id: 'pool', rock: 3, due: state.tick + 3 * DAY }];
    expect(outOfReach(state)).not.toBeNull();
    const [near] = far;
    if (near === undefined) throw new Error('Nowhere to look');
    lieBeside(state, near.id);
    near.find = true;
    expect(outOfReach(state)).toBeNull();
  });
  it('knows how far a scout gets in two days, also with a captain who is faster', () => {
    const { state } = late(149), [anvil] = state.belt.map, rock = state.belt.map.find(({ id, owner }) => id !== 0 && owner === null);
    if (anvil === undefined || rock === undefined) throw new Error('Nowhere to look');
    Object.assign(state.relations.trust, { hollum: 3, grund: 3 });
    state.belt.map.forEach((each) => { each.find = false; });
    // Scouts fly 14 steps a day, and those of the racer 17 and a half.
    Object.assign(rock, { find: true, x: anvil.x, y: anvil.y + (anvil.y > 70 ? -32 : 32) });
    expect(outOfReach(state)).not.toBeNull();
    state.rules = { ...state.rules, shipSpeed: 1.25 };
    expect(outOfReach(state)).toBeNull();
  });
  it('knows the most that one find can do for the two of them', () => {
    const gains = FINDS.flatMap(({ choices }) => choices.map(({ effects }) => effects.reduce((sum, effect) => sum + ('trust' in effect && effect.trust.who !== 'kryll' ? effect.trust.n : 0), 0)));
    expect(Math.max(...gains)).toBe(FIND);
  });
  it('is asked about once in a contract, also when the game was put away in between', () => {
    const session = late(149);
    for (let n = 0; n < DAY && session.hopeless === null; n += 1) { session.advance(1 / 30); while (session.call !== null) session.answer(); }
    expect(session.hopeless).not.toBeNull();
    session.playOn();
    expect(new Session(session.state, session.heard, false).hopeless).toBeNull();
    expect(new Session(session.state, HELLO, false).hopeless).not.toBeNull();
  });
  const foe = (state: GameState): number => homeOf(state, 'hollum')?.rock ?? -1;
  it('is not given up on while a fleet of ours is on its way', () => {
    const { state } = late(149);
    state.belt.journeys.push({ id: 990, kind: 'fleet', side: 'us', from: 0, to: foe(state), left: state.tick, due: state.tick + DAY, load: { hulls: ['fighter'], ships: [991] } });
    expect(outOfReach(state)).toBeNull();
  });
  it('is not given up on while an empty silo can still be loaded', () => {
    const { state } = late(149), [anvil] = state.rocks;
    anvil.buildings.push(newBuilding(900, 'silo', 3, DAY), newBuilding(901, 'silo', 5, DAY));
    expect(outOfReach(state)).toBeNull();
    state.tick = Math.round(148.5 * DAY);
    expect(outOfReach(state)).not.toBeNull();
  });
  it('is not given up on while the rock could still be flown into them, though the hauler is here now', () => {
    const { state } = late(149), [anvil] = state.rocks;
    anvil.buildings.push(newBuilding(900, 'engine', ENGINE_CELLS[0] ?? 0, DAY));
    lieBeside(state, foe(state));
    state.rules = { ...state.rules, haulerStays: state.rules.haulerEvery };
    expect(hauler(state).docked).toBe(true);
    expect(outOfReach(state)).toBeNull();
  });
  it('is not given up on beside them without an engine, while there is still a day to build one', () => {
    const { state } = late(149);
    lieBeside(state, foe(state));
    expect(outOfReach(state)).toBeNull();
    state.tick = Math.round(149.2 * DAY);
    expect(outOfReach(state)).not.toBeNull();
  });
  it('is not given up on while a gift could still settle it, from 5 and 3', () => {
    const { state } = late(150);
    Object.assign(state.relations.trust, { hollum: 5, grund: 3 });
    expect(outOfReach(state)).toBeNull();
  });
  it('is not given up on while missiles are ready, or while both are nearly won over', () => {
    const armed = late(149).state;
    armed.barrage.stock.blast = 4;
    expect(outOfReach(armed)).toBeNull();
    const near = late(149, 0).state;
    Object.assign(near.relations.trust, { hollum: 4, grund: 4 });
    expect(outOfReach(near)).toBeNull();
    near.relations.trust.grund = 1;
    expect(outOfReach(near)).not.toBeNull();
  });
  it('knows when no barrage can land in time any more, in contract 5b', () => {
    const at = (day: number): GameState => { const state = newGame('5b', 3, PLAIN); state.tick = Math.round((day - 1) * DAY); state.barrage.sent = 4; return state; };
    expect(outOfReach(at(145))).toBeNull();
    // Two and a half days are enough for missiles, but not for a silo and missiles.
    expect(outOfReach(at(148.6))).toContain('silo');
    const armed = at(148.6), free = armed.rocks[0].site.seams.findIndex((_, cell) => !armed.rocks[0].buildings.some((b) => b.cell === cell));
    armed.rocks[0].buildings.push(newBuilding(900, 'silo', free));
    expect(outOfReach(armed)).toBeNull();
    armed.tick = Math.round(148.5 * DAY);
    expect(outOfReach(armed)).toContain('days to land');
    armed.barrage.salvos.push({ id: 1, side: 'us', rock: armed.barrage.annex ?? 0, size: 6, left: 6, down: 0, soaked: 0, flat: [], hurt: [] });
    expect(outOfReach(armed)).toBeNull();
  });
  it('has no opinion on any other contract, nor on the open belt', () => {
    for (const id of ['1', '2', '3a', '3b', '4', '5a', '5b'] as const) { const state = newGame(id, 3, PLAIN); state.tick = 90 * DAY; expect(outOfReach(state)).toBeNull(); }
  });
});
