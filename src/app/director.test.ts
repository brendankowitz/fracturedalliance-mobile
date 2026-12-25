import { expect, it } from 'vitest';
import { TAU, turnBetween } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { lookOf, WAR } from '@game/hulls';
import { ALTITUDE, inPicture } from '@game/raid';
import type { GameEvent } from '@game/systems';
import { ACT_NAMES, CEILING, Show } from './director';

const HERE = (): boolean => true;
/** The acts of so many rounds, with a look at every tick. */
function watch(show: Show, rounds: number, each: (tick: number, events: readonly GameEvent[]) => void = () => undefined): string[] {
  const acts: string[] = [];
  let last: string | null = null, events: readonly GameEvent[] = [];
  for (let tick = 0; ; tick += 1) {
    if (show.act !== null && show.act !== last) { if (acts.length === rounds * ACT_NAMES.length) return acts; acts.push(show.act); }
    last = show.act;
    each(tick, events);
    events = show.step(HERE);
    if (tick > rounds * 400 * TICKS_PER_SECOND) throw new Error(`Stuck after ${acts.join(', ')}`);
  }
}

it('plays every act, and then all of them again in another order, in three to five minutes', () => {
  const show = new Show(3);
  let ends = 0;
  const acts = watch(show, 3, (tick) => { ends = tick; });
  expect(acts.slice(0, 7)).toEqual(ACT_NAMES);
  for (const round of [1, 2]) expect([...acts.slice(round * 7, round * 7 + 7)].sort()).toEqual([...ACT_NAMES].sort());
  expect(acts.slice(7, 14)).not.toEqual(ACT_NAMES);
  acts.forEach((act, n) => { expect(act).not.toBe(acts[n - 1]); });
  expect(ends / 3 / TICKS_PER_SECOND).toBeGreaterThan(180);
  expect(ends / 3 / TICKS_PER_SECOND).toBeLessThan(300);
});

it('sends the first ships within four seconds', () => {
  const show = new Show(5);
  for (let n = 0; n < 4 * TICKS_PER_SECOND; n += 1) show.step(HERE);
  expect(show.state.rocks[0].ships.some(({ x }) => Math.abs(x) < 195)).toBe(true);
});

it('never cuts: ships only come and go at the sides, turn in curves, and keep below the name of the game', () => {
  for (const seed of [1, 2, 3]) {
    const show = new Show(seed), { state } = show, was = new Map<number, { x: number; y: number; heading: number }>();
    let day = state.tick;
    watch(show, 2, (_tick, events) => {
      const [{ ships, buildings, missiles, rockets }] = state.rocks, here = new Set(ships.map(({ id }) => id));
      expect(state.result).toBe(null);
      expect(state.tick - day).toBeLessThan(2);
      day = state.tick;
      for (const ship of ships) {
        const before = was.get(ship.id);
        if (before === undefined) expect(Math.abs(ship.x)).toBeGreaterThan(300);
        else {
          expect(Math.abs(ship.x - before.x) + Math.abs(ship.y - before.y)).toBeLessThan(14);
          expect(Math.abs(turnBetween(before.heading, ship.heading))).toBeLessThan(TAU / 40);
        }
        if (Math.abs(ship.x) < 230) expect(inPicture(ship, ALTITUDE).y).toBeGreaterThan(CEILING + WAR[lookOf(ship)].size);
        was.set(ship.id, { x: ship.x, y: ship.y, heading: ship.heading });
      }
      for (const [id, { x }] of was) if (!here.has(id)) { if (!events.some((event) => event.type === 'shipDown' && event.ship === id)) expect(Math.abs(x)).toBeGreaterThan(300); was.delete(id); }
      for (const missile of missiles) if (missile.age > 0 && Math.abs(missile.x) < 230) expect(inPicture(missile, missile.high).y).toBeGreaterThan(CEILING);
      for (const rocket of rockets) if (rocket.age > 0) expect(inPicture(rocket, ALTITUDE).y).toBeGreaterThan(CEILING);
      expect(buildings.some(({ kind }) => kind === 'command')).toBe(true);
    });
  }
});

it('has the hauler come and go in one piece too, and never through a battle', () => {
  for (const idle of [false, true]) {
    const show = new Show(2);
    let was: { x: number; y: number } | null = null, docked = 0;
    show.idle = idle;
    watch(show, 2, () => {
      const pose = show.look(0, true).hauler;
      if (pose !== null && was !== null) expect(Math.abs(pose.x - was.x) + Math.abs(pose.y - was.y)).toBeLessThan(14);
      else if (pose !== null || was !== null) expect(Math.abs((pose ?? was)?.x ?? 0)).toBeGreaterThan(370);
      if (pose !== null) expect(show.state.rocks[0].ships).toEqual([]);
      if (pose?.thrust === 0) docked += 1;
      was = pose;
    });
    expect(docked).toBeGreaterThan(15 * TICKS_PER_SECOND);
  }
});

it('begins each act with everything whole, and burns and mends something in a barrage', () => {
  const show = new Show(8), kinds = new Map<string, number>();
  let last: string | null = null, burned = 0;
  watch(show, 2, () => {
    const { buildings } = show.state.rocks[0];
    if (show.act !== last && show.act !== null && kinds.size > 0) expect(buildings.filter(({ hurt }) => hurt)).toEqual([]);
    if (show.act !== null) kinds.set(show.act, buildings.length);
    if (show.act === 'barrage') burned = Math.max(burned, show.state.barrage.fires.length);
    last = show.act;
  });
  expect(burned).toBeGreaterThan(0);
});

it('has somebody else hit each time, and not always the vault', () => {
  const show = new Show(3), hits: string[] = [], kinds = new Map(show.state.rocks[0].buildings.map(({ cell, kind }) => [cell, kind]));
  watch(show, 6, (_tick, events) => { for (const event of events) if ((event.type === 'hit' || event.type === 'destroyed') && show.act !== 'barrage') hits.push(kinds.get(event.cell) ?? 'silo'); });
  expect(hits.length).toBeGreaterThan(12);
  expect(hits.filter((kind) => kind === 'vault').length).toBeLessThan(hits.length / 8);
  expect(new Set(hits).size).toBeGreaterThan(6);
});

it('grows nothing in ten rounds', () => {
  const show = new Show(4), sizes: number[] = [];
  let last: string | null = null;
  watch(show, 10, () => {
    if (last !== null && show.act === null) sizes.push(JSON.stringify(show.state).length);
    last = show.act;
  });
  expect(sizes.length).toBe(70);
  expect(Math.max(...sizes.slice(-14))).toBeLessThan(Math.max(...sizes.slice(0, 14)) * 1.1);
}, 60_000);

it('waits for the pictures of an act, and goes on without it when they never come', () => {
  const show = new Show(2), acts: string[] = [];
  for (let n = 0; n < 420 * TICKS_PER_SECOND; n += 1) {
    const before = show.act;
    show.step((sheets) => !sheets.includes('contempt'));
    if (show.act !== null && show.act !== before) acts.push(show.act);
  }
  expect(acts.slice(0, 6)).toEqual(ACT_NAMES.filter((name) => name !== 'contempt'));
  expect(acts.length).toBeGreaterThan(11);
  expect(acts).not.toContain('contempt');
});

it('shows nobody fighting to whoever wants less movement, also from the middle of a battle', () => {
  const show = new Show(6);
  for (let n = 0; n < 8 * TICKS_PER_SECOND; n += 1) show.step(HERE);
  show.calm = true;
  const held: (readonly string[])[] = [];
  show.step((sheets) => { held.push(sheets); return true; });
  // The pictures of the battle may go.
  expect(held).toEqual([[]]);
  for (let n = 0; n < 100 * TICKS_PER_SECOND; n += 1) {
    show.step(HERE);
    const [{ ships, missiles, shots }] = show.state.rocks;
    expect(ships.length + missiles.length + shots.length + show.look(0, true).passers.length + show.look(0, true).dusk).toBe(0);
  }
});

it('lets the last freighter of the dusk out of the picture before the act ends', () => {
  for (const seed of [3, 4, 5, 6]) {
    const show = new Show(seed);
    let before: number[] = [], act: string | null = null;
    watch(show, 1, () => {
      const passers = show.look(0, true).passers.map(({ x }) => Math.abs(x));
      if (act !== null && show.act === null) expect(before.every((x) => x > 300), `seed ${seed}, ${act}`).toBe(true);
      before = passers; act = show.act;
    });
  }
});
it('leaves longer pauses once nobody has touched the phone for a while', () => {
  const quiet = (idle: boolean): number => {
    const show = new Show(9);
    let ticks = 0;
    show.idle = idle;
    watch(show, 1, () => { if (show.act === null) ticks += 1; });
    return ticks;
  };
  expect(quiet(true)).toBeGreaterThan(quiet(false) * 2);
});

it('never gives a building that is put up again the number of another', () => {
  const show = new Show(4), ids = show.state.rocks[0].buildings.map(({ id }) => id);
  expect(show.state.nextId).toBeGreaterThan(Math.max(...ids));
});
