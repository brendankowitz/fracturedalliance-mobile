/** Small checks for reading a save. Every field of the state has one, because one bad field can stop the game for good. */
export type Check = (value: unknown) => boolean;
/** One check for every field, so that a new field cannot be forgotten. */
export type Checks<T> = Readonly<Record<keyof T, Check>>;

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const isWhole = (value: unknown, from = 0, to = Number.MAX_SAFE_INTEGER): value is number => Number.isSafeInteger(value) && Number(value) >= from && Number(value) <= to;

export const number: Check = (value) => Number.isFinite(value);
export const flag: Check = (value) => typeof value === 'boolean';
export const text: Check = (value) => typeof value === 'string';
export const count: Check = (value) => isWhole(value);
export const upTo = (most: number): Check => (value) => isWhole(value, 0, most);
export const one = (...of: readonly unknown[]): Check => (value) => of.includes(value);
export const orNull = (check: Check): Check => (value) => value === null || check(value);
export const list = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
export const shape = <T>(checks: Checks<T>): Check => (value) => isRecord(value) && Object.entries<Check>(checks).every(([key, check]) => check(value[key]));
