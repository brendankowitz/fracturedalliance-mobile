/** Small pieces that several systems' lines are made of. */
import { DAY } from '@game/content';

export const days = (ticks: number): string => { const n = Math.max(1, Math.ceil(ticks / DAY)); return `${n} ${n === 1 ? 'day' : 'days'}`; };
export const people = (n: number): string => `${n} ${n === 1 ? 'person has' : 'people have'}`;
