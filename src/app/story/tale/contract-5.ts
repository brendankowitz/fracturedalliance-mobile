/** When the calls come that contracts 5a and 5b share. */
import { canSign } from '@game/relations';
import { dayOf } from '@game/state';
import type { ContractCalls, When } from '../call';
import { LATE_WHEN } from './contract-3';

export const SHARED_WHEN = {
  ...LATE_WHEN,
  '5-truce': (s) => dayOf(s) >= 2 && canSign(s, 'kryll'),
  'rec-4-kept': (s) => dayOf(s) >= 2 && s.tale?.kept.includes(4) === true, 'rec-4-burned': (s) => dayOf(s) >= 2 && s.tale?.burned.includes(4) === true,
} satisfies Readonly<Record<string, When>>;
/** The rest of the story has Odo in it, so nothing goes on before he has been fetched. */
export const INSISTS = ['3-sos'];
export const DEEDS: NonNullable<ContractCalls['deeds']> = { truce: [{ type: 'truce', who: 'kryll' }] };
