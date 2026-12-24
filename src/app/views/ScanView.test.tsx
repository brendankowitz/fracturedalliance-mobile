import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { addColony, beltRock, homes, siteOf, type BeltRock } from '@game/belt';
import { newGame } from '@game/newGame';
import { newColony, type GameState } from '@game/state';
import type { BeltMap } from '@render/Map';
import { Session } from '../Session';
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
  scanView.drag?.(session, { rockAt: ({ x }: { x: number }) => x } as unknown as BeltMap, { from: { x: from, y: 0 }, to: { x: to, y: 0 }, held: from, phase: 'drop' });
}
function panel(session: Session, rock: number, from: number | null = null): ReturnType<typeof render> { session.looks.map = { rock, from, pull: null }; return render(<scanView.Panel session={session} />); }

it('does what its hint says: a line to a rock that we could settle asks about settling it', () => {
  for (const find of [true, false]) {
    const state = newGame('3a', 6), rock = violet(state);
    state.belt.mines = []; state.rocks[0].people = 12; state.credits = 2000; rock.seen = true; rock.find = find;
    expect(scanView.hint?.(state)).toBe(`Pull a line from Anvil to ${rock.name} to settle it.`);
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
