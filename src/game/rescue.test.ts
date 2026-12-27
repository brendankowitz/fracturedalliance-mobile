import { describe, expect, it } from 'vitest';
import { distance, type Point } from './board';
import { createRng, mixSeed } from './rng';
import { BOAT, DOCK, HULL, isLit, lampOf, newRescue, SIDE, stepRescue, TOP, type Kindness, type Piece, type Rescue, type RescueEvent } from './rescue';

type Thumb = (r: Rescue) => Point | null;
const SEEDS = Array.from({ length: 40 }, (_, n) => n * 7919 + 3), FRAME = 1 / 60;
const toward = (r: Rescue, to: Point, hard = 1): Point => { const x = to.x - r.ship.x, y = to.y - r.ship.y, far = Math.max(1, distance(r.ship, to)); return { x: x / far * hard, y: y / far * hard }; };

/** Toward a place, but round whatever lies in between. */
function round(r: Rescue, to: Point, hard = 1): Point {
  const { ship } = r, far = Math.max(1, distance(to, ship)), dx = (to.x - ship.x) / far, dy = (to.y - ship.y) / far;
  const met = r.pieces.map((p) => ({ p, ahead: (p.x - ship.x) * dx + (p.y - ship.y) * dy, off: (p.x - ship.x) * dy - (p.y - ship.y) * dx })).filter(({ p, ahead, off }) => ahead > 0 && ahead < Math.min(far + p.r, 150) && Math.abs(off) < p.r + HULL).sort((a, b) => a.ahead - b.ahead)[0];
  if (met === undefined) return toward(r, to, hard);
  // On the way up the side with more room, and else the shorter way.
  const side = met.p.r > 40 && dy < -0.5 ? (met.p.x > 0 ? -1 : 1) : ship.x < met.p.x ? -1 : 1, on = met.p.r + HULL + 14;
  return toward(r, Math.abs(dy) > 0.5 ? { x: met.p.x + side * on, y: met.p.y } : { x: met.p.x, y: met.p.y + on });
}
/**
 * Somebody with a clumsy thumb: they look up only three times a second, push up to 25 degrees wrong, and know nothing but
 * this: behind the big pieces it is dark, and one hides there while the warship goes by.
 */
function clumsy(seed: number): Thumb {
  const rng = createRng(mixSeed(seed, 5));
  let until = 0, last: Point | null = null, behind: Piece | null = null;
  return (r) => {
    if (r.time < until) return last;
    until = r.time + 0.28 + rng.next() * 0.14;
    const { ship, guard } = r, dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y }, left = distance(dock, ship), wrong = (rng.next() - 0.5) * 2 * (left < 90 ? 0.2 : 0.44);
    let push: Point | null;
    if (r.phase !== 'fly') push = { x: 0, y: 1 };
    else {
      const lamp = lampOf(guard);
      const dark = (p: Piece): Point => { const on = p.r + HULL + 8, far = distance(p, lamp); return { x: p.x + (p.x - lamp.x) / far * on, y: p.y + (p.y - lamp.y) / far * on }; }, way = (p: Piece): number => distance(dark(p), ship);
      // Once they have picked a piece they stay with it until the warship has gone by.
      behind = (guard.lamp || (guard.here && behind === null)) && left > 110 ? behind ?? r.pieces.filter((p) => p.r > 40 && way(p) < 190).sort((a, b) => way(a) - way(b))[0] ?? null : null;
      push = behind === null ? round(r, dock, left < 110 ? 0.36 : 1) : way(behind) < 14 ? null : round(r, dark(behind), Math.min(1, way(behind) / 45));
    }
    last = push === null ? null : { x: push.x * Math.cos(wrong) - push.y * Math.sin(wrong), y: push.x * Math.sin(wrong) + push.y * Math.cos(wrong) };
    return last;
  };
}
/** Flies straight there, as if there were no light. */
const heedless: Thumb = (r) => {
  const dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y };
  return r.phase !== 'fly' ? null : distance(dock, r.ship) < 90 ? toward(r, dock, 0.35) : round(r, dock);
};

function fly(seed: number, kindness: Kindness, thumb: Thumb, dt = FRAME): { readonly r: Rescue; readonly events: RescueEvent[] } {
  const r = newRescue(seed, kindness), events: RescueEvent[] = [];
  while (r.phase !== 'done' && r.phase !== 'lost' && r.time < 200) events.push(...stepRescue(r, thumb(r), dt));
  return { r, events };
}
const share = (kindness: Kindness, thumb: (seed: number) => Thumb): number => SEEDS.filter((seed) => fly(seed, kindness, thumb(seed)).r.phase === 'done').length / SEEDS.length;

describe('the rescue', () => {
  it('can be flown by a clumsy thumb, and more surely when it has grown kinder', () => {
    const shares = [share(0, clumsy), share(1, clumsy), share(2, clumsy)];
    expect(shares[0]).toBeGreaterThan(0.8);
    expect(shares[1]).toBeGreaterThan(0.95);
    expect(shares[2]).toBe(1);
  });
  it('takes about a minute', () => {
    const times = SEEDS.map((seed) => fly(seed, 0, clumsy(seed)).r).filter(({ phase }) => phase === 'done').map(({ time }) => time).sort((a, b) => a - b);
    expect(times[Math.floor(times.length / 2)]).toBeGreaterThan(42);
    expect(times[Math.floor(times.length / 2)]).toBeLessThan(75);
  });
  it('is a gamble for whoever flies as if there were no light, however well, until it is at its kindest', () => {
    expect(share(0, () => heedless)).toBeLessThan(0.65);
    expect(share(2, () => heedless)).toBe(1);
  });
  it('comes out much the same on a slow phone', () => {
    expect(SEEDS.filter((seed) => fly(seed, 0, clumsy(seed), 1 / 20).r.phase === 'done').length / SEEDS.length).toBeGreaterThan(0.65);
  });
  it('is dark behind every big piece, wherever the warship is', () => {
    for (const seed of SEEDS) {
      const r = newRescue(seed, 0);
      for (const piece of r.pieces.filter(({ r: size }) => size > 40)) {
        const behind = { x: piece.x, y: piece.y + piece.r + HULL };
        for (let x = -140; x <= 140; x += 20) {
          Object.assign(r.guard, { lamp: true, x: piece.x + x, y: piece.y - 260, heading: 0 });
          const lamp = lampOf(r.guard);
          r.guard.aim = Math.atan2(behind.y - lamp.y, behind.x - lamp.x);
          expect(isLit(r, behind)).toBe(false);
        }
      }
    }
  });
  it('leaves room to pass every row', () => {
    for (const seed of SEEDS) for (const piece of newRescue(seed, 0).pieces.filter(({ r }) => r > 40)) {
      const others = newRescue(seed, 0).pieces.filter((p) => p !== piece), free = [-1, 1].some((side) => {
        const edge = piece.x + side * piece.r, room = side === 1 ? SIDE + HULL - edge : edge + SIDE + HULL;
        return room > 4 * HULL && others.every((p) => distance(p, { x: edge + side * 26, y: piece.y }) > p.r + HULL);
      });
      expect(free).toBe(true);
    }
  });
  it('asks for a gentle hand at the hatch, and only pushes back when it does not get one', () => {
    const r = newRescue(1, 0), events: RescueEvent[] = [];
    Object.assign(r.ship, { x: 0, y: BOAT.y + DOCK.y + 90 });
    while (!events.includes('hard') && r.time < 8) events.push(...stepRescue(r, { x: 0, y: -1 }, FRAME));
    expect(events).toContain('hard');
    expect(r.phase).toBe('fly');
    while (r.phase === 'fly' && r.time < 20) events.push(...stepRescue(r, { x: 0, y: -0.35 }, FRAME));
    expect(r.phase).toBe('aboard');
  });
  it('has an upper edge just above the wreck, and a way back from there', () => {
    for (const x of [-130, 90, 150]) {
      const r = newRescue(1, 2);
      Object.assign(r.ship, { x, y: BOAT.y + 200 });
      while (r.time < 60) stepRescue(r, { x: 0, y: -1 }, FRAME);
      expect(r.phase).toBe('fly');
      expect(r.ship.y).toBeCloseTo(TOP);
      const dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y }, aside = r.ship.x < 0 ? -110 : 110;
      while (r.ship.y < dock.y + 30 && r.time < 80) stepRescue(r, toward(r, { x: aside, y: r.ship.y + (Math.abs(r.ship.x) < 90 ? 0 : 50) }), FRAME);
      while (r.phase === 'fly' && r.time < 95) stepRescue(r, toward(r, dock, 0.35), FRAME);
      expect(r.phase).toBe('aboard');
    }
  });
  it('never lets in whoever keeps pushing with all their might, until it has grown kinder', () => {
    const ram = (kindness: Kindness, hard: number): Rescue => {
      const r = newRescue(1, kindness);
      Object.assign(r, { next: 999 });
      Object.assign(r.ship, { x: 0, y: BOAT.y + DOCK.y + 90 });
      while (r.phase === 'fly' && r.time < 30) stepRescue(r, { x: 0, y: -hard }, FRAME);
      return r;
    };
    expect(ram(0, 1).phase).toBe('fly');
    expect(ram(0, 0.9).phase).toBe('fly');
    expect(ram(0, 0.7).phase).toBe('aboard');
    expect(ram(0, 0.4).phase).toBe('aboard');
    expect(ram(1, 1).phase).toBe('aboard');
    expect(ram(2, 1).phase).toBe('aboard');
  });
  it('throws us off after a hard knock, and holds nobody for a second', () => {
    const r = newRescue(1, 0), dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y };
    Object.assign(r.ship, { x: 0, y: dock.y + 90 });
    while (!stepRescue(r, { x: 0, y: -1 }, FRAME).includes('hard') && r.time < 8);
    const from = r.time;
    let far = 0;
    while (r.holding === 0 && r.time < 12) { stepRescue(r, { x: 0, y: -0.35 }, FRAME); far = Math.max(far, distance(r.ship, dock)); }
    expect(r.time - from).toBeGreaterThan(1);
    expect(far).toBeGreaterThan(18);
  });
  it('ends with the empty wreck destroyed and us away from it, also when nobody touches it any more', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const r = newRescue(seed, 0), events: RescueEvent[] = [];
      Object.assign(r.ship, { x: 0, y: BOAT.y + DOCK.y + 4 });
      let far = 0;
      while (r.phase !== 'done' && r.time < 60) { const now = stepRescue(r, null, FRAME); events.push(...now); if (now.includes('burst')) far = distance(r.ship, BOAT); }
      expect(events.filter((e) => e !== 'pass' && e !== 'hidden' && e !== 'seen')).toEqual(['near', 'held', 'aboard', 'away', 'found', 'shot', 'shot', 'shot', 'shot', 'burst', 'done']);
      expect(far).toBeGreaterThan(150);
    }
  });
  it('never moves the warship by leaps where it can be seen', () => {
    let finishes = 0;
    for (const seed of SEEDS) for (const kindness of [0, 1, 2] as const) {
      const r = newRescue(seed, kindness), thumb = clumsy(seed);
      let last: { readonly x: number; readonly y: number } | null = null, most = 0;
      while (r.phase !== 'done' && r.phase !== 'lost' && r.time < 200) {
        const boards = r.phase === 'aboard';
        stepRescue(r, thumb(r), FRAME);
        if (boards && r.phase === 'away' && r.guard.here) finishes += 1;
        if (r.guard.here && last !== null) most = Math.max(most, distance(r.guard, last));
        last = r.guard.here ? { x: r.guard.x, y: r.guard.y } : null;
      }
      expect(most).toBeLessThan(8);
    }
    expect(finishes).toBeGreaterThan(30);
  });
  it('is lost to the light and to the air, and to neither at its kindest', () => {
    const idle = (kindness: Kindness): RescueEvent[] => fly(5, kindness, () => null).events;
    expect(SEEDS.some((seed) => fly(seed, 0, heedless).events.at(-1) === 'caught')).toBe(true);
    const r = newRescue(5, 0);
    Object.assign(r, { next: 999 });
    const events: RescueEvent[] = [];
    while (r.phase === 'fly' && r.time < 100) events.push(...stepRescue(r, null, FRAME));
    expect(events).toEqual(['out']);
    expect(idle(2)).not.toContain('caught');
    expect(idle(2)).not.toContain('out');
  });
});
