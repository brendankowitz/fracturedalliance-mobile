/** What a turret does with nothing to shoot at: it rests, turns a little to look at another piece of sky, and rests again. */

/** How far from where it last aimed it looks, how fast it turns there, and how fast it turns back when somebody comes. In radians and seconds. */
const WIDE = 1.3, LEAST = 0.4, SLOW = 1.1, FAST = 16;
const REST = 1.8, LONGER = 3.6;

export interface Search {
  /** How far off its aim it is looking now, and where it is turning to. */
  off: number;
  to: number;
  /** Seconds until it looks elsewhere. */
  rest: number;
}

export const newSearch = (random: () => number = Math.random): Search => ({ off: 0, to: 0, rest: random() * LONGER });

/** A bit of time for a turret: `idle` when it is awake and the sky is empty, `alarm` when somebody is there. Otherwise it stays as it is. At twice the pace it turns twice as fast and rests half as long. */
export function search(turret: Search, doing: 'idle' | 'alarm' | 'still', dt: number, pace = 1, random: () => number = Math.random): void {
  if (doing === 'still') return;
  if (doing === 'alarm') turret.to = 0;
  const left = turret.to - turret.off, most = (doing === 'alarm' ? FAST : SLOW * pace) * dt;
  if (Math.abs(left) > most) { turret.off += Math.sign(left) * most; return; }
  turret.off = turret.to;
  if (doing === 'alarm') { turret.rest = REST; return; }
  turret.rest -= dt;
  if (turret.rest > 0) return;
  turret.rest = (REST + random() * LONGER) / pace;
  // Far enough to be seen, and now and then on past the middle to the other side.
  const step = (LEAST + random() * (WIDE - LEAST)) * (random() < 0.5 ? -1 : 1), next = turret.off + step;
  turret.to = Math.abs(next) > WIDE ? turret.off - step : next;
}
