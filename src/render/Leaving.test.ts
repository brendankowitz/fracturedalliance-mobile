import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { posts } from '@game/storm';
import { colonyAt, type GameState } from '@game/state';
import { NEW_TALE } from '@game/tale';
import { wayTo } from './Courthouse';
import { boatAt, windowsLit } from './Leaving';

const stormed = (contract: '5a' | '5b'): GameState => { const state = newGame(contract, 3, { ...PLAIN, tale: NEW_TALE }); Object.assign(state.storm, { phase: 'guard', how: 'stormed' }); return state; };
it('leaves the lights on for whoever asked, and puts them out one after another for whoever storms it', () => {
  const quiet = newGame('5a', 3, { ...PLAIN, tale: NEW_TALE }), all = windowsLit(quiet), ships = stormed('5a'), missiles = stormed('5b');
  Object.assign(quiet.storm, { phase: 'open', how: 'asked' });
  expect(windowsLit(quiet)).toBe(all);
  const seen: number[] = [];
  for (; ships.storm.guards > 0; ships.storm.guards -= 1) seen.push(windowsLit(ships));
  expect(seen[0]).toBe(all);
  expect(seen.every((lit, n) => lit > 0 && lit <= (seen[n - 1] ?? all))).toBe(true);
  ships.storm.phase = 'open';
  expect(windowsLit(ships)).toBe(0);
  const court = colonyAt(missiles, missiles.storm.rock ?? NaN);
  expect(windowsLit(missiles)).toBe(all);
  if (court !== undefined) court.buildings = court.buildings.filter(({ kind }) => kind !== 'shield');
  expect(posts(missiles)).toBeGreaterThan(0);
  expect(windowsLit(missiles)).toBeLessThan(all);
});
it('sends the boats off one after another, nose first, and away over the edge', () => {
  expect(boatAt(0, 0)).toBeNull();
  expect(boatAt(0, 60)).toBeNull();
  const first = boatAt(0, 5), second = boatAt(1, 5);
  expect(first !== null && second !== null && first.x > second.x).toBe(true);
  for (let t = 1.3; t < 8; t += 0.1) {
    const now = boatAt(0, t), next = boatAt(0, t + 0.05);
    if (now === null || next === null) continue;
    expect(next.x).toBeGreaterThan(now.x);
    expect(Math.cos(now.heading)).toBeGreaterThan(0);
  }
  expect(boatAt(0, 8.1)?.x).toBeGreaterThan(300);
});
it('takes the stairs, and nothing else, from one floor to the other', () => {
  const hall = { floor: 'up', x: 0, y: 0 } as const, archive = { floor: 'down', x: 1, y: 1 } as const, way = wayTo(hall, archive);
  expect(wayTo(hall, { floor: 'up', x: 2, y: 0 })).toHaveLength(1);
  expect(way.map(({ floor }) => floor)).toEqual(['up', 'down', 'down', 'down']);
  expect(way.at(-1)).toBe(archive);
});
