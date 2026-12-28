/** The baked sprites: where they are, how big they are on the board, and how to load them. */
import { Assets, Rectangle, Texture, type Sprite } from 'pixi.js';
import { FLAT, TAU } from '@game/board';
import { ORE_FILE, seamArt, urlOf } from './pictures';

export { seamArt, urlOf };

export interface Placed { readonly width: number; readonly height: number; readonly x: number; readonly y: number }
const BUILDING: Placed = { width: 104, height: 128, x: 52, y: 94 };
const sizes: Readonly<Record<string, Placed>> = {
  home: { width: 480, height: 540, x: 240, y: 200 },
  smoke: { width: 96, height: 96, x: 48, y: 48 },
  // They stand at the left corner of the square, or over all of it.
  flag: { width: 64, height: 88, x: 44, y: 74 },
  'crater-new': { width: 80, height: 80, x: 40, y: 40 },
};
/** Size and origin in board pixels. */
export function sizeOf(name: string): Placed {
  if (name.startsWith('seam-')) return { width: 80, height: 80, x: 40, y: 52 };
  if (name.startsWith('pebble-')) return { width: 80, height: 80, x: 40, y: 40 };
  return sizes[name] ?? BUILDING;
}
/** What did not come with the game: some buildings, and what the caretakers put on them. Their pictures are fetched when the first of them is seen. */
const LATE: readonly string[] = ['silo', 'engine', 'popgun', 'popgun_base', 'catcher', 'catcher_base', 'canteen', 'canteen_dark', 'flag', 'glue'];
export const isLate = (name: string): boolean => LATE.includes(name);
/** Gives a sprite its size, and puts its origin where the picture has it. */
export function place(sprite: Sprite, name: string): Sprite {
  const size = sizeOf(name);
  sprite.anchor.set(size.x / size.width, size.y / size.height);
  sprite.width = size.width;
  sprite.height = size.height;
  return sprite;
}

/** After a picture did not come it is not asked for again for so many milliseconds, though whoever wants it asks every frame. */
export const AGAIN = 5000;
const HEADINGS = 24, COLUMNS = 6, ROWS = 4;
/** Turrets turn slowly and on the spot, where steps of 15 degrees would show. They have a picture for every 5. */
export const GUN_HEADINGS = 72;
const GUN_COLUMNS = 9, GUN_ROWS = 8;
/** The first five come with the game, and the others when something first asks for them. */
const AT_ONCE = ['turret', 'raider', 'docking', 'scout', 'gunship'] as const;
export type Turning = (typeof AT_ONCE)[number] | 'hauler' | 'popgun' | 'catcher' | 'odo' | 'grund' | 'helion' | 'fighter' | 'bastion' | 'freighter' | 'contempt' | 'blast' | 'scatter' | 'burner' | 'breaker' | 'decoy' | 'ferry';
const GUN: Placed = { width: 88, height: 88, x: 44, y: 58 };
/** The hauler over our own rock is always on show and turns slowly. It has close steps, but only for the headings it comes and goes on, from bow up to bow down. */
export const DOCKING = { first: (-37.5 / 360) * TAU, step: (2.5 / 360) * TAU, count: 28 } as const;
const DOCKING_COLUMNS = 7, DOCKING_ROWS = 4;
const HAULER: Placed = { width: 172, height: 172, x: 86, y: 90 };
const MISSILE: Placed = { width: 80, height: 80, x: 40, y: 40 };
/** Frame size on the board, and the point the model turns about. */
export const TURNING: Readonly<Record<Turning, Placed>> = {
  turret: GUN, popgun: GUN, catcher: GUN,
  raider: { width: 92, height: 92, x: 46, y: 50 },
  hauler: HAULER, docking: HAULER,
  scout: { width: 64, height: 64, x: 32, y: 36 },
  gunship: { width: 150, height: 150, x: 75, y: 79 },
  odo: { width: 104, height: 104, x: 52, y: 56 },
  grund: { width: 156, height: 156, x: 78, y: 82 },
  helion: { width: 128, height: 128, x: 64, y: 68 },
  fighter: { width: 92, height: 92, x: 46, y: 50 },
  bastion: { width: 168, height: 168, x: 84, y: 88 },
  freighter: { width: 160, height: 160, x: 80, y: 84 },
  contempt: { width: 204, height: 204, x: 102, y: 106 },
  ferry: { width: 104, height: 104, x: 52, y: 56 },
  blast: MISSILE, scatter: MISSILE, burner: MISSILE, breaker: MISSILE, decoy: MISSILE,
};

export const frameFor = (heading: number, headings = HEADINGS): number => ((Math.round((heading / TAU) * headings) % headings) + headings) % headings;
/** The angle in the picture of something on the board that points along a heading. */
export const seenAt = (heading: number): number => Math.atan2(Math.sin(heading) * FLAT, Math.cos(heading));

/** The frames of a turning sheet. */
const headingsOf = (name: Turning, sheet: Texture): Texture[] => (TURNING[name] === GUN ? slice(sheet, GUN_COLUMNS, GUN_ROWS) : name === 'docking' ? slice(sheet, DOCKING_COLUMNS, DOCKING_ROWS) : slice(sheet, COLUMNS, ROWS));
export function slice(sheet: Texture, columns: number, rows: number): Texture[] {
  const w = sheet.width / columns, h = sheet.height / rows;
  return Array.from({ length: columns * rows }, (_, n) =>
    new Texture({ source: sheet.source, frame: new Rectangle((n % columns) * w, Math.floor(n / columns) * h, w, h) }));
}

export interface Art {
  readonly still: (name: string) => Texture;
  /** The frames of a turning sheet. One that did not come with the game is fetched now, and the list is empty until it is here. */
  readonly turning: (name: Turning) => readonly Texture[];
  /** Any other picture in design/art, fetched when it is first asked for. */
  readonly later: (name: string) => Promise<Texture>;
  readonly boom: readonly Texture[];
  readonly flame: readonly Texture[];
  /** The frames of any other row of pictures, fetched like a turning sheet. */
  readonly strip: (name: string, frames: number) => readonly Texture[];
  /** A soft round light, for tinting. */
  readonly glow: Texture;
  /** A thin ring, and a skin of light that is brightest at its edge. */
  readonly ring: Texture;
  readonly bubble: Texture;
}

type Stops = readonly (readonly [number, number])[];
function light(stops: Stops): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  if (pen !== null) {
    const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of stops) fade.addColorStop(at, `rgba(255,255,255,${alpha})`);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 128, 128);
  }
  return Texture.from(canvas);
}

const STILL = [
  'command', 'mine', 'solar', 'habitat', 'life', 'water', 'refinery', 'vault', 'shield', 'turret_base', 'scaffold', 'home', 'smoke',
  'pebble-wild', 'pebble-ally', 'sky-home', 'sky-war', ...Object.keys(ORE_FILE).map(seamArt),
] as const;

let loading: Promise<Art> | null = null, failed = false;
/** Loads everything once. A failure is forgotten, so that trying again really does. */
export function loadArt(progress?: (done: number) => void): Promise<Art> {
  loading ??= load(progress).catch((error: unknown) => { loading = null; failed = true; throw error; });
  return loading;
}
async function load(progress?: (done: number) => void): Promise<Art> {
  const names = [...STILL, 'boom', 'flame', ...AT_ONCE.map((t) => `turn-${t}`)];
  // The browser may have stored a wifi's sign-in page in place of a picture, and would give it out again.
  if (failed) await Promise.all(names.filter((name) => !Assets.cache.has(name)).map((name) => fetch(urlOf(name), { cache: 'reload' }).catch(() => undefined)));
  await Assets.load(names.map((name) => ({ alias: name, src: urlOf(name) })), progress);
  const still = (name: string): Texture => Assets.get<Texture>(name);
  const later = (name: string): Promise<Texture> => Assets.load<Texture>({ alias: name, src: urlOf(name) });
  const sheets = new Map<Turning, Texture[]>(AT_ONCE.map((name) => [name, headingsOf(name, still(`turn-${name}`))]));
  const strips = new Map<string, Texture[]>();
  const strip = (name: string, frames: number): readonly Texture[] => {
    const known = strips.get(name);
    if (known !== undefined) return known;
    const cut: Texture[] = [];
    strips.set(name, cut);
    later(name).then((row) => { cut.push(...slice(row, frames, 1)); }, () => { setTimeout(() => { strips.delete(name); }, AGAIN); });
    return cut;
  };
  const asked = new Set<Turning>(AT_ONCE);
  const turning = (name: Turning): readonly Texture[] => {
    // Always the same list, so that a ship already flying appears too once the picture is here.
    const frames = sheets.get(name) ?? [];
    sheets.set(name, frames);
    if (asked.has(name)) return frames;
    asked.add(name);
    // Without the picture the ship cannot be seen, but the fight goes on. Whoever needs it asks again a little later.
    later(`turn-${name}`).then((sheet) => { frames.push(...headingsOf(name, sheet)); }, () => { setTimeout(() => { asked.delete(name); }, AGAIN); });
    return frames;
  };
  return {
    still, later, turning, strip,
    glow: light([[0, 1], [0.35, 0.42], [1, 0]]), ring: light([[0, 0], [0.72, 0], [0.88, 1], [1, 0]]), bubble: light([[0, 0.05], [0.6, 0.12], [0.9, 0.75], [0.96, 0.9], [1, 0]]),
    boom: slice(still('boom'), 12, 1), flame: slice(still('flame'), 8, 1),
  };
}
