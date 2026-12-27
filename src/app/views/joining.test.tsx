/** What contract 6 of the new story shows and says about winning the Elder. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { daysTo } from '@game/belt';
import { fits } from '@game/colony';
import { beginJoin, joinLacks } from '@game/joining';
import { burnsADay } from '@game/move';
import { launch } from '@game/raid';
import { canSign, homeOf } from '@game/relations';
import { newBuilding, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { hauler } from '@game/trade';
import { taleFrom } from '@progress/address';
import { deal } from '@progress/profile';
import type { OneOf } from '../../story/tale/types';
import { advice } from '../advice';
import { Session } from '../Session';
import { lastWord, storyOf } from '../story';
import { loadTale } from '../story/told';
import { joiningTells } from '../tells/joining';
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
  // The whole view is drawn anew whenever the game changes, as Play does it.
  const view = render(<scanView.Panel session={session} />);
  session.watch(() => { view.rerender(<scanView.Panel session={session} />); });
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
  expect(text()).toContain(`Their people leave in their ships. We get the rock, empty. Costs ${burnsADay(state)} ember.`);
  expect(text().includes('Only force remains')).toBe(closes);
  const { ember } = state.rocks[0].stores, needs = burnsADay(state);
  tap('pushed');
  expect(sent).toEqual(['join']);
  expect(state.rocks[0].stores.ember).toBe(ember - needs);
});
it('ends with the word that fits how it was won', () => {
  for (const how of ['asked', 'pushed'] as const) {
    const state = begin(), { won } = storyOf(state);
    beginJoin(state, elderOf(state), 'grund', how, []);
    for (let n = 0; n < 200 * 30 && state.joining.run !== null; n += 1) { apply(state, { type: 'lean', on: state.joining.run.phase === 'pressing' }); apply(state, { type: 'landed' }); step(state); }
    expect(state.joining.pieces).toHaveLength(1);
    expect(lastWord(state, 'won')).toBe((won as OneOf)[how === 'asked' ? 0 : 1]);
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

it('forgets the question when something comes in between, and says what it now waits for', () => {
  const state = begin(), [anvil] = state.rocks;
  Object.assign(state.relations.trust, { grund: 4 });
  state.joining.held = 3;
  const session = show(state), again = (): void => { act(() => { session.changed(); }); };
  tap('asked');
  expect(screen.getByTestId('asked').textContent).toBe('Really ask?');
  launch(state, anvil, { who: 'kryll', ships: 1, volleys: 1 }, []);
  again();
  expect(screen.getByTestId('asked').textContent).toBe('Ask');
  expect(screen.getByTestId<HTMLButtonElement>('asked').disabled).toBe(true);
  expect(text()).toContain('To ask: not with raiders overhead.');
  expect(advice(state, anvil)).not.toContain('if we asked');
  // Once they are gone it has to be asked anew.
  anvil.ships = [];
  again();
  expect(screen.getByTestId('asked').textContent).toBe('Ask');
  // The hauler is no danger, so the advice has room to say what it waits for.
  const docks = (): boolean => hauler(state).docked;
  while (!docks()) state.tick += 1;
  expect(advice(state, anvil)).toBe('The Elder would come. Not while the hauler is tied up here.');
  expect(scanView.hint?.(session)).toBe('The Elder would come. Not while the hauler is tied up here.');
  while (docks()) state.tick += 1;
  expect(advice(state, anvil)).toContain('would come if we asked');
});
it('forgets a push too, when the ember for it is gone', () => {
  const state = begin();
  engines(state);
  const session = show(state);
  tap('pushed');
  expect(screen.getByTestId('pushed').textContent).toBe('Really push?');
  state.rocks[0].stores.ember = 0;
  act(() => { session.changed(); });
  expect(screen.getByTestId('pushed').textContent).toBe('Push');
  expect(text()).toMatch(/To push: needs \d+ ember\./);
});

it('says after each raid whether it counts, and on the card why', () => {
  const state = begin(), said = (event: { type: 'raidHeld'; held: number } | { type: 'raidMissed'; fell: number }): string | null | undefined => (event.type === 'raidHeld' ? joiningTells.notes?.raidHeld?.(event, state) : joiningTells.notes?.raidMissed?.(event, state));
  show(state);
  expect(text()).toContain('A raid counts when the raiders are gone and no more than 1 of our buildings fell.');
  expect(said({ type: 'raidHeld', held: 1 })).toBe('That is 1 of 3. The Elder saw it.');
  expect(said({ type: 'raidMissed', fell: 3 })).toBe('That one does not count: we lost 3 buildings.');
  // Nobody counts any more once there are enough.
  state.joining.held = 3;
  expect([said({ type: 'raidHeld', held: 4 }), said({ type: 'raidMissed', fell: 3 })]).toEqual([null, null]);
});
