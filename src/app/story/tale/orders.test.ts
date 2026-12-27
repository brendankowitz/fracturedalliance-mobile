import { beforeAll, describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { step } from '@game/step';
import { HEARING } from '@game/storm';
import { NEW_TALE } from '@game/tale';
import { deal, ABOARD, newProfile, settle } from '@progress/profile';
import { ORDERS, STORM_SURE } from '../../../story/tale/contract-5';
import { lastWord } from '..';
import { Session } from '../../Session';
import { loadTale, taleWords } from '../told';

beforeAll(loadTale);
/** The contract's own goal is met, and everything else that may ring has been answered. */
function met(contract: '5a' | '5b' = '5a'): Session {
  const state = newGame(contract, 4, { ...PLAIN, tale: NEW_TALE }), { opening, mid } = taleWords().TALE_STORY[contract];
  if (contract === '5a') state.fleet.sunk = ['Contempt of Court']; else state.barrage.best = 6;
  if (state.fleet.contempt !== null) Object.assign(state.fleet.contempt, { hp: 0, next: null });
  step(state);
  state.credits = 900;
  return new Session(state, [...ABOARD, ...[...opening, ...mid].filter((call) => !ORDERS.includes(call)).map(({ id }) => id)], false);
}
/** Answers whoever is on the line until nobody is, and gives who it was. `picks` says which reply to give, the first one where it does not. */
function answer(session: Session, picks: Readonly<Record<string, number>> = {}): string[] {
  const ids: string[] = [];
  for (let n = 0; n < 40 && session.call !== null; n += 1) { ids.push(session.call.id); session.answer(session.call.replies[picks[session.call.id] ?? 0]); }
  return ids;
}
const until = (state: GameState, days: number): void => { const end = state.tick + days * DAY; while (state.tick < end) step(state); };

describe('the orders with the seal of the court', () => {
  it('are told of by whoever found them, and can stay on the table', () => {
    for (const contract of ['5a', '5b'] as const) {
      const session = met(contract);
      expect(answer(session, { '5-choose': 2 }), contract).toEqual([`${contract}-orders`, '5-choose']);
      expect(session.state.storm.phase).toBe('choice');
      expect(session.weighing).toBeNull();
    }
  });
  it('take us to the court when we ask, which is paid for once', () => {
    const session = met(), { state } = session;
    expect(answer(session)).toEqual(['5a-orders', '5-choose', '5-ask-vex']);
    expect(state.storm.phase).toBe('asked');
    expect(state.credits).toBe(900 - HEARING.cost);
    until(state, 1);
    session.advance(0.1);
    expect(answer(session)).toEqual(['5-appointment']);
    until(state, 4);
    session.advance(0.1);
    // Odo speaks once Wren has hung up.
    expect(answer(session)).toEqual(['5-trouble', '5-trouble+', '5-trouble++']);
    expect(session.heard.filter((id) => id.startsWith('5-trouble'))).toEqual(['5-trouble']);
  });
  it('are told of in the middle of a raid too, because the court can be asked meanwhile', () => {
    const { state, heard } = met();
    state.rocks[0].ships.push({ side: 'kryll', hull: 'raider' } as GameState['rocks'][0]['ships'][0]);
    const session = new Session(state, heard, false);
    expect(answer(session)).toEqual(['5a-orders', '5-choose', '5-ask-vex']);
    // Nor does a raid that lasts until the hearing keep Wren from ringing.
    state.storm.since = state.tick - 5 * DAY;
    session.advance(0.1);
    expect(answer(session)).toEqual(['5-appointment', '5-trouble', '5-trouble+', '5-trouble++']);
  });
  it('do not let anybody ask who cannot pay for it', () => {
    const session = met();
    session.state.credits = HEARING.cost - 1;
    session.answer();
    const [ask] = session.call?.replies ?? [];
    expect(ask !== undefined && session.canGive(ask)).toBe(false);
  });
  it('need a second yes on the sheet that says what storming closes', () => {
    const session = met(), { state } = session;
    answer(session, { '5-choose': 1 });
    expect(session.weighing).toBe('sure');
    expect(state.storm.phase).toBe('choice');
    expect(taleWords().STORM.sure.lines).toContain(STORM_SURE);
    session.weigh(null);
    session.send({ type: 'stormCourt' });
    session.advance(0.1);
    expect(answer(session)).toEqual(['5-storm-vex']);
    state.belt.journeys = [];
    state.storm.guards = 0;
    step(state);
    expect(state.storm.phase).toBe('open');
  });
  it('let Vex ring once we are over the court, and not before', () => {
    const session = met(), { state } = session;
    answer(session, { '5-choose': 1 });
    session.weigh(null);
    session.send({ type: 'stormCourt' });
    session.advance(0.1);
    answer(session);
    expect(taleWords().ordersCall(state, session.heard)).toBeNull();
    state.barrage.salvos = [{ side: 'us', rock: state.storm.rock } as GameState['barrage']['salvos'][number]];
    expect(taleWords().ordersCall(state, session.heard)?.id).toBe('5-stormed');
  });
});

describe('a contract that ended at the court', () => {
  /** Won and settled, with the record read. */
  function won(how: 'asked' | 'stormed'): { readonly state: GameState; readonly next: ReturnType<typeof deal> } {
    const profile = { ...newProfile(4), tale: NEW_TALE, contract: '5a' as const, path: ['1', '2', '3a', '4'] as const, flown: true }, { state } = met();
    Object.assign(state.storm, { phase: 'open', how });
    new Session(state, [], false).send({ type: 'readRecord' });
    step(state);
    expect(state.result).toBe('won');
    return { state, next: deal(settle(profile, state)) };
  }
  it('has its own last word, which knows how we got in', () => {
    expect(lastWord(won('asked').state, 'won').who).toBe('vex');
    expect(lastWord(won('stormed').state, 'won').who).toBe('crew');
  });
  it('leaves the cash box to whoever stormed it, for the next contract', () => {
    const asked = won('asked').next, stormed = won('stormed').next;
    expect(stormed.contract).toBe('6');
    expect(stormed.credits - asked.credits).toBe(500);
  });
});
