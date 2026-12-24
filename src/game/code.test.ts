import { describe, expect, it } from 'vitest';
import { beltOfDay, codeOf, CODES, dayNumber, seedOf, WORDS } from './code';

describe('a belt code', () => {
  it('is one for every belt, and leads back to it', () => {
    for (const seed of [0, 1, 99, 100, 6399, 6400, 123_456, CODES - 1]) expect(seedOf(codeOf(seed) ?? ''), String(seed)).toBe(seed);
    expect(codeOf(CODES)).toBeNull();
  });
  it('is read however it was typed', () => {
    const seed = seedOf('Kettle Moss 42');
    expect(seed).not.toBeNull();
    for (const typed of ['kettle moss 42', ' KETTLE-MOSS-42 ', 'kettle, moss 42', 'ketle mos42']) expect(seedOf(typed), typed).toBe(seed);
    for (const typed of ['', 'kettle', 'kettle moss', 'kettle moss 123', 'castle moss 42', '42', 'ke mo 42']) expect(seedOf(typed), typed).toBeNull();
  });
  it('has no two words that start alike', () => { expect(new Set(WORDS.map((word) => word.slice(0, 3))).size).toBe(WORDS.length); });
});

describe('the belt of the day', () => {
  it('changes at midnight UTC, and has a code', () => {
    const night = Date.UTC(2027, 0, 1), days = Array.from({ length: 60 }, (_, n) => beltOfDay(dayNumber(night) + n));
    expect(dayNumber(night - 1)).toBe(dayNumber(night) - 1);
    expect(new Set(days).size).toBe(60);
    for (const seed of days) expect(codeOf(seed)).not.toBeNull();
  });
});
