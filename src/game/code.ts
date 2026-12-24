/**
 * Belt codes: a number under half a million, said as two words and two digits, such as "Kettle Moss 42". The number is
 * the seed itself, so whoever types the code in gets the same game. Codes are given to friends, so WORDS must never change.
 */
import { createRng, mixSeed } from './rng';

export const WORDS = [
  'anchor', 'badger', 'biscuit', 'bucket', 'candle', 'carrot', 'cobble', 'copper', 'cricket', 'dumpling', 'feather', 'flannel', 'garden', 'ginger', 'goose', 'hammer',
  'hazel', 'hinge', 'jacket', 'kettle', 'ladder', 'lantern', 'lemon', 'lobster', 'magnet', 'marble', 'mitten', 'moss', 'mustard', 'napkin', 'needle', 'nutmeg',
  'onion', 'otter', 'paddle', 'parsnip', 'pebble', 'pencil', 'pickle', 'pocket', 'pudding', 'rabbit', 'ribbon', 'rocket', 'saddle', 'shovel', 'slipper', 'spoon',
  'teapot', 'thimble', 'timber', 'toffee', 'trumpet', 'tulip', 'turnip', 'umbrella', 'velvet', 'violet', 'waffle', 'walnut', 'window', 'yoghurt', 'zebra', 'pumpkin',
] as const;
const NUMBERS = 100;
/** How many different belts there are. */
export const CODES = WORDS.length * WORDS.length * NUMBERS;
/** The first letters that tell every word from the others, so that a slip at the end of one does not matter. */
const TELLING = 3;

const named = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
/** Null for a seed from before there were codes. */
export function codeOf(seed: number): string | null {
  const first = WORDS[Math.floor(seed / NUMBERS / WORDS.length)], second = WORDS[Math.floor(seed / NUMBERS) % WORDS.length];
  return first === undefined || second === undefined ? null : `${named(first)} ${named(second)} ${String(seed % NUMBERS).padStart(2, '0')}`;
}
/** Reads a code however it was typed. Null when it is not one. */
export function seedOf(code: string): number | null {
  const parts = /^\s*([a-z]+)[^a-z0-9]+([a-z]+)[^a-z0-9]*(\d{1,2})\s*$/.exec(code.toLowerCase());
  const place = (word = ''): number => (word.length < TELLING ? -1 : WORDS.findIndex((known) => known.startsWith(word.slice(0, TELLING))));
  const first = place(parts?.[1]), second = place(parts?.[2]);
  return first < 0 || second < 0 ? null : (first * WORDS.length + second) * NUMBERS + Number(parts?.[3]);
}

const DAY_MS = 86_400_000;
/** The number of a day, the same all over the world. */
export const dayNumber = (now: number): number => Math.floor(now / DAY_MS);
/** Such as "July 9". A round begun before midnight still belongs to the day it was begun. */
export const dateOf = (day: number): string => new Date(day * DAY_MS).toLocaleDateString('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** The belt that everybody gets on that day. */
export const beltOfDay = (day: number): number => Math.floor(createRng(mixSeed(day, 0xda11)).next() * CODES);
