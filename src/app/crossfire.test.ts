/** Contract 6 as the app plays it: the two calls, the choice, what is said along the way, and how it ends. */
import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { outOfReach } from '@game/goal';
import { PLAIN } from '@game/rules';
import { newBuilding, type GameState } from '@game/state';
import { Session } from './Session';
import { advice } from './advice';
import { lastWord, NO_CHARTER } from './story';
import { contract6 } from './story/contract-6';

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

describe('the warnings before our own command falls', () => {
  it('ring when ships are coming and nothing here can shoot, but not beside a turret that works', () => {
    const rings = (armed: boolean): boolean | undefined => {
      const { state } = chosen(war(), 1), [anvil] = state.rocks;
      if (armed) anvil.buildings.push(newBuilding(900, 'turret', 3, DAY));
      state.raid.coming.push({ who: 'grund', rock: 0, ships: 1, volleys: 1, due: state.tick + 6 * DAY });
      return contract6.when['6-bare']?.(state, NO_CHARTER);
    };
    expect([rings(false), rings(true)]).toEqual([true, false]);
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

describe('a contract that cannot be won any more', () => {
  const late = (day: number, reply = 0): Session => { const session = chosen(war(), reply); session.state.tick = (day - 1) * DAY; session.state.fleet.ships = []; return session; };
  it('says so, waits, and says it once', () => {
    expect(outOfReach(late(100).state)).toBeNull();
    const session = late(146);
    for (let n = 0; n < DAY && session.hopeless === null; n += 1) { session.advance(1 / 30); while (session.call !== null) session.answer(); }
    expect(session.hopeless).toContain('Nothing of ours can break a command');
    expect(session.stopped).toBe(true);
    session.playOn();
    expect([session.hopeless, session.stopped]).toEqual([null, false]);
    on(session, 1.5);
    expect(session.hopeless).toBeNull();
  });
  it('is not given up on while missiles are ready, or while both are nearly won over', () => {
    const armed = late(146).state;
    armed.barrage.stock.blast = 4;
    expect(outOfReach(armed)).toBeNull();
    const near = late(146, 2).state;
    Object.assign(near.relations.trust, { hollum: 3, grund: 3 });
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
