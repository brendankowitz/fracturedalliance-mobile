/** Far out in the belt, what is left of Uncle Odo's ship. Its last lamps go out one after another. Nobody is seen, and nobody says anything. */
import { Container, Sprite } from 'pixi.js';
import type { Art } from '../art';
import { Lights } from '../Lights';
import { Lamps } from './Lamps';
import { blend, Drifting, ease, mix, type Picture, type Telling } from './tell';

const AT = { torn: 4.6, window: 6.4, dark: 7.9, back: 8.4, blinks: [9.7, 11], over: 12.8 } as const, BLINK = 0.42;
const FRAME = { width: 200, height: 150, x: 100, y: 78 } as const;
/** On the ship, from its middle: the round window, the torn end, and the small lamp that nobody has put out. */
const WINDOW = { x: 18.7, y: -18 } as const, TORN = { x: -31, y: 3 } as const, SMALL = { x: 34, y: 5 } as const;
const FAR = 0.62, NEAR = 1.75, AWAY = 0.5, COLD = 0x6470a4;

/** How bright a lamp still is that begins to die at `at`: it sinks, holds on for a moment, and is gone. */
const dying = (age: number, at: number): number => 1 - 0.62 * ease(age, at, at + 0.5) - 0.38 * ease(age, at + 0.85, at + 1.4);

function draw(art: Art): Picture {
  const view = new Container(), world = new Container(), ship = new Container(), hull = new Sprite(art.still('half-boat')), lamps = new Lamps(art, 'half', FRAME), glows = new Lights(art.glow), dust = new Lights(art.glow);
  const back = new Drifting(art, [
    { art: 'pebble-wild', x: -150, y: -210, size: 40, turn: 1, spin: 0.05, dx: 1.5, dy: 0.7 }, { art: 'pebble-wild', x: 120, y: -262, size: 26, turn: 2, spin: -0.06, dx: 1.2, dy: 0.5 }, { art: 'wreck-tank', x: 150, y: -120, size: 74, turn: 0.6, spin: 0.045, dx: 2.4, dy: -1 },
    { art: 'pebble-wild', x: 174, y: 150, size: 32, turn: 3, spin: 0.05, dx: -1.6, dy: 0.6 }, { art: 'wreck-bell', x: -164, y: 176, size: 66, turn: 2.2, spin: -0.04, dx: 1.8, dy: -1.2 }, { art: 'pebble-wild', x: -60, y: 262, size: 22, turn: 5, spin: 0.07, dx: 1.4, dy: -0.4 },
  ]), front = new Drifting(art, [
    { art: 'wreck-ribs', x: -196, y: -20, size: 120, turn: 0.4, spin: 0.03, dx: -3, dy: 1.6 }, { art: 'pebble-wild', x: 190, y: 40, size: 64, turn: 1.4, spin: -0.04, dx: 3, dy: -1.2 }, { art: 'pebble-wild', x: 70, y: 300, size: 90, turn: 2.6, spin: 0.03, dx: 2, dy: 2.6 },
  ]);
  hull.anchor.set(FRAME.x / FRAME.width, FRAME.y / FRAME.height);
  hull.width = FRAME.width; hull.height = FRAME.height;
  ship.addChild(hull, lamps.view, glows.view);
  world.addChild(back.view, dust.view, ship);
  view.addChild(world, front.view);
  return {
    view, sky: 'sky-home', middle: 0.48,
    draw(age, calm) {
      const torn = dying(age, AT.torn), window = dying(age, AT.window), gone = ease(age, AT.window, AT.dark), leaves = calm ? 0 : ease(age, AT.back, AT.over + 0.6), closer = calm ? 1.45 : mix(mix(FAR, NEAR, ease(age, -1.4, AT.torn + 0.6)), AWAY, leaves);
      ship.scale.set(closer);
      // It turns as slowly as the hand of a clock, and never back.
      ship.rotation = -0.2 + (calm ? 0.06 : age * 0.012);
      ship.position.set(calm ? 0 : age * 0.5 - 3, 0);
      // What is behind it moves less than it does, and what is in front of it moves more.
      back.view.scale.set(0.82 + 0.16 * closer);
      front.view.scale.set(0.6 + 0.62 * closer);
      const light = blend(COLD, 0x39426c, gone);
      hull.tint = blend(0x8a90bc, 0x464f84, gone);
      back.draw(age, calm, light);
      front.draw(age, calm, blend(0x2c3354, 0x1c2240, gone));
      lamps.set('torn', torn * 0.95, blend(0xff8a5a, 0xffffff, torn));
      lamps.set('window', window, blend(0xff7a4a, 0xffffff, window));
      glows.begin();
      glows.spot(WINDOW.x, WINDOW.y, 150, 0xffa04a, 0.34 * window);
      glows.spot(WINDOW.x, WINDOW.y, 56, 0xffc070, 0.28 * window);
      glows.spot(TORN.x - 10, TORN.y, 90, 0xff8a4a, 0.36 * torn);
      // It has been blinking there since the shots. Whoever looks closely finds it.
      const blink = AT.blinks.reduce((most, at) => Math.max(most, ease(age, at, at + 0.1) * (1 - ease(age, at + BLINK - 0.1, at + BLINK))), 0) * (calm ? 0.8 : 1), wide = 1 / Math.sqrt(closer);
      if (blink > 0) { glows.spot(SMALL.x, SMALL.y, 44 * wide, 0x7ff0d4, 0.7 * blink); glows.spot(SMALL.x, SMALL.y, 11 * wide, 0xe8fff8, blink); }
      glows.end();
      dust.begin();
      for (let n = 0; n < 40; n += 1) dust.spot(((n * 97) % 400) - 200 + (calm ? 0 : age * (0.6 + (n % 5) * 0.4)), ((n * 211) % 700) - 350, 2 + (n % 3), 0xc8d0f0, 0.16 + (n % 4) * 0.05);
      dust.end();
      return blend(0x8a92bc, 0x3e456c, gone);
    },
    destroy() { lamps.destroy(); },
  };
}

export const ODO: Telling = {
  needs: ['half-boat', 'half-lamps', 'wreck-ribs', 'wreck-bell', 'wreck-tank'], seconds: AT.over, dawns: 1.6, fades: 1, draw,
  sounds: [{ at: AT.torn + 0.85, noise: 'dark', strength: 0.4 }, { at: AT.window + 0.85, noise: 'dark', pitch: -5, strength: 0.6 }],
};
