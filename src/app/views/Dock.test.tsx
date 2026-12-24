import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { CONTRACT_STORY } from '../../story/contracts';
import { Session } from '../Session';
import { Dock } from './Dock';

beforeEach(() => { document.body.innerHTML = '<div class="play"><div class="spacer"></div></div>'; vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 400)); });
afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

/** The dock with an empty fighter on it, and a rack that is being dragged over it. */
function dragging(): { readonly session: Session; readonly again: () => void; readonly rack: HTMLElement } {
  const session = new Session(newGame('5a', 4), [...CONTRACT_STORY['5a'].opening, ...CONTRACT_STORY['5a'].mid].map(({ id }) => id), true), { rerender } = render(<Dock session={session} />), again = (): void => { rerender(<Dock session={session} />); };
  fireEvent.click(screen.getByRole('button', { name: 'New ship' }));
  const rack = screen.getByRole('button', { name: /^Rack/ });
  fireEvent.pointerDown(rack, { clientX: 10, clientY: 500, pointerType: 'touch' });
  fireEvent.pointerMove(rack, { clientX: 100, clientY: 200, pointerType: 'touch' });
  return { session, again, rack };
}
const taken = (): number => screen.queryAllByRole('button', { name: 'Take off Rack' }).length;

it('puts a part on the ship that it is let go over', () => {
  const { rack } = dragging(), before = taken();
  expect(document.querySelector('.held')).not.toBeNull();
  fireEvent.pointerUp(rack, { clientX: 100, clientY: 200 });
  expect(taken()).toBe(before + 1);
});
it('drops the part when the menu opens under the finger, and does not give it back', () => {
  const { session, again, rack } = dragging(), before = taken();
  session.menu = true;
  again();
  expect(document.querySelector('.held')).toBeNull();
  fireEvent.pointerMove(rack, { clientX: 110, clientY: 210 });
  session.menu = false;
  again();
  fireEvent.pointerMove(rack, { clientX: 120, clientY: 210 });
  fireEvent.pointerUp(rack, { clientX: 120, clientY: 210 });
  expect(taken()).toBe(before);
  expect(document.querySelector('.held')).toBeNull();
});
it('drops it also when the finger keeps still until the menu or a call has closed again', () => {
  for (const cover of ['menu', 'call'] as const) {
    const { session, again, rack } = dragging(), before = taken();
    if (cover === 'menu') session.menu = true; else session.call = { id: 'hello' } as unknown as Session['call'];
    again();
    session.menu = false;
    session.call = null;
    again();
    expect(document.querySelector('.held')).toBeNull();
    fireEvent.pointerUp(rack, { clientX: 100, clientY: 200 });
    fireEvent.click(rack);
    expect(taken()).toBe(before);
    cleanup();
  }
});
it('lights up the ship under the part, without the class that lays a screen over everything', () => {
  dragging();
  expect(document.querySelector('.plan')?.className).toBe('plan aimed');
  expect(document.querySelector('.over')).toBeNull();
});
