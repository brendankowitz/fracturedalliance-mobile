/** How a charter begins: the last crew of Anvil goes home, the rock lies dark, and one small ship comes the other way. The last moment of it is the first one of the flight. */
import { Container } from 'pixi.js';
import { cellOf, ground, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import { sizeOf, type Art } from '../art';
import { Bells } from '../Bells';
import { BREATH, FLIGHT } from '../Flight';
import { Lights } from '../Lights';
import { along, DOCK } from '../paths';
import { Turned } from '../Turned';
import { Lamps } from './Lamps';
import { blend, ease, mix, still, type Picture, type Telling } from './tell';

/** When what happens, in seconds. */
const AT = { out: 1.7, casts: 4, gone: 7.3, comes: 7.5, lands: 9.7, walks: 9.6, home: 11.1, lit: 11.1, engines: 12, over: 14.3 } as const;
const NIGHT = 0x3a4478, SHADE = 0x8088b8, WARM = 0xffb45a, NEAR = 0.8;
/** The way up the hill, from the door of the command to under the ship. The last crew goes up it, and the next captain comes down. */
const DOOR: Point = { x: 6, y: 14 }, HILL: Point = { x: 6, y: -104 };
/** How long it takes, how far apart they walk, and how long they are lifted at the end of it. */
const WALK = { crew: 4, takes: 2.6, apart: 0.68, first: -1.45, lifted: 0.8 } as const;
/** Where the small ship comes from, and where it settles: behind the ridge. */
const COMES = [{ x: -330, y: -330 }, { x: -210, y: -290 }, { x: -96, y: -236 }, { x: 10, y: -126 }] as const;
/** With less movement it only hangs there for a while, over the ridge, and then the captain stands on the way down. */
const HANGS = 0.62;

function draw(art: Art): Picture {
  const view = new Container(), rock = new Container(), behind = new Lights(art.glow), floor = new Lights(art.glow), front = new Lights(art.glow);
  const land = still(art, 'home'), command = still(art, 'command'), { x, y } = inPicture(ground(cellOf(2, 2))), lamps = new Lamps(art, 'anvil', sizeOf('home')), bells = new Bells(art);
  const hauler = new Turned(art, 'docking'), scout = new Turned(art, 'scout', 1.15);
  command.position.set(x, y);
  rock.addChild(behind.view, scout.view, land, bells.view, command, lamps.view, floor.view, hauler.view, front.view);
  view.addChild(rock);
  let drawn = 0;
  return {
    view, sky: 'sky-war', middle: FLIGHT.middle,
    draw(age, calm) {
      const day = ease(age, AT.lit + 0.2, AT.over - 0.8), burn = ease(age, AT.engines, AT.engines + 0.9), camp = 1 - ease(age, AT.out, AT.out + 0.5) + ease(age, AT.lit, AT.lit + 0.6);
      const dock = calm ? 1 - ease(age, AT.casts, AT.casts + 1.5) : 1 - ease(age, AT.casts - 0.1, AT.casts + 0.9), tint = blend(NIGHT, 0xffffff, day);
      // Closer and closer, hardly to be seen, and then back until it is as far as in the flight.
      rock.scale.set(calm ? FLIGHT.rock : mix(NEAR * (1 + 0.004 * Math.min(age, AT.engines)), FLIGHT.rock, ease(age, AT.engines - 0.6, AT.over - 0.1)));
      land.tint = command.tint = tint;
      // By day nobody sees the lamps any more, and in the flight there are none.
      lamps.set('camp', camp * (1 - day * day * day));
      lamps.set('dock', dock * 0.46);
      lamps.set('engines', burn * mix(0.85, 0, ease(age, AT.over - 1, AT.over)));
      bells.burn([0, 0.12, 0.24].map((late) => ({ push: FLIGHT.idle * ease(age, AT.engines + late, AT.engines + late + 0.7), idle: false })), calm ? 0 : Math.max(0, age - drawn));
      drawn = age;
      behind.begin();
      floor.begin();
      front.begin();
      // The big ship, and the light that it stands in.
      const left = Math.max(0, age - AT.casts), p = Math.min(1, (left / (AT.gone - AT.casts)) ** 1.8), out = calm ? { ...DOCK, heading: 0, thrust: 0 } : along(DOCK, { x: 120, y: DOCK.y }, { x: 240, y: -232 }, { x: 390, y: -330 }, p);
      hauler.view.visible = calm ? dock > 0 : p < 1;
      hauler.view.alpha = calm ? dock : 1;
      hauler.pose(out.x, out.y, out.heading);
      hauler.body.tint = blend(0x5c669c, 0xd8c8b4, dock);
      if (!calm && p < 1) hauler.burn(front, Math.min(1, left / 0.8), 0);
      if (hauler.view.visible) { const bow = hauler.spot(1.25, 0, 0.35), tail = hauler.spot(-1.1, 0, 0.5); front.spot(bow.x, bow.y, 26, 0xfff0c4, 0.75 * hauler.view.alpha); front.spot(tail.x, tail.y, 13, 0xff5a3c, 0.8 * hauler.view.alpha); }
      floor.beam({ x: DOCK.x, y: DOCK.y + 8 }, { x: HILL.x, y: HILL.y + 8 }, 74, 0xffd68c, 0.2 * dock);
      floor.spot(HILL.x, HILL.y + 4, 90, 0xffd68c, 0.16 * dock);
      // A lantern for each of them, in a row, and the last one has put out the lights.
      for (let n = 0; n < WALK.crew; n += 1) {
        const since = (calm ? 1.4 : age) - WALK.first - n * WALK.apart, up = Math.max(0, since - WALK.takes) / WALK.lifted;
        if (since > 0 && up < 1) walker(floor, mix(DOOR.x, HILL.x, since / WALK.takes), up > 0 ? HILL.y - 70 * up * up : mix(DOOR.y, HILL.y, since / WALK.takes), Math.min(1, since * 3) * (1 - up) * (calm ? dock * camp : 1));
      }
      // The small one, nose first, down behind the ridge.
      const q = 1 - (1 - Math.max(0, Math.min(1, (age - AT.comes) / (AT.lands - AT.comes)))) ** 1.9, come = along(...COMES, calm ? HANGS : q), here = calm ? ease(age, AT.comes, AT.comes + 0.8) * (1 - ease(age, AT.walks, AT.walks + 0.8)) : age > AT.comes ? 1 - ease(age, AT.lit + 1.2, AT.lit + 2.2) : 0;
      scout.view.visible = q > 0 && here > 0;
      scout.view.alpha = calm ? here : 1;
      if (scout.view.visible) {
        scout.pose(come.x, come.y, come.heading);
        scout.body.tint = 0xb8b4d0;
        if (!calm) scout.burn(behind, (1 - q) ** 0.6, 0);
        const lamp = scout.spot(0.5, 0, 0.1), glows = calm ? here : 1 - ease(age, AT.lands - 0.9, AT.lands - 0.3);
        behind.spot(lamp.x, lamp.y, 54, 0xffe0b0, 0.5 * glows);
        front.spot(lamp.x, lamp.y, 16, 0xfff6de, glows * 0.9);
        // What it lights up once it is down.
        if (!calm) behind.spot(4, -160, 130, 0xffc070, 0.34 * here * ease(age, AT.lands - 0.7, AT.lands));
      }
      const down = (age - AT.walks) / (AT.home - AT.walks);
      if (down > 0 && down < 1) walker(floor, mix(HILL.x, DOOR.x, calm ? 0.5 : down), mix(HILL.y - 6, DOOR.y, calm ? 0.5 : down), Math.min(1, down * 6) * Math.min(1, (1 - down) * 6));
      behind.end();
      floor.end();
      front.end();
      return blend(SHADE, 0xffffff, day);
    },
    destroy() { lamps.destroy(); },
  };
}
/** Somebody with a lantern, from as far away as this. */
function walker(lights: Lights, x: number, y: number, much: number): void {
  lights.spot(x, y + 2, 34, WARM, 0.36 * much);
  lights.spot(x, y, 12, 0xffc877, 0.8 * much);
  lights.spot(x, y, 5, 0xfff4d8, much);
}

/** The engines breathe in time with the flight, whose first breath follows the last one here. */
export const OPENING: Telling = {
  needs: ['anvil-lamps'], seconds: AT.over, dawns: 1.1, fades: 0, draw,
  sounds: [{ at: AT.out, noise: 'dark', strength: 0.5 }, { at: AT.casts, noise: 'bridge' }, { at: AT.comes + 0.3, noise: 'boat', strength: 0.5 }, { at: AT.lands, noise: 'touch', strength: 0.35 }, { at: AT.lit, noise: 'lit' }, ...[0.6, 0.75].map((strength, n) => ({ at: AT.over + (n - 2) * BREATH, noise: 'roar', strength }) as const)],
};
