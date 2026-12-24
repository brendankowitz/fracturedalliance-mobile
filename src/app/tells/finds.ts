import { RICH_DAYS } from '@game/finds';
import type { Tells } from './tells';

export const findsTells: Tells = {
  notes: { effect: ({ effect }) => ('rich' in effect && effect.rich ? `The mines dig double for ${RICH_DAYS} days.` : null) },
  cues: { find: { name: 'call' } },
};
