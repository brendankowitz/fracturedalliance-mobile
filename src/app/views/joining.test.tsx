/** What contract 6 of the new story shows and says about winning the Elder. */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { daysTo } from '@game/belt';
import { fits } from '@game/colony';
import { beginJoin, joinLacks } from '@game/joining';
import { burnsADay } from '@game/move';
import { canSign, homeOf } from '@game/relations';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { taleFrom } from '@progress/address';
import { deal } from '@progress/profile';
import { advice } from '../advice';
import { Session } from '../Session';
import { lastWord, storyOf } from '../story';
import { loadTale } from '../story/told';
import { scanView } from './ScanView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
beforeAll(loadTale);

const begin = (more = '', seed = 4): GameState => deal(taleFrom(new URLSearchParams(`tale=6${more}`), seed));
const elderOf = (state: GameState): number => { const home = homeOf(state, 'grund'); if (home === undefined) throw new Error('No Elder'); return home.rock; };
/** Two engines at work, enough for them to burn, and the rock of the Elder right beside us. */
function engines(state: GameState): void {
  const [anvil] = state.rocks, [spot] = state.belt.map, there = state.belt.map.find(({ id }) => id === elderOf(state));
  anvil.people = 40;
  for (const kind of ['solar', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'vault', 'engine', 'engine'] as const) {
    const cell = Array.from({ length: 36 }, (_, n) => n).find((n) => fits(state, anvil, kind, n));
    if (cell === undefined) throw new Error(`No room for ${kind}`);
    anvil.buildings.push(newBuilding(state.nextId, kind, cell, 900));
    state.nextId += 1;
  }
  anvil.stores.ember = 30;
  if (spot !== undefined && there !== undefined) Object.assign(spot, { x: there.x + 4, y: there.y });
}
let sent: string[] = [], now = 0;
beforeEach(() => { sent = []; vi.spyOn(performance, 'now').mockImplementation(() => now); });
/** A second tap at once would be a slip of the finger. */
const tap = (how: string): void => { now += 1000; fireEvent.click(screen.getByTestId(how)); };
function show(state: GameState): Session {
  const session = new Session(state, [], false), send = session.send.bind(session);
  session.send = (command) => { sent.push(command.type); return send(command); };
  session.looks.map = { rock: elderOf(state), from: null, pull: null, spot: null };
  render(<scanView.Panel session={session} />);
  return session;
}
const text = (): string => screen.getByTestId('card').textContent;

it('the card says from the first day what either road takes', () => {
  const state = begin();
  show(state);
  expect(text()).toMatch(/Trust \d of 5/);
  expect(text()).toMatch(/To ask: trust is \d of 4\./);
  expect(text()).toContain('To push: needs 2 engines running, and 0 are.');
  for (const how of ['asked', 'pushed']) expect(screen.getByTestId<HTMLButtonElement>(how).disabled).toBe(true);
});
it('asks first and says what it does, and then they come', () => {
  const state = begin();
  Object.assign(state.relations.trust, { grund: 4 });
  state.joining.held = 3;
  expect(advice(state, state.rocks[0])).toMatch(/^The Elder would come if we asked\. Open Scan, and tap .+\.$/);
  const session = show(state);
  session.setSpeed(0);
  tap('asked');
  expect(sent).toEqual([]);
  // A friendly question is not in the colour of danger.
  expect(screen.getByTestId('asked').className).not.toContain('hot');
  expect(text()).toContain('They bring their rock to ours, and stay.');
  expect(text()).toContain('Trust: the Elder +1.');
  tap('asked');
  expect(sent).toEqual(['join']);
  expect(state.joining.run).toMatchObject({ mood: 'asked', who: 'grund' });
  // It has been asked twice, so it does not wait for another tap.
  expect(session.speed).toBe(1);
});
it.each([['&by=3b,5b&vex=asked', false], ['&by=3b,5b&vex=stormed', true]] as const)('says what a push costs before it is done, and that it closes the last peaceful way when it does: %s', (past, closes) => {
  const state = begin(past);
  engines(state);
  expect(joinLacks(state, elderOf(state), 'pushed')).toBeNull();
  show(state);
  tap('pushed');
  expect(sent).toEqual([]);
  expect(text()).toContain(`Their people leave in boats. We get the rock, empty. Costs ${burnsADay(state)} ember.`);
  expect(text().includes('Only force remains')).toBe(closes);
  const { ember } = state.rocks[0].stores, needs = burnsADay(state);
  tap('pushed');
  expect(sent).toEqual(['join']);
  expect(state.rocks[0].stores.ember).toBe(ember - needs);
});
it('ends with the word that fits how it was won', () => {
  for (const how of ['asked', 'pushed'] as const) {
    const state = begin(), { won, forced } = storyOf(state);
    beginJoin(state, elderOf(state), 'grund', how, []);
    for (let n = 0; n < 200 * 30 && state.joining.run !== null; n += 1) { apply(state, { type: 'lean', on: state.joining.run.phase === 'pressing' }); apply(state, { type: 'landed' }); step(state); }
    expect(state.joining.pieces).toHaveLength(1);
    expect(lastWord(state, 'won')).toBe(how === 'asked' ? won : forced);
  }
});
it('the harbour signs nothing before it is settled, and the Elder listens to anybody', () => {
  const state = deal({ ...taleFrom(new URLSearchParams('tale=6'), 4), trust: { kryll: 0, hollum: 5, grund: 0 }, grudge: { kryll: 0, hollum: 0, grund: 5 } });
  expect(state.relations.trust.grund).toBeGreaterThanOrEqual(1);
  state.relations.trust.hollum = 5;
  expect(canSign(state, 'hollum')).toBe(false);
});
it.each([1, 2, 3, 4, 5, 6, 7, 8])('the Elder lives a good way off, but not at the end of the world: seed %i', (seed) => {
  const state = begin('', seed), days = daysTo(state, 0, elderOf(state), 1);
  expect(days).toBeGreaterThan(35);
  expect(days).toBeLessThan(75);
});
