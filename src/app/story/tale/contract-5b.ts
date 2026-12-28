/** When the calls of contract 5b come in the new story. */
import { dayOf } from '@game/state';
import type { ContractCalls } from '../call';
import { contract5b as old } from '../contract-5b';
import { DEEDS, INSISTS, SHARED_WHEN } from './contract-5';

export const contract5b: ContractCalls = { deeds: DEEDS, alarms: ['5b-first'], insists: INSISTS, when: {
  ...old.when, ...SHARED_WHEN,
  // Before anything can fall on the library.
  '5b-elder': (s) => s.storm.phase === 'shut' && (dayOf(s) >= 20 || s.rocks[0].buildings.some(({ kind }) => kind === 'silo')),
  '5b-gunship': (s) => dayOf(s) >= 25,
} };
