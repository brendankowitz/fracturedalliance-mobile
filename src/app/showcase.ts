/** The colony behind the title: busy, well guarded, and about to be raided. */
import { CELLS, turnBetween } from '@game/board';
import { fits } from '@game/colony';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { newGame } from '@game/newGame';
import { newBuilding, type GameState } from '@game/state';
import { step } from '@game/step';
import type { GameEvent } from '@game/systems';

const STANDING: readonly Kind[] = ['mine', 'mine', 'mine', 'water', 'refinery', 'solar', 'solar', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'life', 'turret', 'turret', 'turret', 'vault', 'shield'];
export const SHOWCASE_DAYS = 32;

export function showcase(): GameState {
  const state = newGame('2', 11), [anvil] = state.rocks;
  anvil.people = 16;
  STANDING.forEach((kind, n) => {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell)), cell = open[(n * 5) % open.length];
    if (cell !== undefined) anvil.buildings.push(newBuilding(100 + n, kind, cell, BUILD_TICKS));
  });
  // The hauler stays where it is, because its way in and out goes behind the name of the game.
  state.rules = { ...state.rules, haulerStays: state.rules.haulerEvery };
  state.tick = 21 * DAY - 60;
  return state;
}

/** Higher than this on the rock's ground, a ship is on its way behind the name of the game. */
export const CEILING = -210;
/** Where a ship that climbs is turned back, and how fast. It has to win from the course the game sets. */
const LOW = -90, TURN = 0.3;

/** One tick behind the title. Raiders come in from the sides and leave by them, below the name of the game. */
export function stepShowcase(state: GameState): GameEvent[] {
  const events = step(state), [{ ships }] = state.rocks;
  // They were put above the rock. Every other one now comes from the left, and the rest from the right.
  if (events.some(({ type }) => type === 'raid')) {
    ships.filter(({ side }) => side !== 'us').forEach((ship, n) => {
      const from = n % 2 === 0 ? -1 : 1;
      Object.assign(ship, { x: -ship.y * from, y: 40 + 60 * n, heading: from < 0 ? 0 : Math.PI });
    });
  }
  for (const ship of ships) {
    const out = ship.mode === 'leave', climbs = ship.y < LOW && Math.sin(ship.heading) < 0;
    if (!out && !climbs) continue;
    const side = out ? (ship.x < 0 ? Math.PI : 0) : Math.cos(ship.heading) < 0 ? Math.PI * 0.8 : Math.PI * 0.2;
    ship.heading += Math.max(-TURN, Math.min(TURN, turnBetween(ship.heading, side)));
  }
  return events;
}
