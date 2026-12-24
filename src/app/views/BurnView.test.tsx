import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CRASH_TICKS, type Run } from '@game/ram';
import { STEADY, fly, ready } from '../../../tests/balance/rammer';
import { Session } from '../Session';
import { burnView } from './BurnView';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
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
