/** The words of the new story are not there with the title. They are fetched for the first thing that needs them, and nothing is lost if they do not come. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newProfile, type Profile } from '@progress/profile';
import { WordsScreen } from './components/Screens';
import { Game } from './Game';

vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
/** What the net does with the next try. */
const net = vi.hoisted((): { asked: number; here: boolean; answer: (works: boolean) => void } => ({ asked: 0, here: false, answer: () => undefined }));
vi.mock('./story/told', async (original) => {
  const told = await original<typeof import('./story/told')>();
  return { ...told, isTold: () => net.here, loadTale: () => { net.asked += 1; return new Promise<void>((come, fail) => { net.answer = (works) => { if (works) { net.here = true; void told.loadTale().then(come); } else fail(new Error('No net')); }; }); } };
});
const again = vi.fn();
beforeEach(() => { Object.assign(net, { asked: 0, here: false }); vi.stubGlobal('again', again); vi.spyOn(console, 'error').mockReturnValue(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); again.mockClear(); });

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
it('says so when they do not come, tries again, and starts afresh from the net when that fails too', async () => {
  const { game, saved } = open(old);
  game.offerCharter(7);
  game.startCharter('union', false);
  const { rerender } = render(<WordsScreen game={game} />), show = (): void => { rerender(<WordsScreen game={game} />); };
  net.answer(false);
  await vi.waitFor(() => { expect(game.wordless).toBe('failed'); });
  show();
  screen.getByRole('alert');
  fireEvent.click(screen.getByTestId('words-again'));
  show();
  expect(net.asked).toBe(2);
  expect(screen.queryByRole('alert')).toBeNull();
  net.answer(false);
  await vi.waitFor(() => { expect(game.wordless).toBe('failed'); });
  show();
  fireEvent.click(screen.getByTestId('words-again'));
  expect(again).toHaveBeenCalledWith(true);
  expect(saved()).toMatchObject({ charter: 1, contract: '2', tale: null, licences: 2 });
});
it('asks after a while without any answer, saves and starts the page afresh, and still takes them if they come before that', async () => {
  const { game, saved } = open(old);
  vi.useFakeTimers();
  try {
    const { rerender } = render(<WordsScreen game={game} />), show = (): void => { rerender(<WordsScreen game={game} />); };
    game.offerCharter(7);
    game.startCharter('union', false);
    vi.advanceTimersByTime(14_000);
    expect(game.wordless).toBeNull();
    vi.advanceTimersByTime(1_500);
    expect(game.wordless).toBe('silent');
    show();
    // To sign on again waits for the same request, and asks again as well.
    game.title();
    game.offerCharter(7);
    game.startCharter('union', false);
    expect(game.wordless).toBeNull();
    vi.advanceTimersByTime(15_500);
    show();
    expect(net.asked).toBe(2);
    again.mockImplementation(() => { expect(saved()).toMatchObject({ charter: 1, contract: '2', tale: null, licences: 2 }); });
    fireEvent.click(screen.getByTestId('words-again'));
    expect([net.asked, again.mock.calls, screen.getByTestId('words-again').textContent]).toEqual([2, [[false]], 'One moment']);
  } finally { vi.useRealTimers(); }
  net.answer(true);
  await vi.waitFor(() => { expect(game.screen).toBe('flight'); }, 10_000);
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
