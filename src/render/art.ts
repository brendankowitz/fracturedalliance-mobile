/** The baked sprites: where they are, how big they are on the board, and how to load them. */
import { Assets, Rectangle, Texture } from 'pixi.js';
import { TAU } from '@game/board';
import { ORE_FILE, seamArt, urlOf } from './pictures';

export { seamArt, urlOf };

export interface Placed { readonly width: number; readonly height: number; readonly x: number; readonly y: number }
const BUILDING: Placed = { width: 104, height: 128, x: 52, y: 94 };
const sizes: Readonly<Record<string, Placed>> = {
  home: { width: 480, height: 540, x: 240, y: 200 },
  smoke: { width: 96, height: 96, x: 48, y: 48 },
};
/** Size and origin in board pixels. */
export function sizeOf(name: string): Placed {
  if (name.startsWith('seam-')) return { width: 80, height: 80, x: 40, y: 52 };
  if (name.startsWith('pebble-')) return { width: 80, height: 80, x: 40, y: 40 };
  return sizes[name] ?? BUILDING;
}

const HEADINGS = 24, COLUMNS = 6, ROWS = 4;
export type Turning = 'turret' | 'raider' | 'hauler' | 'scout' | 'gunship';
/** Frame size on the board, and the point the model turns about. */
export const TURNING: Readonly<Record<Turning, Placed>> = {
  turret: { width: 88, height: 88, x: 44, y: 58 },
  raider: { width: 92, height: 92, x: 46, y: 50 },
  hauler: { width: 172, height: 172, x: 86, y: 90 },
  scout: { width: 64, height: 64, x: 32, y: 36 },
  gunship: { width: 150, height: 150, x: 75, y: 79 },
};

export const frameFor = (heading: number): number => ((Math.round((heading / TAU) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;

function slice(sheet: Texture, columns: number, rows: number): Texture[] {
  const w = sheet.width / columns, h = sheet.height / rows;
  return Array.from({ length: columns * rows }, (_, n) =>
    new Texture({ source: sheet.source, frame: new Rectangle((n % columns) * w, Math.floor(n / columns) * h, w, h) }));
}

export interface Art {
  readonly still: (name: string) => Texture;
  readonly turning: Readonly<Record<Turning, readonly Texture[]>>;
  readonly boom: readonly Texture[];
  readonly flame: readonly Texture[];
  /** A soft round light, for tinting. */
  readonly glow: Texture;
}

function softLight(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  if (pen !== null) {
    const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.35, 'rgba(255,255,255,.42)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 128, 128);
  }
  return Texture.from(canvas);
}

const STILL = [
  'command', 'mine', 'solar', 'habitat', 'life', 'water', 'refinery', 'vault', 'shield', 'turret_base', 'scaffold', 'home', 'smoke',
  'pebble-wild', 'pebble-ally', 'sky-home', 'sky-war', ...Object.keys(ORE_FILE).map(seamArt),
] as const;

let loading: Promise<Art> | null = null;
/** Loads everything once. A failure is forgotten, so that trying again really does. */
export function loadArt(progress?: (done: number) => void): Promise<Art> {
  loading ??= load(progress).catch((error: unknown) => { loading = null; throw error; });
  return loading;
}
async function load(progress?: (done: number) => void): Promise<Art> {
  const turning = Object.keys(TURNING) as Turning[];
  const names = [...STILL, 'boom', 'flame', ...turning.map((t) => `turn-${t}`)];
  await Assets.load(names.map((name) => ({ alias: name, src: urlOf(name) })), progress);
  const still = (name: string): Texture => Assets.get<Texture>(name);
  return {
    still, glow: softLight(), boom: slice(still('boom'), 12, 1), flame: slice(still('flame'), 8, 1),
    turning: Object.fromEntries(turning.map((t) => [t, slice(still(`turn-${t}`), COLUMNS, ROWS)])) as unknown as Art['turning'],
  };
}
