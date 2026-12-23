export interface Rng {
  next(): number;
  readonly state: number;
}

/** mulberry32. Chosen for a 32-bit state that serialises into sim state as one number. */
export function createRng(seed: number): Rng {
  let counter = seed >>> 0;
  return {
    next(): number {
      counter = (counter + 0x6d2b79f5) >>> 0;
      let value = Math.imul(counter ^ (counter >>> 15), 1 | counter);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    },
    get state(): number {
      return counter;
    },
  };
}

/** Folds one whole number into a seed, so that contracts and retries of one charter all differ. */
export function mixSeed(seed: number, value: number): number {
  return Math.imul(seed ^ Math.imul(value | 0, 0x9e3779b1), 0x01000193) >>> 0;
}
