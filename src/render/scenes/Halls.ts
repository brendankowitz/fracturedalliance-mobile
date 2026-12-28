/** The Elder's halls, dark for thirty-one years. One window lights up, then all the others, and at last the lamp on the top, until they are a new star over Anvil. */
import { Container, Sprite } from 'pixi.js';
import { cellOf, ground, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import { sizeOf, type Art } from '../art';
import { Lights } from '../Lights';
import { Lamps } from './Lamps';
import { blend, chance, Drifting, ease, mix, still, type Picture, type Telling } from './tell';

/** When each group of lamps comes on, and how long it takes. */
const LIT = { first: [1.8, 0.7], windows: [3.2, 0.9], sides: [4.2, 0.8], door: [5, 1], steps: [6, 0.8], crown: [7.1, 0.9] } as const;
const AT = { back: 8.5, small: 11, rises: 9.1, risen: 11.5, over: 13 } as const;
/** The frame it was baked in, and where its middle and the lamp on the top are in that. */
const FRAME = { width: 390, height: 560, x: 196, y: 330 } as const, TOP: Point = { x: 4, y: -210 };
/** Where it is as one more star, as over the rock in the game: from the middle of Anvil, and how large Anvil is. */
const STAR: Point = { x: -150, y: -224 }, ANVIL = { y: 70, scale: 0.74 } as const, SMALL = 0.02, CLOSE = 2.3;

function draw(art: Art): Picture {
  const view = new Container(), halls = new Container(), dark = new Sprite(art.still('halls')), lamps = new Lamps(art, 'halls', FRAME), glows = new Lights(art.glow), star = new Lights(art.glow);
  const anvil = new Container(), land = still(art, 'home'), command = still(art, 'command'), camp = new Lamps(art, 'anvil', sizeOf('home')), at = inPicture(ground(cellOf(2, 2)));
  const far = new Drifting(art, [
    { art: 'pebble-wild', x: -150, y: -250, size: 34, turn: 1, spin: 0.05, dx: 1.6, dy: 0.5 }, { art: 'pebble-wild', x: 158, y: -170, size: 22, turn: 4, spin: -0.07, dx: 1.2, dy: 0.8 }, { art: 'pebble-wild', x: 150, y: 214, size: 46, turn: 2, spin: 0.04, dx: -2.2, dy: 0.4 }, { art: 'pebble-wild', x: -168, y: 236, size: 28, turn: 3, spin: -0.05, dx: 1.8, dy: -0.6 },
  ]);
  dark.anchor.set(FRAME.x / FRAME.width, FRAME.y / FRAME.height);
  dark.width = FRAME.width; dark.height = FRAME.height;
  command.position.set(at.x, at.y);
  anvil.addChild(land, command, camp.view);
  anvil.scale.set(ANVIL.scale);
  halls.addChild(dark, lamps.view, glows.view);
  view.addChild(far.view, halls, star.view, anvil);
  return {
    view, sky: 'sky-home', middle: 0.54,
    draw(age, calm, above) {
      const on = (name: keyof typeof LIT): number => ease(age, LIT[name][0], LIT[name][0] + LIT[name][1]), away = calm ? ease(age, AT.back + 0.4, AT.back + 1.6) : ease(age, AT.back, AT.small), crown = on('crown'), up = calm ? ease(age, AT.rises + 0.9, AT.risen) : 1 - (1 - Math.max(0, Math.min(1, (age - AT.rises) / (AT.risen - AT.rises)))) ** 2.4;
      // It shrinks by the same share in every moment, as something does that we really move away from.
      const near = calm ? 1 : mix(0.88, 1, ease(age, 0, AT.back + 1)), size = calm ? 1 : near * (SMALL / near) ** away, there = { x: STAR.x * ANVIL.scale, y: Math.max(ANVIL.y + STAR.y * ANVIL.scale, 70 - above) }, p = calm ? 0 : 1 - (size - SMALL) / (near - SMALL);
      const lamp = { x: mix(TOP.x * near, there.x, p), y: mix(TOP.y * near + 34, there.y, p) };
      halls.scale.set(size);
      halls.position.set(lamp.x - TOP.x * size, lamp.y - TOP.y * size);
      halls.alpha = calm ? 1 - away : 1 - ease(age, AT.small - 0.5, AT.small);
      halls.visible = halls.alpha > 0;
      far.view.alpha = 1 - away;
      far.draw(age, calm, 0x5a648c);
      for (const name of ['first', 'windows', 'sides', 'door', 'steps'] as const) lamps.set(name, on(name));
      lamps.set('crown', crown);
      glows.begin();
      // Warm air before the doors, with a little dust in it.
      glows.spot(28, 22, 330, 0xff9a4a, 0.13 * on('windows') + 0.15 * on('door'));
      for (let n = 0; n < 16; n += 1) {
        const lit = on(n % 3 === 0 ? 'steps' : 'door'), rise = (chance(n) + (calm ? 0 : age * 0.02 * (0.6 + chance(n + 9)))) % 1;
        glows.spot(-20 + chance(n + 30) * 130 + rise * 14, 74 - rise * 130, 2.6 + chance(n + 60) * 2, 0xffd9a0, lit * 0.5 * Math.sin(rise * Math.PI));
      }
      glows.end();
      star.begin();
      const spot = calm ? { x: mix(TOP.x, there.x, Number(away >= 0.5)), y: mix(TOP.y + 34, there.y, Number(away >= 0.5)) } : lamp, bright = crown * (calm ? Math.abs(1 - 2 * away) : 1), wide = mix(1, 0.62, away);
      star.spot(spot.x, spot.y, 190 * wide, mixed(0xa8c0ff, away), 0.42 * bright);
      star.spot(spot.x, spot.y, 58 * wide, mixed(0xdfe9ff, away), 0.75 * bright);
      star.beam({ x: spot.x - 74 * wide, y: spot.y }, { x: spot.x + 74 * wide, y: spot.y }, 7, mixed(0xdfe9ff, away), 0.6 * bright);
      star.beam({ x: spot.x, y: spot.y - 60 * wide }, { x: spot.x, y: spot.y + 60 * wide }, 7, mixed(0xdfe9ff, away), 0.6 * bright);
      star.spot(spot.x, spot.y, 17 * wide, 0xffffff, bright);
      star.end();
      anvil.visible = up > 0;
      anvil.alpha = calm ? up : 1;
      // We go backwards past our own rock, so it comes in large from below and shrinks into its place.
      anvil.scale.set(calm ? ANVIL.scale : ANVIL.scale * CLOSE ** (1 - up));
      anvil.position.set(0, ANVIL.y + (calm ? 0 : 690 * (1 - up)));
      land.tint = command.tint = 0x707cae;
      camp.set('camp', 0.9);
      return blend(0x8a92c0, 0xc4c8e4, away);
    },
    destroy() { lamps.destroy(); camp.destroy(); },
  };
}
/** Near by the lamp is cold and white. From Anvil it is as warm as the light over the rock in the game. */
const mixed = (cold: number, away: number): number => blend(cold, 0xffc988, away);

export const HALLS: Telling = {
  needs: ['halls', 'halls-lamps', 'anvil-lamps'], seconds: AT.over, dawns: 1.4, fades: 0.6, draw,
  sounds: [
    { at: LIT.first[0] + 0.1, noise: 'lit', pitch: -7, strength: 0.5 }, { at: LIT.windows[0] + 0.1, noise: 'lit', pitch: -5, strength: 0.6 }, { at: LIT.sides[0] + 0.1, noise: 'lit', pitch: -3, strength: 0.6 },
    { at: LIT.door[0] + 0.1, noise: 'over', strength: 0.6 }, { at: LIT.steps[0] + 0.1, noise: 'lit', strength: 0.7 }, { at: LIT.crown[0] + 0.1, noise: 'lit', pitch: 5, strength: 0.9 },
  ],
};
