/** The words of the new story are not there with the title. They are fetched for the first thing that needs them, and nothing is lost if they do not come. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newProfile, type Profile } from '@progress/profile';
import { App } from './App';
import { WordsScreen } from './components/Screens';
import { Game } from './Game';

vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
/** What the net does with the next try. */
const net = vi.hoisted((): { asked: number; here: boolean; answer: (works: boolean) => void } => ({ asked: 0, here: false, answer: () => undefined }));
vi.mock('./story/told', async (original) => {
  const told = await original<typeof import('./story/told')>();
  return { ...told, isTold: () => net.here, loadTale: () => { net.asked += 1; return new Promise<void>((come, fail) => { net.answer = (works) => { if (works) { net.here = true; void told.loadTale().then(come); } else fail(new Error('No net')); }; }); } };
});
const stage = vi.hoisted(() => ({ fails: false }));
vi.mock('@render/Stage', () => ({ Stage: { create: () => (stage.fails ? Promise.reject(new Error('No net')) : Promise.resolve({ onFrame: vi.fn(), onGraphics: vi.fn(), hurry: vi.fn(), show: vi.fn(), showFlight: vi.fn(), hold: vi.fn(), leave: vi.fn() })) } }));
const again = vi.fn();
beforeEach(() => { Object.assign(net, { asked: 0, here: false }); vi.stubGlobal('again', again); vi.spyOn(console, 'error').mockReturnValue(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); again.mockReset(); stage.fails = false; sessionStorage.clear(); });

const old: Profile = { ...newProfile(3), captain: 'union', contract: '2', path: ['1'], attempts: 1, plates: [1], flown: true, licences: 2 };
function open(profile: Profile): { readonly game: Game; readonly saved: () => Profile } {
  let text = JSON.stringify(profile);
  const game = new Game({ read: () => text, write: (next) => { text = next; } });
  game.title();
  return { game, saved: () => JSON.parse(text) as Profile };
}

it('asks for none for the title, nor for a charter of the old story, its archive and its belt', () => {
  const { game } = open(old);
  game.archive(); game.title(); game.offerBelt(5); game.title(); game.offerCharter(5); game.title(); game.play();
  expect([game.screen, net.asked]).toEqual(['play', 0]);
});
it('fetches them when a new charter begins, and ends the old one only once they are here', async () => {
  const { game, saved } = open(old);
  game.offerCharter(7);
  game.startCharter('union', false);
  expect([game.screen, net.asked]).toEqual(['words', 1]);
  expect(saved()).toMatchObject({ charter: 1, contract: '2', tale: null });
  render(<WordsScreen game={game} />);
  screen.getByText('Fetching the story');
  net.answer(true);
  await vi.waitFor(() => { expect(game.screen).toBe('flight'); }, 10_000);
  expect(saved()).toMatchObject({ charter: 2, contract: '1', tale: { kept: [] } });
});
/** The captains of the new charter are signed, and its words asked for. */
function signed(): { readonly game: Game; readonly saved: () => Profile; readonly show: () => void; readonly press: () => void } {
  const { game, saved } = open(old), { rerender } = render(<WordsScreen game={game} />), show = (): void => { rerender(<WordsScreen game={game} />); };
  game.offerCharter(7);
  game.startCharter('union', false);
  return { game, saved, show, press: () => { show(); fireEvent.click(screen.getByTestId('words-again')); show(); } };
}
/** Whether the net gives us our own page, or the page of a wifi, or nothing. */
const answers = (page: string | null): void => { vi.stubGlobal('fetch', vi.fn(() => (page === null ? Promise.reject(new TypeError('No net')) : Promise.resolve(new Response(page))))); };
const OURS = '<div id="entry-failed">', UNTOUCHED = { charter: 1, contract: '2', tale: null, licences: 2 };
it('goes on with one press when the net is back', async () => {
  const { game, saved, press } = signed();
  net.answer(false);
  await vi.waitFor(() => { expect(game.wordless).toBe('failed'); });
  press();
  expect(net.asked).toBe(2);
  expect(screen.queryByRole('alert')).toBeNull();
  net.answer(true);
  await vi.waitFor(() => { expect(game.screen).toBe('flight'); }, 10_000);
  expect(saved()).toMatchObject({ charter: 2, contract: '1' });
  expect(again).not.toHaveBeenCalled();
});
it('starts the page afresh with that same press when the browser never asks again, and blames neither the release nor the save', async () => {
  const { game, saved, show, press } = signed();
  answers(OURS);
  net.answer(false);
  await vi.waitFor(() => { expect(game.wordless).toBe('failed'); });
  expect([again.mock.calls, sessionStorage.length]).toEqual([[], 0]);
  press();
  net.answer(false);
  await vi.waitFor(() => { expect(again).toHaveBeenCalledExactlyOnceWith(false); });
  show();
  expect(screen.getByTestId('words-again')).toHaveProperty('disabled', true);
  screen.getByText('One moment');
  // The page is going, so nothing may begin any more.
  expect(screen.queryByRole('button', { name: 'Title' })).toBeNull();
  expect(saved()).toMatchObject(UNTOUCHED);
  // The captains are there again after that, but nobody has signed, and only that one time.
  const fresh = open(saved()).game;
  fresh.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(fresh.screen).toBe('captain'); });
  expect([fresh.offer, fresh.profile.charter, sessionStorage.length]).toEqual([7, 1, 0]);
});
it.each([['nothing', null], ['only the page of a wifi', '<p>Sign in</p>']])('stays where it is while the net gives %s', async (_, page) => {
  const { game, saved, show, press } = signed();
  answers(page);
  for (let n = 1; n < 4; n += 1) {
    net.answer(false);
    await vi.waitFor(() => { expect(game.wordless).toBe('failed'); });
    show();
    screen.getByRole('alert');
    press();
    expect(net.asked).toBe(n + 1);
  }
  expect([again.mock.calls, sessionStorage.length, game.screen]).toEqual([[], 0, 'words']);
  expect(saved()).toMatchObject(UNTOUCHED);
});
it('asks after a while without any answer, and still takes them if they come after that', async () => {
  vi.useFakeTimers();
  const { game } = signed();
  try {
    vi.advanceTimersByTime(14_000);
    expect(game.wordless).toBeNull();
    vi.advanceTimersByTime(1_500);
    expect(game.wordless).toBe('silent');
    // To sign on again waits for the same request, and asks again as well.
    game.title();
    game.offerCharter(7);
    game.startCharter('union', false);
    expect(game.wordless).toBeNull();
    vi.advanceTimersByTime(15_500);
    expect([game.wordless, net.asked]).toEqual(['silent', 2]);
  } finally { vi.useRealTimers(); }
  net.answer(true);
  await vi.waitFor(() => { expect(game.screen).toBe('flight'); }, 10_000);
});
it('does not wait once more for a request that was never answered, but starts afresh when the net is there, and only then', async () => {
  vi.useFakeTimers();
  const { game, saved, press } = signed();
  try { vi.advanceTimersByTime(15_500); } finally { vi.useRealTimers(); }
  answers(null);
  press();
  expect(screen.getByTestId('words-again').textContent).toBe('One moment');
  await vi.waitFor(() => { expect(game.wordless).toBe('silent'); });
  expect(again).not.toHaveBeenCalled();
  answers(OURS);
  again.mockImplementation(() => { expect(saved()).toMatchObject(UNTOUCHED); });
  press();
  await vi.waitFor(() => { expect(again).toHaveBeenCalledExactlyOnceWith(false); });
  expect(net.asked).toBe(1);
});
it('says at the start that the game did not come, and one press is enough there too', async () => {
  stage.fails = true;
  answers(null);
  const game = new Game({ read: () => JSON.stringify(old), write: () => undefined }), { container } = render(<App game={game} />), button = (): HTMLElement => screen.getByRole('button', { name: 'Try again' });
  await vi.waitFor(() => { expect(game.screen).toBe('failed'); });
  fireEvent.click(await vi.waitFor(button));
  await vi.waitFor(() => { expect(button()).toHaveProperty('disabled', false); });
  expect(again).not.toHaveBeenCalled();
  answers(OURS);
  fireEvent.click(button());
  await vi.waitFor(() => { expect(again).toHaveBeenCalledExactlyOnceWith(false); });
  expect(container.textContent).toContain('One moment');
});
it('leaves whoever turns back at the title, also when the words come after that', async () => {
  const { game, saved } = open(old);
  game.offerCharter(7);
  game.startCharter('union', false);
  render(<WordsScreen game={game} />);
  fireEvent.click(screen.getByRole('button', { name: 'Title' }));
  net.answer(true);
  await new Promise((done) => { setTimeout(done, 50); });
  expect(game.screen).toBe('title');
  expect(saved()).toMatchObject({ charter: 1, tale: null });
});
it('fetches them for a charter of the new story that is gone on with, its archive, and a belt after it', async () => {
  const tale: Profile = { ...old, tale: { kept: [1], burned: [], vex: null, elder: null } };
  for (const [what, leads] of [['play', 'play'], ['archive', 'archive'], ['offerBelt', 'belt']] as const) {
    net.here = false;
    const { game } = open({ ...tale, unlocks: ['end-choice'] });
    expect(net.asked).toBe(0);
    game[what]();
    expect(game.screen, what).toBe('words');
    net.answer(true);
    await vi.waitFor(() => { expect(game.screen, what).toBe(leads); }, 10_000);
    net.asked = 0;
  }
});
