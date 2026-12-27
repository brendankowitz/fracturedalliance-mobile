import { homes } from '@game/belt';
import { dayOf, type GameState } from '@game/state';
import type { ContractCalls } from './call';

/** How much of the goal is still to come when Marlow starts to worry. */
const FEW = 10;
/** Odo waves when one of his scouts is out. If none has been by this day, he waves anyway. */
const waves = (s: GameState): boolean => dayOf(s) >= 16 && (dayOf(s) >= 30 || s.belt.journeys.some(({ kind, side }) => kind === 'scout' && side === 'hollum'));

export const contract3a = {
  when: {
    '3a-hello': () => true,
    '3a-scout': () => true,
    '3a-wave': waves,
    '3a-found': (s) => s.belt.map.some(({ seen, owner, rich }) => seen && (owner === null || owner === 'us') && rich.includes('nightglass')),
    '3a-settled': (s) => homes(s).length > 1,
    // Enough in store for the 4 that he asks for.
    '3a-offer': (s) => s.rocks[0].stores.nightglass >= 4,
    '3a-late': (s) => dayOf(s) >= 95 && s.shippedOf.nightglass < FEW,
  },
} satisfies ContractCalls;
