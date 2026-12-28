import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { addColony, beltRock, homes, siteOf, type BeltRock } from '@game/belt';
import { BUILD_TICKS, DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { homeOf } from '@game/relations';
import { PLAIN } from '@game/rules';
import { newBuilding, newColony, type GameState } from '@game/state';
import { apply } from '@game/step';
import { NEW_TALE } from '@game/tale';
import type { BeltMap } from '@render/Map';
import { CONTRACT_STORY } from '../../story/contracts';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { Dock } from './Dock';
import { scanView } from './ScanView';

const HEARD = ['3a-hello', '3a-scout', '3a-found', '3a-settled'];
const rockOf = (state: GameState, wanted: (rock: BeltRock) => boolean): BeltRock => { const rock = state.belt.map.find(wanted); if (rock === undefined) throw new Error('No such rock'); return rock; };
const violet = (state: GameState): BeltRock => rockOf(state, ({ rich, owner }) => owner === null && rich.includes('nightglass'));
const midway = (state: GameState, a: number, b: number): { x: number; y: number } => { const [one, other] = [a, b].map((id) => beltRock(state, id)); return { x: ((one?.x ?? 0) + (other?.x ?? 0)) / 2, y: ((one?.y ?? 0) + (other?.y ?? 0)) / 2 }; };
function live(state: GameState, id: number): void {
  addColony(state, newColony(id, 'us', siteOf(state, rockOf(state, (rock) => rock.id === id)), 4, state.nextId));
  state.nextId += 1;
}
/** Pulls a line from one rock to another, on a map where a finger's `x` is the rock it is over. */
function pull(session: Session, from: number, to: number): void {
  for (const phase of ['move', 'drop'] as const) scanView.drag?.(session, { rockAt: ({ x }: { x: number }) => x } as unknown as BeltMap, { from: { x: from, y: 0 }, to: { x: to, y: 0 }, held: from, phase });
}
function panel(session: Session, rock: number, from: number | null = null): ReturnType<typeof render> { session.looks.map = { rock, from, pull: null, spot: null }; return render(<scanView.Panel session={session} />); }

it('does what its hint says: a line to a rock that we could settle asks about settling it', () => {
  for (const find of [true, false]) {
    const state = newGame('3a', 6), rock = violet(state);
    state.belt.mines = []; state.rocks[0].people = 12; state.credits = 2000; rock.seen = true; rock.find = find;
    expect(scanView.hint?.(new Session(state, HEARD, true))).toBe(`Pull a line from Anvil to ${rock.name} to settle it.`);
    const session = new Session(state, HEARD, true);
    pull(session, 0, rock.id);
    expect(state.belt.journeys.filter(({ side }) => side === 'us')).toEqual([]);
    expect(session.looks.map).toMatchObject({ rock: rock.id, from: 0 });
    const { unmount } = render(<scanView.Panel session={session} />);
    expect(screen.getByTestId('send').textContent).toMatch(/^Settle/);
    // Late Fee is offered beside it, while there is something for it to find.
    expect(screen.queryAllByTestId('send-other')).toHaveLength(find ? 1 : 0);
    unmount();
  }
});

it('hints at what the contract is about before it speaks of scouting', () => {
  const said = (state: GameState): string | null | undefined => scanView.hint?.(new Session(state, HEARD, true));
  expect(said(newGame('3a', 6))).toBe('We need a rock with nightglass. Pull a line from Anvil into the dark, and Late Fee will look.');
  // The gunship first wants fighters, and the Annex a silo.
  const dock = newGame('5a', 6), annex = newGame('5b', 6), scouting = /into the dark/;
  expect(said(dock)).toMatch(/^Build fighters under Fleet/);
  dock.credits = 5000;
  apply(dock, { type: 'buildShip', rock: 0, hull: 'fighter', parts: [] });
  expect(dock.fleet.ships).toHaveLength(2);
  expect(said(dock)).toMatch(scouting);
  expect(said(annex)).toBe('Build a silo under Rock first. Only missiles reach The Annex.');
  annex.rocks[0].buildings.push({ ...newBuilding(annex.nextId, 'silo', 0, DAY), on: true });
  expect(said(annex)).toMatch(scouting);
  // One that is going up or stands in the dark is a silo already.
  const [silo] = annex.rocks[0].buildings.slice(-1);
  if (silo === undefined) throw new Error('No silo');
  Object.assign(silo, { on: false, built: 0 });
  expect(said(annex)).not.toContain('Build a silo');
  silo.built = DAY;
  expect(said(annex)).toBe('Our silo is not running yet. Look under Rock what it needs.');
  // Late Fee is only offered while it can go, and has somewhere to go to.
  const fighters = newGame('5a', 6);
  expect(said(fighters)).toBe('Build fighters under Fleet, for the gunship. Late Fee can scout meanwhile.');
  for (const rock of fighters.belt.map) Object.assign(rock, { seen: true });
  expect(said(fighters)).toBe('Build fighters under Fleet, for the gunship.');
  const lost = newGame('5a', 6);
  lost.fleet.ships = lost.fleet.ships.map((ship) => ({ ...ship, ready: lost.tick + 9 * DAY }));
  expect(said(lost)).toBe('Build fighters under Fleet, for the gunship.');
  // With crates to ship the mines come first.
  const crates = newGame('4', 6);
  expect(said(crates)).toBeNull();
  crates.tick = 10 * DAY;
  expect(said(crates)).toMatch(scouting);
});

it('offers to clear old mines on the way to a rock we know, and between two of ours', () => {
  const state = newGame('3a', 6), rock = violet(state);
  rock.seen = true; rock.find = false; state.rocks[0].people = 12; state.credits = 2000;
  state.belt.mines = [midway(state, 0, rock.id)];
  const session = new Session(state, HEARD, true), first = panel(session, rock.id, 0);
  expect(screen.getByTestId('send-other').textContent).toContain('Clear the mines');
  first.unmount();
  live(state, rock.id);
  panel(session, rock.id, 0);
  fireEvent.click(screen.getByTestId('clear'));
  expect(state.belt.journeys).toContainEqual(expect.objectContaining({ kind: 'scout', side: 'us', from: 0, to: rock.id }));
});

it('asks which of our rocks a freighter goes to, when there are three', () => {
  const state = newGame('3a', 6), session = new Session(state, HEARD, true);
  state.belt.mines = [];
  for (const { id } of state.belt.map.filter(({ owner, look }) => owner === null && look !== 'map-wreck').slice(0, 2)) live(state, id);
  const last = homes(state)[2]?.rock ?? 0;
  panel(session, 0);
  fireEvent.click(screen.getByTestId('freight'));
  fireEvent.click(screen.getByTestId(`to-${last}`));
  expect(session.looks.map).toMatchObject({ rock: last, from: 0 });
});

it('says of a hunted freighter only what is true', () => {
  const state = newGame('3a', 6), session = new Session(state, HEARD, true), { id: far } = violet(state), crates = { greyline: 0, ember: 0, verdite: 0, nightglass: 5 };
  state.belt.mines = []; state.credits = 5000;
  live(state, far);
  session.send({ type: 'freight', rock: far, to: 0, cargo: 'ore' });
  const [route] = state.belt.routes;
  if (route === undefined) throw new Error('No freighter');
  state.belt.ambush = { route: route.id, seen: 0, due: 99, until: 999 };
  const flies = (from: number, to: number): void => { state.belt.journeys = [{ id: 9999, kind: 'freighter', side: 'us', from, to, left: 0, due: 999, load: { route: route.id, crates, tank: null, struck: false } }]; };
  const says = (held: boolean, what: string): void => {
    route.held = held;
    const { unmount } = panel(session, far);
    fireEvent.click(screen.getByTestId('freight'));
    expect(screen.getByTestId('card').textContent).toContain(`Raiders are after it. ${what}`);
    unmount();
  };
  says(false, 'It has not left yet.');
  says(true, 'It stays at home until you let it go.');
  flies(far, 0);
  says(false, 'It is on its way.');
  says(true, 'It stays at home after this trip.');
  flies(0, far);
  says(false, 'It is on its way back.');
  state.belt.journeys = [];
  route.aboard = { rock: 0, crates };
  says(false, 'It waits to unload at Anvil.');
});

it('asks again before it sells another freighter than the one it asked about', () => {
  const state = newGame('3a', 6), session = new Session(state, HEARD, true), { id: far } = violet(state), { belt } = state;
  belt.mines = []; state.credits = 5000;
  live(state, far);
  for (const cargo of ['ore', 'water'] as const) session.send({ type: 'freight', rock: far, to: 0, cargo });
  expect(belt.routes).toHaveLength(2);
  const { rerender } = panel(session, far);
  fireEvent.click(screen.getByTestId('freight'));
  fireEvent.click(screen.getByRole('button', { name: 'Sell' }));
  screen.getByRole('button', { name: /^For \d+\?$/ });
  // It was sold already, and has now made its last delivery.
  belt.routes = belt.routes.slice(1);
  rerender(<scanView.Panel session={session} />);
  screen.getByRole('button', { name: 'Sell' });
});

it('lists every rock by name for whoever cannot tap the picture, and opens its card', () => {
  const state = newGame('3a', 6), session = new Session(state, HEARD, true), { rerender } = render(<scanView.Panel session={session} />);
  const list = screen.getByRole('navigation', { name: 'Rocks' });
  expect(list.children).toHaveLength(state.belt.map.length);
  const dark = rockOf(state, ({ seen, owner }) => !seen && owner === null);
  fireEvent.click(screen.getByRole('button', { name: `Dark rock ${dark.id}` }));
  rerender(<scanView.Panel session={session} />);
  expect(screen.getByTestId('send').textContent).toMatch(/^Send Late Fee/);
});

it('only tells the panels about a line when it says something new', () => {
  const state = newGame('3a', 6), session = new Session(state, HEARD, true), map = { rockAt: () => null } as unknown as BeltMap;
  const move = (x: number): void => { scanView.drag?.(session, map, { from: { x: 0, y: 0 }, to: { x, y: 0 }, held: 0, phase: 'move' }); };
  move(1);
  const { version } = session;
  move(2);
  expect(session.version).toBe(version);
  expect(session.looks.map.pull?.finger.x).toBe(2);
});

describe('the fleet, on the map', () => {
  const ALL = [...CONTRACT_STORY['5a'].opening, ...CONTRACT_STORY['5a'].mid].map(({ id }) => id);
  const war = (): { readonly state: GameState; readonly session: Session; readonly theirs: number } => { const state = newGame('5a', 6); state.belt.mines = []; return { state, session: new Session(state, ALL, true), theirs: rockOf(state, ({ owner }) => owner === 'kryll').id }; };
  const sent = (state: GameState): unknown[] => state.belt.journeys.filter(({ kind }) => kind === 'fleet').map(({ from, to }) => [from, to]);
  it('attacks a rock of theirs only when the card has been asked twice', () => {
    const { state, session, theirs } = war();
    pull(session, 0, theirs);
    expect(sent(state)).toEqual([]);
    render(<scanView.Panel session={session} />);
    const attack = screen.getByTestId('attack');
    expect(attack.textContent).toMatch(/^Attack1 go, \d+ days?$/);
    fireEvent.click(attack);
    expect(sent(state)).toEqual([]);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
    fireEvent.click(attack);
    vi.restoreAllMocks();
    expect(sent(state)).toEqual([[0, theirs]]);
    // Nobody is left to send.
    expect(state.fleet.ships.map(({ at }) => at)).toEqual([null]);
  });
  it('goes to guard another rock of ours, and is not offered where there is no dock', () => {
    const { state, session } = war(), free = rockOf(state, ({ owner, look }) => owner === null && look !== 'map-wreck').id;
    live(state, free);
    pull(session, 0, free);
    render(<scanView.Panel session={session} />);
    expect(screen.getByTestId('send-fleet')).toBeTruthy();
    const plain = newGame('3a', 6), other = new Session(plain, HEARD, true), { id } = violet(plain);
    live(plain, id);
    panel(other, id, 0);
    expect(screen.getAllByTestId('send-fleet')).toHaveLength(1);
  });
  it('is what a line sends to another rock of ours, once Send fleet has been tapped', () => {
    const { state, session } = war(), free = rockOf(state, ({ owner, look }) => owner === null && look !== 'map-wreck');
    live(state, free.id);
    document.body.innerHTML = '<div class="play"><div class="spacer"></div></div>';
    const dock = render(<Dock session={session} />);
    fireEvent.click(screen.getByRole('button', { name: /^Send fleet/ }));
    dock.unmount();
    expect(session.view).toBe('scan');
    const line = (phase: 'move' | 'drop'): void => { scanView.drag?.(session, { rockAt: () => free.id } as unknown as BeltMap, { from: { x: 0, y: 0 }, to: { x: 9, y: 9 }, held: 0, phase }); };
    line('move');
    expect(session.looks.map.pull).toMatchObject({ says: `The fleet to ${free.name}`, able: true });
    expect(session.looks.map.pull?.more).toMatch(/^\d+ days?$/);
    line('drop');
    expect(sent(state)).toEqual([]);
    render(<scanView.Panel session={session} />);
    fireEvent.click(screen.getByTestId('guard'));
    expect(sent(state)).toEqual([[0, free.id]]);
    // That was it: the next line is a freighter again.
    line('move');
    expect(session.looks.map.pull?.says).toBe(`A freighter to ${free.name}`);
  });
  it('is told on the line itself why it cannot go', () => {
    const { state, session, theirs } = war();
    for (const own of state.fleet.ships) own.stays = true;
    scanView.drag?.(session, { rockAt: () => theirs } as unknown as BeltMap, { from: { x: 0, y: 0 }, to: { x: 9, y: 9 }, held: 0, phase: 'move' });
    expect(session.looks.map.pull).toMatchObject({ to: theirs, able: false, more: 'No ship is ready to go' });
  });
});

it('agrees with Comms about a rival: trust, their raid, a truce, and what an agent has seen', () => {
  const state = newGame('4', 6), session = new Session(state, [], true), home = homeOf(state, 'kryll')?.rock ?? 0;
  const says = (what: RegExp, look: boolean): void => {
    const { unmount } = panel(session, home);
    expect(screen.getByTestId('card').textContent).toMatch(what);
    expect(screen.queryByRole('button', { name: 'Have a look' }) !== null).toBe(look);
    unmount();
  };
  says(/Trust 1 of 5.*An agent could tell us/, false);
  state.relations.known = ['kryll'];
  says(/Trust 1 of 5/, true);
  state.relations.truce.kryll = state.tick;
  says(/Truce holds for 40 days/, true);
  state.relations.truce.kryll = null;
  state.raid.coming = [{ who: 'kryll', rock: 0, ships: 2, volleys: 2, due: state.tick + 3 * DAY }];
  says(/Their raid lands in 3 days/, true);
  panel(session, home);
  fireEvent.click(screen.getByRole('button', { name: 'Comms' }));
  expect(session.view).toBe('comms');
});
it('says on their rock who is with us and who is gone, whether or not a fleet could go there', async () => {
  await loadTale();
  for (const fleet of [true, false]) for (const [vex, words] of [['asked', 'Vex lives here. With us.'], ['stormed', 'Vex lived here. Gone.']] as const) {
    const state = newGame(fleet ? '7' : '4', 5, { ...PLAIN, tale: { ...NEW_TALE, vex } }), { unmount } = panel(new Session(state, [], true), rockOf(state, ({ owner }) => owner === 'kryll').id);
    expect(screen.getByTestId('card').textContent).toContain(words);
    expect(screen.getByTestId('card').textContent).not.toContain('Trust');
    unmount();
  }
});
it('offers no attack and no ramming to whoever is settled, by a button or by a line, but still a look and a flight there', () => {
  for (const vex of [null, 'asked', 'stormed'] as const) {
    const state = newGame('7', 5, { ...PLAIN, tale: { ...NEW_TALE, vex } }), [anvil] = state.rocks, theirs = rockOf(state, ({ owner }) => owner === 'kryll').id, session = new Session(state, [], true);
    anvil.buildings.push({ ...newBuilding(900, 'engine', 1, BUILD_TICKS), on: true });
    state.relations.known = ['kryll'];
    const { unmount } = panel(session, theirs), buttons = screen.getAllByRole('button').map((button) => button.textContent), settled = vex !== null;
    expect(buttons.some((name) => name.startsWith('Attack'))).toBe(!settled);
    expect(buttons.some((name) => name.startsWith('Ram'))).toBe(!settled);
    if (settled) { screen.getByTestId('move'); expect(buttons.some((name) => /look/i.test(name))).toBe(true); }
    unmount();
    scanView.drag?.(session, { rockAt: ({ x }: { x: number }) => x } as unknown as BeltMap, { from: { x: 0, y: 0 }, to: { x: theirs, y: 0 }, held: 0, phase: 'move' });
    expect(session.looks.map.pull?.says.startsWith('Attack')).toBe(!settled);
  }
});
it('says on a pulled line what the card says: who is with us, and who is gone', async () => {
  await loadTale();
  for (const [vex, words] of [['asked', 'Vex lives here. With us.'], ['stormed', 'Vex lived here. Gone.']] as const) {
    const state = newGame('7', 5, { ...PLAIN, tale: { ...NEW_TALE, vex } }), theirs = rockOf(state, ({ owner }) => owner === 'kryll').id, session = new Session(state, [], true);
    scanView.drag?.(session, { rockAt: ({ x }: { x: number }) => x } as unknown as BeltMap, { from: { x: 0, y: 0 }, to: { x: theirs, y: 0 }, held: 0, phase: 'move' });
    expect(session.looks.map.pull?.more).toBe(words);
  }
});
it('offers no attack and no ramming on Vex’s own rock from the asking until the record is read, and leaves the court its storm', () => {
  for (const [phase, how] of [['choice', null], ['asked', 'asked'], ['open', 'asked']] as const) {
    const state = newGame('5a', 5, { ...PLAIN, tale: NEW_TALE }), theirs = homeOf(state, 'kryll')?.rock ?? 0, session = new Session(state, [], true), waits = how !== null;
    state.rocks[0].buildings.push({ ...newBuilding(900, 'engine', 1, BUILD_TICKS), on: true });
    Object.assign(state.storm, { phase, how });
    expect(theirs).not.toBe(state.storm.rock);
    const { unmount } = panel(session, theirs), buttons = screen.getAllByRole('button').map((button) => button.textContent);
    expect([buttons.some((name) => name.startsWith('Attack')), buttons.some((name) => name.startsWith('Ram'))], phase).toEqual([!waits, !waits]);
    unmount();
    const line = (to: number): boolean | undefined => {
      scanView.drag?.(session, { rockAt: ({ x }: { x: number }) => x } as unknown as BeltMap, { from: { x: 0, y: 0 }, to: { x: to, y: 0 }, held: 0, phase: 'move' });
      return session.looks.map.pull?.says.startsWith('Attack');
    };
    expect([line(theirs), line(state.storm.rock ?? 0)], phase).toEqual([!waits, true]);
  }
});
