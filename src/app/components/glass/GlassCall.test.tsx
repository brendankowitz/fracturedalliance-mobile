import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { speech } from '../../audio/speech';
import { Session } from '../../Session';
import type { Call } from '../../story';
import { DEAF, GlassCall, PUT_THROUGH } from './GlassCall';

const said = (id: string, more: Partial<Call> = {}): Call => ({ id, who: 'odo', lines: [`Hello from ${id}`], replies: [{ text: `Yes to ${id}`, then: [] }], ...more });
function on(call: Call): { session: Session; answer: ReturnType<typeof vi.fn>; cue: ReturnType<typeof vi.fn>; next: (call: Call) => void } {
  const session = new Session(newGame('1', 3), [], false), answer = vi.fn(), cue = vi.fn();
  session.call = call;
  const shown = (now: Call): React.ReactElement => <main className="calm"><GlassCall session={session} call={now} answer={answer} cue={cue} calm /></main>, { rerender } = render(shown(call));
  return { session, answer, cue, next: (now) => { rerender(shown(now)); } };
}
const later = (ms: number): void => { act(() => { vi.advanceTimersByTime(ms); }); };
const listens = (): boolean => screen.getByTestId('answer').closest('[inert]') === null;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('puts an ordinary caller through without a touch', () => {
  const { cue } = on(said('one'));
  expect(screen.getByText('Incoming call')).toBeTruthy();
  expect(cue).toHaveBeenLastCalledWith('chime');
  later(PUT_THROUGH);
  expect(screen.queryByText('Incoming call')).toBeNull();
  expect(cue.mock.calls.flat().slice(-2)).toEqual(['answer', 'ownOdo']);
});
it('is quicker with a tap, which can never be the answer as well', () => {
  on(said('one'));
  fireEvent.click(screen.getByRole('dialog'));
  expect(screen.queryByText('Incoming call')).toBeNull();
  expect(listens()).toBe(false);
  later(DEAF);
  expect(listens()).toBe(true);
});
it('takes no answer from a finger that went down before the replies listened', () => {
  const { answer } = on(said('one')), press = { detail: 1 };
  fireEvent.pointerDown(screen.getByRole('dialog'));
  later(PUT_THROUGH);
  later(DEAF);
  expect(listens()).toBe(true);
  fireEvent.click(screen.getByTestId('answer'), press);
  expect(answer).not.toHaveBeenCalled();
  // The next press is meant.
  fireEvent.pointerDown(screen.getByTestId('answer'));
  fireEvent.click(screen.getByTestId('answer'), press);
  expect(answer).toHaveBeenCalledTimes(1);
});
it.each(['tapped', 'held'])('takes no answer to what cannot be read yet, %s', (how) => {
  const { answer } = on(said('one')), press = { detail: 1 };
  later(500);
  expect(listens()).toBe(false);
  fireEvent.pointerDown(screen.getByTestId('answer'));
  // What is inert is not there for a finger, so a tap lands on what is behind it. jsdom does not know that.
  if (how === 'held') { later(PUT_THROUGH + DEAF); fireEvent.click(screen.getByTestId('answer'), press); } else fireEvent.click(screen.getByRole('dialog'), press);
  // A tap puts the caller through. It never answers.
  expect(screen.queryByText('Incoming call')).toBeNull();
  expect(answer).not.toHaveBeenCalled();
  later(DEAF);
  fireEvent.pointerDown(screen.getByTestId('answer'));
  fireEvent.click(screen.getByTestId('answer'), press);
  expect(answer).toHaveBeenCalledTimes(1);
});
it('always hears a key and a screen reader, which press nothing', () => {
  const { answer } = on(said('one'));
  fireEvent.pointerDown(screen.getByRole('dialog'));
  later(PUT_THROUGH);
  later(DEAF);
  fireEvent.click(screen.getByTestId('answer'), { detail: 0 });
  expect(answer).toHaveBeenCalledTimes(1);
});
it('leaves Answer and Ignore deaf for as long', () => {
  on(said('help', { look: 'sos', rings: true }));
  const silent = (): boolean => screen.getByText('Ignore').closest('[inert]') !== null;
  expect(silent()).toBe(true);
  later(DEAF);
  expect(silent()).toBe(false);
});
it('keeps the line open for whoever goes on speaking, and rings for somebody else', () => {
  const { next } = on(said('one'));
  later(PUT_THROUGH + DEAF);
  next(said('two'));
  expect(screen.queryByText('Incoming call')).toBeNull();
  // Two taps in a row must not answer twice.
  expect(listens()).toBe(false);
  later(DEAF);
  expect(listens()).toBe(true);
  next(said('three', { who: 'vex' }));
  expect(screen.getByText('Incoming call')).toBeTruthy();
});
it('fetches every page of a call when it is answered, and what follows each reply', () => {
  const ready = vi.spyOn(speech, 'ready'), page = (id: string, ...after: Call[]): Call => said(id, { look: 'sos', rings: true, voiced: [`${id}-voice`], replies: after.length === 0 ? [{ text: 'Go on', then: [] }] : after.map((next) => ({ text: next.id, then: [], after: next })) });
  on(page('one', page('two', page('three')), page('other')));
  expect(ready.mock.lastCall).toEqual([['one-voice']]);
  fireEvent.click(screen.getByRole('button', { name: 'Answer' }));
  expect(ready.mock.lastCall).toEqual([['one-voice', 'two-voice', 'other-voice', 'three-voice']]);
  ready.mockRestore();
});
it.each([[true, []], [false, ['ownOdo']]] as const)('knows a caller by their short sound when their voice does not come: heard %s', async (heard, own) => {
  const say = vi.spyOn(speech, 'say').mockReturnValue(Promise.resolve(heard)), { cue } = on(said('one', { voiced: ['one-voice'] }));
  later(PUT_THROUGH);
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(cue.mock.calls.flat().filter((name) => String(name).startsWith('own'))).toEqual(own);
  say.mockRestore();
});
it('rings on until a call that waits for an answer is answered', () => {
  const { cue } = on(said('help', { look: 'sos', rings: true }));
  later(9000);
  expect(cue.mock.calls.filter(([name]) => name === 'sos').length).toBeGreaterThan(2);
  fireEvent.click(screen.getByRole('button', { name: 'Answer' }));
  expect(screen.getByText('Hello from help')).toBeTruthy();
});
it('never loses an ignored call', () => {
  const session = new Session(newGame('1', 3), [], false), first = session.call;
  if (first === null) throw new Error('Nobody rang');
  session.call = { ...first, rings: true };
  session.ignore();
  expect(session.call).toBeNull();
  for (let n = 0; n < 140; n += 1) session.advance(0.1);
  expect(session.call).toBeNull();
  for (let n = 0; n < 20; n += 1) session.advance(0.1);
  expect(session.call).toMatchObject({ id: first.id });
});
it('lets others ring while an ignored caller keeps quiet', () => {
  const state = newGame('1', 3), session = new Session(state, [], false), first = session.call;
  if (first === null) throw new Error('Nobody rang');
  session.call = null;
  // Two calls are due at once: the hello, and the one about the red ship.
  state.tick = 80 * DAY;
  session.advance(0.1);
  expect(session.call).toMatchObject({ id: first.id });
  session.call = { ...first, rings: true };
  session.ignore();
  session.advance(0.1);
  expect(session.call).not.toBeNull();
  expect(session.call).not.toMatchObject({ id: first.id });
});
it('does not cut into whatever a finger is doing', () => {
  const session = new Session(newGame('1', 3), [], false), first = session.call;
  session.glass = session.touched = true;
  session.call = null;
  session.advance(0.1);
  expect(session.call).toBeNull();
  session.touched = false;
  session.advance(0.1);
  expect(session.call).toMatchObject({ id: first?.id });
});
it('shows on their face what they think of us, and a find instead of a face', () => {
  const session = new Session(newGame('4', 3), [], false), { relations } = session.state, call = said('one', { who: 'vex' });
  const face = (now: Call): Element | null => {
    const { container, unmount } = render(<GlassCall session={session} call={now} answer={vi.fn()} cue={vi.fn()} calm />);
    later(PUT_THROUGH);
    const shown = container.querySelector('.portrait, .scene')?.cloneNode() as Element | null;
    if (now.scene !== undefined) expect(screen.getByRole('dialog', { name: 'A ferry' }).textContent).toContain('A ferry');
    unmount();
    return shown;
  };
  relations.trust.kryll = 2;
  expect(face(call)?.className).not.toMatch(/odd|sour/);
  relations.trust.kryll = 0;
  expect(face(call)?.className).toMatch(/sour/);
  relations.breaking.kryll = { due: 5, ships: 2 };
  expect(face(call)?.className).toMatch(/odd/);
  expect(face(said('two', { who: 'crew', scene: { art: 'find-ferry', title: 'A ferry', where: 'Rock 4' } }))?.getAttribute('src')).toContain('find-ferry');
});
