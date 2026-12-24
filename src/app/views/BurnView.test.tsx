import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CRASH_TICKS, type Run } from '@game/ram';
import { STEADY, fly, ready } from '../../../tests/balance/rammer';
import { Session } from '../Session';
import { burnView } from './BurnView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
// This page cannot capture a pointer.
HTMLElement.prototype.setPointerCapture = () => undefined;
const runOf = ({ state }: Session): Run => { const { run } = state.burn; if (run === null) throw new Error('Not flying'); return run; };
const flying = (until = 300, engines = 2): Session => { const session = new Session(fly(ready(5, { strength: 4, engines }), STEADY, until).state, [], false); runOf(session).overburn = false; return session; };
const show = (session: Session): ReturnType<typeof render> => render(<burnView.Panel session={session} />);

describe('flying with keys', () => {
  it('steers for as long as an arrow is down, and stays where it is after that', () => {
    const session = flying(), run = runOf(session);
    show(session);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(run.aim).toBeLessThan(-100);
    session.advance(0.1);
    fireEvent.keyUp(window, { key: 'ArrowLeft' });
    expect(run.aim).toBeCloseTo(run.x);
  });
  it('burns too hard only while a key is down, also when the window is left meanwhile', () => {
    const session = flying(), run = runOf(session);
    show(session);
    for (const [end, name] of [[() => fireEvent.keyUp(window, { key: 'ArrowUp' }), 'keyup'], [() => fireEvent.blur(window), 'blur']] as const) {
      fireEvent.keyDown(window, { key: 'ArrowUp' });
      expect(run.overburn).toBe(true);
      end();
      expect(run.overburn, name).toBe(false);
    }
    const button = screen.getByTestId('overburn');
    fireEvent.keyDown(button, { key: ' ' });
    expect(run.overburn).toBe(true);
    fireEvent.keyUp(button, { key: ' ' });
    expect(run.overburn).toBe(false);
  });
});

it('opens on a run that was under way, waits for the player, and rings nobody up', () => {
  const { state } = flying(), session = new Session(state, [], true);
  expect(session.view).toBe('burn');
  expect(session.call).toBeNull();
  show(session);
  fireEvent.click(screen.getByTestId('go-on'));
  expect(session.speed).toBe(1);
});

it('says what is left once the dust has settled, and goes home', () => {
  const session = flying(5000), run = runOf(session);
  expect(run.phase).toBe('crash');
  run.since = CRASH_TICKS;
  show(session);
  expect(screen.getByTestId('after').textContent).toMatch(/is broken|held/);
  fireEvent.click(screen.getByTestId('home'));
  expect(session.state.burn.run).toBeNull();
  expect(session.view).toBe('rock');
});

describe('a run on the clock', () => {
  it('goes at the usual speed, also when the game was at Fast, which it will be again', () => {
    const far = [1, 2].map((speed) => { const session = flying(); session.setSpeed(speed as 1 | 2); for (let n = 0; n < 30; n += 1) session.advance(1 / 30); expect(session.speed).toBe(speed); return runOf(session).far; });
    expect(far[1]).toBeCloseTo(far[0] ?? 0);
  });
  it('has a menu, which stops it and lets go of the engines', () => {
    const session = flying(), run = runOf(session), Top = burnView.Top ?? (() => null), all = (): ReactElement => <><Top session={session} /><burnView.Panel session={session} /></>, { rerender } = render(all());
    fireEvent.pointerDown(screen.getByTestId('overburn'), { pointerId: 1, clientX: 100 });
    expect(run.overburn).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    rerender(all());
    expect(session.menu).toBe(true);
    expect(run.overburn).toBe(false);
    const { far } = run;
    session.advance(0.1);
    expect(run.far).toBe(far);
  });
});

describe('two fingers at once', () => {
  const slide = (session: Session, from: number, to: number, phase: 'move' | 'drop' = 'move'): void => { burnView.drag?.(session, null as never, { from: { x: from, y: 0 }, to: { x: to, y: 0 }, held: null, phase }); };
  const button = (): HTMLElement => screen.getByTestId('overburn');
  it('leaves the wheel with whoever has it, and hands it on without a jump', () => {
    const session = flying(), run = runOf(session);
    session.send({ type: 'steer', across: 0 });
    show(session);
    slide(session, 100, 100);
    slide(session, 100, 160);
    expect(run.aim).toBe(90);
    // The other thumb burns, and wobbles.
    fireEvent.pointerDown(button(), { pointerId: 2, clientX: 200 });
    fireEvent.pointerMove(button(), { pointerId: 2, clientX: 120 });
    expect(run.overburn).toBe(true);
    expect(run.aim).toBe(90);
    slide(session, 100, 160, 'drop');
    fireEvent.pointerMove(button(), { pointerId: 2, clientX: 119 });
    expect(run.aim).toBe(90);
    fireEvent.pointerMove(button(), { pointerId: 2, clientX: 79 });
    expect(run.aim).toBeCloseTo(30);
    // Now the picture has to wait.
    slide(session, 100, 100);
    slide(session, 100, 20);
    expect(run.aim).toBeCloseTo(30);
  });
  it('lets one finger steer while another only holds the button', () => {
    const session = flying(), run = runOf(session);
    session.send({ type: 'steer', across: 0 });
    show(session);
    fireEvent.pointerDown(button(), { pointerId: 2, clientX: 200 });
    fireEvent.pointerMove(button(), { pointerId: 2, clientX: 203 });
    slide(session, 100, 100);
    slide(session, 100, 40);
    expect(run.aim).toBeCloseTo(-90);
  });
  it('loses nothing of a quick swipe, which comes as one long step', () => {
    const session = flying(), run = runOf(session);
    session.send({ type: 'steer', across: 0 });
    show(session);
    slide(session, 100, 160);
    expect(run.aim).toBeCloseTo(90);
    slide(session, 100, 160, 'drop');
    fireEvent.pointerDown(button(), { pointerId: 2, clientX: 200 });
    fireEvent.pointerMove(button(), { pointerId: 2, clientX: 140 });
    expect(run.aim).toBeCloseTo(0);
  });
  it('minds only the finger that pressed the button first', () => {
    const session = flying(), run = runOf(session);
    session.send({ type: 'steer', across: 0 });
    show(session);
    fireEvent.pointerDown(button(), { pointerId: 2, clientX: 200 });
    fireEvent.pointerDown(button(), { pointerId: 3, clientX: 140 });
    fireEvent.pointerMove(button(), { pointerId: 3, clientX: 100 });
    fireEvent.pointerUp(button(), { pointerId: 3 });
    expect(run.aim).toBe(0);
    expect(run.overburn).toBe(true);
    fireEvent.pointerUp(button(), { pointerId: 2 });
    expect(run.overburn).toBe(false);
  });
});
