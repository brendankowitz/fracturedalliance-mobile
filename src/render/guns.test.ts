import { Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { ground, TAU, type Point } from '@game/board';
import { inPicture, muzzle } from '@game/raid';
import { newBuilding } from '@game/state';
import { TURRETS, type TurretKind } from '@game/turrets';
import { GUN_HEADINGS, type Art } from './art';
import { gunOf, headOf, muzzlesOf, pointHead, type Gun } from './guns';

const gun = (kind: TurretKind): Gun => { const known = gunOf(kind); if (known === undefined) throw new Error(kind); return known; };
const KINDS = Object.keys(TURRETS) as TurretKind[];

describe('A turret head', () => {
  it('is never tilted, however slowly it turns: it only goes on to the next picture', () => {
    const pictures = Array.from({ length: GUN_HEADINGS }, () => new Texture()), art = { turning: () => pictures } as unknown as Art;
    for (const kind of KINDS) {
      const head = headOf(gun(kind)), seen: Texture[] = [];
      for (let n = 0; n < 7200; n += 1) {
        pointHead(head, art, gun(kind), (n / 7200) * TAU);
        expect(head.rotation).toBe(0);
        expect(head.x).toBeCloseTo(0, 9); expect(head.y).toBeCloseTo(0, 9);
        if (seen.at(-1) !== head.texture) seen.push(head.texture);
      }
      // Every picture once, in order, and the first again at the end.
      expect(seen).toEqual([...pictures, pictures[0]]);
    }
  });
});

const apart = (a: Point | undefined, b: Point | undefined): number => (a === undefined || b === undefined ? Infinity : Math.hypot(a.x - b.x, a.y - b.y));

describe('The barrels', () => {
  it('end where the rounds start, at every heading', () => {
    const cell = 8, at = inPicture(ground(cell));
    for (const kind of KINDS) for (let n = 0; n < 720; n += 1) {
      const turret = { ...newBuilding(1, kind, cell, 0), aim: (n / 720) * TAU }, ends = muzzlesOf(gun(kind), turret.aim);
      for (const end of ends) {
        // It alternates by the parity of this.
        turret.hits = 1 - turret.hits;
        const from = muzzle(turret, TURRETS[kind]);
        // Where the picture was baked they are the same. In between, the picture is half a step of 5 degrees off at most.
        expect(apart(end, { x: from.x - at.x, y: from.y - at.y }), `${kind} at ${n / 2}`).toBeLessThan(n % 10 === 0 ? 1e-6 : 1.5);
      }
    }
  });
  it('move by less than three pixels when the next picture takes over', () => {
    for (const kind of KINDS) {
      let before = muzzlesOf(gun(kind), 0);
      for (let n = 1; n <= 7200; n += 1) {
        const now = muzzlesOf(gun(kind), (n / 7200) * TAU);
        now.forEach((end, k) => { expect(apart(end, before[k]), `${kind} at ${n / 20}`).toBeLessThan(3); });
        before = now;
      }
    }
  });
  it('belong to turrets alone', () => { expect(gunOf('mine')).toBeUndefined(); });
});
