import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { NEW_TALE, type Tale } from '@game/tale';
import { isSour, Mood } from './Trust';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));

/** What is said of somebody whose trust has run out, whatever has been settled with them since. */
function said(who: 'kryll' | 'grund', settled: Partial<Tale>): string {
  const state = newGame('7', 3, { ...PLAIN, tale: { ...NEW_TALE, ...settled } });
  state.relations.trust[who] = 0;
  const { container, unmount } = render(<Mood state={state} who={who} />), words = container.textContent;
  expect(screen.queryByRole('img') === null).toBe(words === 'With us' || words === 'Gone');
  expect(isSour(state, who)).toBe(words === 'TrustHostile');
  unmount();
  return words;
}
it('counts trust until it is settled, and then says who is with us and who is gone', () => {
  expect([said('kryll', {}), said('kryll', { vex: 'asked' }), said('kryll', { vex: 'stormed' })]).toEqual(['TrustHostile', 'With us', 'Gone']);
  expect([said('grund', { vex: 'asked' }), said('grund', { elder: 'asked' }), said('grund', { elder: 'pushed' })]).toEqual(['TrustHostile', 'With us', 'Gone']);
});
