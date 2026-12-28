/** The first two contracts of the new story: that they teach what they always did, and what comes at the end of each. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { contractsOf } from '@game/contracts';
import { DAY, HAULER } from '@game/content';
import { goalOf } from '@game/goal';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE, type Tale } from '@game/tale';
import { taleFrom } from '@progress/address';
import { afterWin, deal, FETCHED, fetched, hasFetched, LASTING, mustFetch, newCharter, parseProfile, settle, SOS_HEARD, type Profile } from '@progress/profile';
import { gunshipPose, hallsLight, odoPose } from '@render/paths';
import { CONTRACT_STORY } from '../../../story/contracts';
import { CAPTAINS } from '../../../story/captains';
import { TALE_STORY } from '../../../story/tale/contracts';
import { ArchiveScreen } from '../../components/Archive';
import { CaptainScreen } from '../../components/Captains';
import { PartingScreen } from '../../components/Parting';
import { RecordingScreen } from '../../components/Recording';
import { Game } from '../../Game';
import { nextCall, storyOf } from '..';
import { loadTale } from '../told';
import { blueprintOf } from '../../names';
import { tradeTells } from '../../tells/trade';

vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeAll(loadTale);
/** The flight is loaded when it is needed, which takes a busy machine a while. */
const SOON = { timeout: 10_000 };
const ALL = Object.keys(CAPTAINS) as (keyof typeof CAPTAINS)[];
const NOBODY = { truth: null, path: [], before: null };
const game = (contract: '1' | '2' | '3b' | '4' | '6', tale: Tale | null, captain: GameState['captain'] = null): GameState => newGame(contract, 4, { ...PLAIN, tale, captain });

/** The tick each call rings at when all are answered at once, for a rock that raids cannot reach. */
function rung(contract: '1' | '2', tale: Tale | null): Map<string, number> {
  const state = game(contract, tale), heard: string[] = [], at = new Map<string, number>();
  // One gun, so that Marlow has reason to talk of a better one.
  apply(state, { type: 'build', rock: 0, kind: 'popgun', cell: state.rocks[0].site.seams.findIndex((seam, cell) => seam === null && cell > 20) });
  while (state.tick < 95 * DAY && state.result === null) {
    for (let call = nextCall(state, heard, NOBODY); call !== null; call = nextCall(state, heard, NOBODY)) {
      heard.push(call.id);
      at.set(call.id, state.tick);
    }
    step(state);
    state.rocks[0].ships = [];
  }
  return at;
}

it('has Marlow say aloud what they say first to each captain, and what there is to do', () => {
  for (const captain of ALL) {
    const state = game('1', NEW_TALE, captain), hello = nextCall(state, [], NOBODY);
    expect([hello?.id, hello?.voiced]).toEqual([`${LASTING}marlow`, [`hello-${captain}-1`, `hello-${captain}-2`]]);
    expect(nextCall(state, [`${LASTING}marlow`], NOBODY)?.voiced).toEqual(['hello-1', 'hello-2']);
  }
});

describe('contracts 1 and 2', () => {
  it.each(['1', '2'] as const)('teach the same at the same time as in the old story: %s', (contract) => {
    const { opening, mid } = CONTRACT_STORY[contract], before = rung(contract, null), now = rung(contract, NEW_TALE), all = [...opening, ...mid];
    expect(all.filter(({ id }) => before.has(id)).length).toBeGreaterThan(2);
    for (const call of all) {
      expect(now.get(call.id), call.id).toBe(before.get(call.id));
      expect([...TALE_STORY[contract].opening, ...TALE_STORY[contract].mid]).toContainEqual(expect.objectContaining(call));
    }
    // And everybody new has their say as well.
    for (const { id } of TALE_STORY[contract].mid) if (!all.some((old) => old.id === id)) expect(now.has(id), id).toBe(true);
  });
  it('have Vex give notice of every raid, three days before it and with the right day', () => {
    const rang = rung('2', NEW_TALE);
    contractsOf(NEW_TALE)['2'].raids.forEach(({ day }, n) => {
      const id = `2-served-${n + 1}`, call = TALE_STORY['2'].mid.find((one) => one.id === id);
      expect(call?.lines.join(' ')).toContain(`on day ${day}`);
      expect(rang.get(id)).toBe((day - 4) * DAY);
    });
  });
  it('have Wren tell the truth about the hauler', () => {
    expect(TALE_STORY['1'].mid.find(({ id }) => id === '1-wren')?.lines.join(' ')).toContain(`every ${HAULER.every} days, and it stays for ${HAULER.stays}`);
  });
  it('have new things in the sky, which the old story has not', () => {
    const seen = (contract: '1' | '2', tale: Tale | null, look: (state: GameState) => boolean): boolean => { const state = game(contract, tale); for (let day = 0; day < 100; day += 0.5) { state.tick = day * DAY; if (look(state)) return true; } return false; };
    for (const [contract, look] of [['1', (s: GameState) => hallsLight(s) === 1], ['2', (s: GameState) => gunshipPose(s, 0) !== null], ['2', (s: GameState) => odoPose(s, 0) !== null]] as const) {
      expect([seen(contract, null, look), seen(contract, NEW_TALE, look)]).toEqual([false, true]);
    }
    // The gunship only goes by.
    expect(game('2', NEW_TALE).fleet.contempt).toBeNull();
  });
});

function playing(profile: Profile): { readonly game: Game; readonly kept: () => Profile | null } {
  let text = JSON.stringify(profile);
  return { game: new Game({ read: () => text, write: (now) => { text = now; } }), kept: () => parseProfile(text) };
}
const wonTwo = (): Profile => ({ ...afterWin(taleFrom(new URLSearchParams('tale=2'), 5), '2', 90), blueprints: ['wells', 'hold'], picks: 0 });

describe('the end of contract 2', () => {
  it('asks about the recording, tells of Odo, and only then goes on, and finds its place again after a break', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const first = playing(wonTwo());
    act(() => { first.game.play(); });
    expect(first.game.screen).toBe('recording');
    const { unmount } = render(<RecordingScreen game={first.game} />);
    fireEvent.click(screen.getByTestId('burn'));
    expect(first.kept()?.tale?.burned).toEqual([]);
    screen.getByText('It is gone for good, and can never prove anything');
    clock.mockReturnValue(9000);
    fireEvent.click(screen.getByTestId('burn'));
    unmount();
    expect(first.kept()?.tale).toEqual({ ...NEW_TALE, kept: [1], burned: [2] });
    expect(first.game.screen).toBe('parting');
    // The game is closed here, and opened again.
    const again = playing(first.kept() ?? wonTwo());
    act(() => { again.game.play(); });
    expect([again.game.screen, again.game.parting]).toEqual(['parting', 'news']);
    const { rerender } = render(<PartingScreen game={again.game} />);
    for (const who of ['Wren', 'Magistrate Vex', 'Marlow']) { rerender(<PartingScreen game={again.game} />); screen.getByRole('dialog', { name: `Call from ${who}` }); fireEvent.click(screen.getByTestId('answer')); }
    expect(again.game.screen).toBe('choice');
    expect(again.kept()?.heard).toContain('2-parted');
    vi.restoreAllMocks();
  });
  it('goes on with the news where it was left', () => {
    const { game: at, kept } = playing({ ...wonTwo(), tale: { ...NEW_TALE, kept: [1, 2] } });
    act(() => { at.play(); });
    const { unmount } = render(<PartingScreen game={at} />);
    fireEvent.click(screen.getByTestId('answer'));
    unmount();
    const { game: again } = playing(kept() ?? wonTwo());
    act(() => { again.play(); });
    render(<PartingScreen game={again} />);
    screen.getByRole('dialog', { name: 'Call from Magistrate Vex' });
  });
  it('has the last visitor at the dock, and nobody else, before he is seen', () => {
    const { game: at } = playing({ ...taleFrom(new URLSearchParams('tale=2&kept=1'), 5), flown: true, captain: 'union' });
    act(() => { at.play(); });
    const { session } = at;
    if (session === null) throw new Error('Nothing is played');
    Object.assign(session.state, { shipped: 240, tick: 30 * DAY });
    act(() => { session.answer(); session.setSpeed(1); for (let n = 0; n < 20 && session.state.result === null; n += 1) { session.answer(); session.advance(0.1); } });
    expect(session.state.result).toBe('won');
    act(() => { at.play(); });
    if (at.screen === 'recording') act(() => { at.decide('kept'); });
    expect([at.screen, at.parting, session.looks.board.parting]).toEqual(['parting', 'goodbye', 0]);
  });
  it('goes on when it was answered in another window', () => {
    let text = JSON.stringify(wonTwo());
    const here = new Game({ read: () => text, write: (now) => { text = now; } }), there = new Game({ read: () => text, write: (now) => { text = now; } });
    act(() => { here.play(); there.play(); there.decide('kept'); });
    act(() => { here.decide('burned'); });
    expect(here.profile.tale).toEqual({ ...NEW_TALE, kept: [1, 2] });
    expect(here.screen).toBe('title');
  });
});

describe('the call that only we hear', () => {
  /** Contract 3 on a chosen day, with every other call answered. */
  const third = (day: number, change: (run: GameState) => void = () => undefined): Profile => {
    const profile: Profile = { ...taleFrom(new URLSearchParams('tale=3a'), 5), flown: true, captain: 'union' }, run = deal(profile);
    run.tick = Math.round((day - 1) * DAY);
    change(run);
    return { ...profile, run, heard: [...['marlow', 'vex', 'odo', 'elder'].map((who) => LASTING + who), '3-closed', '3a-hello', '3a-scout'] };
  };
  const rings = ({ run, heard }: Profile): string | undefined => (run === null ? undefined : nextCall(run, heard, NOBODY)?.id);
  const raider = (run: GameState): void => { run.rocks[0].ships.push({ side: 'kryll' } as GameState['rocks'][0]['ships'][0]); };
  it('comes on day 2 of contract 3 of the new story, but not in the middle of a raid, nor twice', () => {
    expect([rings(third(1)), rings(third(2)), rings(third(9))]).toEqual([undefined, SOS_HEARD, SOS_HEARD]);
    expect(rings(third(6, (run) => { run.tale = null; }))).not.toBe(SOS_HEARD);
    expect(rings(third(6, raider))).toBeUndefined();
    const heard = [...third(6).heard, SOS_HEARD];
    expect(rings({ ...third(6), heard })).toBeUndefined();
    // Whoever skipped the first two contracts has never spoken to Odo, and he has no time for that now.
    expect(rings({ ...third(6), heard: ['3-closed', '3a-hello', '3a-scout'] })).toBe(SOS_HEARD);
  });
  it('is answered by flying out, comes again after a break, and is done once', async () => {
    const first = playing(third(6));
    act(() => { first.game.play(); });
    const { session } = first.game;
    act(() => { session?.setSpeed(1); for (let n = 0; n < 9; n += 1) session?.advance(0.1); });
    expect(session?.call?.id).toBe(SOS_HEARD);
    act(() => { session?.answer(); });
    // He has a word to say to that first.
    expect([first.game.screen, session?.call?.lines[0]]).toEqual(['play', 'Good. I will put the kettle on. ...There is no kettle. Come anyway.']);
    act(() => { session?.answer(); });
    await vi.waitFor(() => { expect(first.game.screen).toBe('guest'); }, SOON);
    expect(first.game.rescue?.seen).toBe(false);
    const saved = first.kept();
    expect([saved?.heard.includes(SOS_HEARD), saved === null || mustFetch(saved)]).toEqual([true, true]);
    // Going elsewhere does not count as having done it.
    act(() => { first.game.title(); });
    expect([first.game.screen, first.game.profile.heard.includes(`${LASTING}fetched`)]).toEqual(['title', false]);

    const again = playing(saved ?? third(6)), day = saved?.run?.tick;
    act(() => { again.game.play(); });
    await vi.waitFor(() => { expect(again.game.screen).toBe('guest'); }, SOON);
    act(() => { for (let n = 0; n < 2 && again.game.rescue !== null; n += 1) { again.game.rescue.flight.phase = 'done'; again.game.rescue.update(0.01); } });
    expect([again.game.screen, again.game.session?.state.tick, again.game.session?.speed]).toEqual(['play', day, 0]);
    const after = again.kept();
    expect(after === null || mustFetch(after)).toBe(false);
    // Losing the contract does not bring it back.
    const lost = settle(again.game.profile, { ...deal(third(6)), result: 'lost' });
    expect([mustFetch(lost), lost.heard.includes(SOS_HEARD)]).toEqual([false, true]);
  });
  it('gets through at the start of contract 5 to whoever has ignored it all along, and leads out and back', async () => {
    const profile: Profile = { ...taleFrom(new URLSearchParams('tale=5a'), 5), flown: true, captain: 'union' }, late = playing({ ...profile, run: deal(profile), heard: [...['marlow', 'vex', 'odo', 'elder'].map((who) => LASTING + who)] });
    act(() => { late.game.play(); });
    const { session } = late.game;
    act(() => { session?.setSpeed(1); for (let n = 0; n < 9; n += 1) session?.advance(0.1); });
    expect([session?.call?.id, session?.call?.rings, session?.call?.insists]).toEqual([SOS_HEARD, true, true]);
    act(() => { for (let n = 0; n < 3; n += 1) session?.answer(); });
    await vi.waitFor(() => { expect(late.game.screen).toBe('guest'); }, SOON);
    act(() => { for (let n = 0; n < 2 && late.game.rescue !== null; n += 1) { late.game.rescue.flight.phase = 'done'; late.game.rescue.update(0.01); } });
    expect([late.game.screen, late.game.session?.state.contract, late.game.profile.heard.includes(FETCHED)]).toEqual(['play', '5a', true]);
  });
  it('can be skipped by whoever has flown it before, whether that contract was won or not', async () => {
    const first = fetched({ ...third(6), heard: [...third(6).heard, SOS_HEARD] }, true), next = newCharter(settle(first, { ...deal(third(6)), result: 'lost' }), 9, 'union');
    expect([next.heard, next.taleBest['3a']]).toEqual([[], undefined]);
    const { game: at } = playing({ ...third(6), unlocks: next.unlocks, heard: [...third(6).heard, SOS_HEARD] });
    act(() => { at.play(); });
    await vi.waitFor(() => { expect(at.rescue?.seen).toBe(true); }, SOON);
    act(() => { at.rescue?.skip(); });
    expect([at.screen, mustFetch(at.profile)]).toEqual(['play', false]);
  });
  describe('is put off for nobody when the flight', () => {
    /** Plays up to the call, answers it, and tells how it goes on. `flight` stands in for the file that is loaded then. */
    async function answered(flight: () => Record<string, unknown>): Promise<void> {
      const complaint = vi.spyOn(console, 'error').mockReturnValue(undefined), asked = vi.fn(flight);
      vi.doMock('./rescue', () => asked());
      vi.resetModules();
      // The game keeps the file once it has it, so this has to be a game that never had it.
      const { Game: Fresh } = await import('../../Game'), { loadTale: load } = await import('../told');
      await load();
      let text = JSON.stringify(third(6));
      const at = new Fresh({ read: () => text, write: (now) => { text = now; } });
      act(() => { at.play(); });
      const { session } = at, day = session?.state.tick;
      expect(session?.call?.id).toBe(SOS_HEARD);
      act(() => { session?.answer(); });
      act(() => { session?.answer(); });
      await vi.waitFor(() => { expect(mustFetch(parseProfile(text) ?? third(6))).toBe(false); expect(parseProfile(text)?.heard).toContain(SOS_HEARD); }, SOON);
      // The clock goes on once whoever rings next is answered, and with it everything that looks for the call.
      act(() => { at.session?.setSpeed(1); for (let n = 0; n < 60; n += 1) { at.session?.answer(); at.session?.advance(0.1); } at.hold(); });
      await new Promise((done) => { setTimeout(done, 50); });
      expect([at.screen, at.rescue, mustFetch(at.profile), mustFetch(parseProfile(text) ?? third(6))]).toEqual(['play', null, false, false]);
      // Nobody has seen it yet, so a later charter must not offer to skip it.
      expect(hasFetched(at.profile)).toBe(false);
      expect(at.session?.state.tick).toBeGreaterThan(day ?? 0);
      expect(asked).toHaveBeenCalledTimes(1);
      vi.doUnmock('./rescue');
      vi.resetModules();
      complaint.mockRestore();
    }
    it('cannot be shown', async () => {
      const open = vi.fn((_: unknown, __: unknown, { done }: { readonly done: (how: string) => void }) => { done('skipped'); return Promise.resolve(); });
      await answered(() => ({ openRescue: open }));
      expect(open).toHaveBeenCalledTimes(1);
    });
  });
  describe.each(['./rescue', '@render/Adrift'])('is lost to nobody when %s does not come', (file) => {
    /** A game in which this file fails so many times, and what the page does then. */
    async function without(fails: number, full = false): Promise<{ at: Game; leaves: ReturnType<typeof vi.fn>; saved: () => Profile }> {
      const real = await vi.importActual<Record<string, unknown>>(file), leaves = vi.fn();
      vi.spyOn(console, 'error').mockReturnValue(undefined);
      vi.stubGlobal('again', leaves);
      let left = fails;
      vi.doMock('@render/Stage', () => ({ Stage: { create: () => Promise.resolve({ onFrame: vi.fn(), onGraphics: vi.fn(), show: vi.fn(), leave: vi.fn() }) } }));
      vi.doMock(file, () => { if (left > 0) { left -= 1; throw new Error('no connection'); } return { ...real }; });
      vi.resetModules();
      const { Game: Fresh } = await import('../../Game'), { loadTale: load } = await import('../told');
      await load();
      let text = JSON.stringify({ ...third(6), heard: [...third(6).heard, SOS_HEARD] });
      return { at: new Fresh({ read: () => text, write: (now) => { if (!full) text = now; } }), leaves, saved: () => parseProfile(text) ?? third(6) };
    }
    const net = (there: boolean): ReturnType<typeof vi.fn> => { const ask = vi.fn(() => (there ? Promise.resolve(new Response('<div id="entry-failed">')) : Promise.reject(new TypeError('no net')))); vi.stubGlobal('fetch', ask); return ask; };
    afterEach(() => { vi.doUnmock('@render/Stage'); vi.doUnmock(file); vi.resetModules(); vi.restoreAllMocks(); sessionStorage.clear(); });
    it('and on a phone that keeps nothing it goes on without, rather than lose what was played', async () => {
      const { at, leaves } = await without(Infinity, true);
      net(true);
      act(() => { at.play(); });
      await vi.waitFor(() => { expect(at.wordless).toBe('failed'); }, SOON);
      at.profile = { ...at.profile, attempts: at.profile.attempts + 1 };
      act(() => { at.askAgain(); });
      await vi.waitFor(() => { expect(at.screen).toBe('play'); }, SOON);
      expect([leaves.mock.calls, at.rescue, mustFetch(at.profile)]).toEqual([[], null, false]);
    });
    it('and one press is enough once it can be had', async () => {
      const { at, leaves, saved } = await without(1);
      net(true);
      act(() => { at.play(); });
      await vi.waitFor(() => { expect([at.screen, at.wordless]).toEqual(['words', 'failed']); }, SOON);
      expect(mustFetch(saved())).toBe(true);
      act(() => { at.askAgain(); });
      await vi.waitFor(() => { expect(at.screen).toBe('guest'); }, SOON);
      expect(leaves).not.toHaveBeenCalled();
    });
    it('also in a browser that never asks for it again, where the page starts afresh for it, and in the end it goes on without', async () => {
      const { at, leaves, saved } = await without(Infinity);
      const looked = net(false);
      act(() => { at.play(); });
      await vi.waitFor(() => { expect(at.wordless).toBe('failed'); }, SOON);
      act(() => { at.askAgain(); });
      await vi.waitFor(() => { expect([looked.mock.calls.length, at.wordless]).toEqual([1, 'failed']); }, SOON);
      expect(leaves).not.toHaveBeenCalled();
      net(true);
      act(() => { at.askAgain(); });
      await vi.waitFor(() => { expect(leaves).toHaveBeenCalledExactlyOnceWith(false); }, SOON);
      expect([at.wordless, sessionStorage.getItem('fractured-alliance.back'), mustFetch(saved())]).toEqual(['leaving', 'rescue', true]);
      // The fresh page goes there by itself, and even there it does not come.
      act(() => { at.attach(document.createElement('div')); });
      await vi.waitFor(() => { expect(at.screen).toBe('play'); }, SOON);
      expect([mustFetch(saved()), hasFetched(saved()), sessionStorage.length]).toEqual([false, false, 0]);
    });
  });
  it.each(['./rescue', '@render/Adrift'])('opens by itself for whoever has left and asked for it again while %s was loading', async (file) => {
    let arrive = (): void => undefined;
    const real = await vi.importActual<Record<string, unknown>>(file), waits = new Promise<Record<string, unknown>>((come) => { arrive = () => { come({ ...real }); }; }), asked = vi.fn(() => waits);
    vi.doMock(file, () => asked());
    vi.resetModules();
    const { Game: Fresh } = await import('../../Game'), { loadTale: load } = await import('../told');
    await load();
    let text = JSON.stringify({ ...third(6), heard: [...third(6).heard, SOS_HEARD] });
    const at = new Fresh({ read: () => text, write: (now) => { text = now; } });
    act(() => { at.play(); });
    await vi.waitFor(() => { expect(asked).toHaveBeenCalled(); }, SOON);
    act(() => { at.archive(); at.title(); at.play(); at.play(); });
    expect([at.screen, at.session]).toEqual(['words', null]);
    act(() => { arrive(); });
    await vi.waitFor(() => { expect(at.screen).toBe('guest'); }, SOON);
    expect(hasFetched(at.profile)).toBe(false);
    vi.doUnmock(file);
    vi.resetModules();
  });
  it.each(['./rescue', '@render/Adrift'])('pulls nobody back from another screen when %s fails late, and comes again', async (file) => {
    const complaint = vi.spyOn(console, 'error').mockReturnValue(undefined);
    let fail = (): void => undefined;
    const waits = new Promise<never>((_, reject) => { fail = () => { reject(new Error('no connection')); }; }), asked = vi.fn(() => waits);
    vi.doMock(file, () => asked());
    vi.resetModules();
    const { Game: Fresh } = await import('../../Game'), { loadTale: load } = await import('../told');
    await load();
    let text = JSON.stringify({ ...third(6), heard: [...third(6).heard, SOS_HEARD] });
    const at = new Fresh({ read: () => text, write: (now) => { text = now; } });
    act(() => { at.play(); });
    await vi.waitFor(() => { expect(asked).toHaveBeenCalled(); }, SOON);
    act(() => { at.title(); at.archive(); fail(); });
    await vi.waitFor(() => { expect(complaint).toHaveBeenCalled(); }, SOON);
    await new Promise((done) => { setTimeout(done, 50); });
    expect([at.screen, at.session, at.rescue, mustFetch(at.profile), hasFetched(at.profile)]).toEqual(['archive', null, null, true, false]);
    expect(mustFetch(parseProfile(text) ?? third(6))).toBe(true);
    vi.doUnmock(file);
    vi.resetModules();
    complaint.mockRestore();
  });
});

describe('the archive', () => {
  it('has the evidence of this charter, and says what was burned', () => {
    const { game: at } = playing(taleFrom(new URLSearchParams('tale=4&burned=2'), 5));
    render(<ArchiveScreen game={at} />);
    screen.getByText('You have 2 recordings to show as evidence.');
    screen.getByText('Recording three');
    fireEvent.click(screen.getByRole('button', { name: 'Recording 2, burned' }));
    screen.getByText(/nobody will ever hear it again/);
    expect(screen.queryByRole('button', { name: 'Old talk' })).toBeNull();
  });
  it('keeps whatever the old story turned up', () => {
    const { game: at } = playing({ ...taleFrom(new URLSearchParams('tale'), 5), plates: [1, 5], truthsSeen: ['clerk'], endings: [{ truth: 'clerk', ending: 'tell' }] });
    render(<ArchiveScreen game={at} />);
    fireEvent.click(screen.getByRole('button', { name: 'Old talk' }));
    screen.getByText('What people used to say.');
    fireEvent.click(screen.getByRole('button', { name: 'Recording 5' }));
    screen.getByText('Recording five');
    expect(document.body.textContent).not.toMatch(/plate/i);
    fireEvent.click(screen.getByRole('button', { name: 'Endings' }));
    screen.getByText('The clerk');
  });
  it('is as it was in the old story', () => {
    render(<ArchiveScreen game={playing({ ...taleFrom(new URLSearchParams('tale'), 5), captain: 'union', tale: null }).game} />);
    for (const name of ['Plates', 'Endings', 'Finds']) screen.getByRole('button', { name });
    expect(screen.queryByRole('button', { name: 'Evidence' })).toBeNull();
  });
});

it('says what whoever skips the first two contracts begins with', () => {
  const { game: at } = playing({ ...taleFrom(new URLSearchParams('tale=4'), 5), licences: 0 });
  act(() => { at.offerCharter(7); });
  render(<CaptainScreen game={at} />);
  screen.getByText('Two blueprints. Recordings one and two are kept');
});

describe('Odo is not named at the harbour once it is Wren’s', () => {
  it('in trade, in the goal, on the blueprint and with copied plans', () => {
    const words = (tale: Tale | null): string => {
      const trade = game('4', tale, 'smuggler'), [anvil] = trade.rocks, war = game('6', tale), copied = game('3b', tale), found: string[] = [];
      anvil.stores.greyline = 99;
      found.push(tradeTells.urgent?.(trade, anvil) ?? '');
      war.sides.ally = 'grund';
      found.push(goalOf(war).text);
      war.relations.broken.push('hollum');
      found.push(goalOf(war).text, blueprintOf('friends', tale).gain);
      Object.assign(copied.plans, { copied: 1 });
      copied.tick = 20 * DAY;
      const heard = [...['marlow', 'vex', 'odo', 'elder'].map((who) => LASTING + who), ...storyOf(copied).opening.map(({ id }) => id), SOS_HEARD, FETCHED];
      for (let n = 0; n < 12; n += 1) { const call = nextCall(copied, heard, NOBODY); if (call === null) break; heard.push(call.id); if (call.id.includes('copy')) found.push(call.who); }
      return found.join(' | ');
    };
    const old = words(null), now = words(NEW_TALE);
    expect(old.match(/Odo|odo/g)?.length).toBe(5);
    expect(now).not.toMatch(/Odo|odo/);
    // Contract 6 of the new story is no war, and its goal names nobody at the harbour.
    expect(now.match(/Wren|wren|the harbour/g)?.length).toBe(3);
  });
});
