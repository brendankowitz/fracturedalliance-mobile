/** Everything that is said in contracts 3 to 7 of the new story, and where the road divides. */
import type { FORKS, StoryContractId } from '../contracts';
import { CONTRACT_3A, CONTRACT_3B } from './contract-3';
import { CONTRACT_4 } from './contract-4';
import { CONTRACT_5A, CONTRACT_5B } from './contract-5';
import { CONTRACT_6 } from './contract-6';
import { CONTRACT_7 } from './contract-7';
import type { TaleContract } from './types';

export const LATER: Readonly<Record<Exclude<StoryContractId, '1' | '2'>, TaleContract>> = {
  '3a': CONTRACT_3A, '3b': CONTRACT_3B, '4': CONTRACT_4, '5a': CONTRACT_5A, '5b': CONTRACT_5B, '6': CONTRACT_6, '7': CONTRACT_7,
};

export const LATER_FORKS: typeof FORKS = {
  '3': {
    talk: { who: 'marlow', lines: ['Two jobs on my desk, captain, and I can only send you to one. I am sorry to ask so soon.', 'One has nobody in it. One has everybody.'] },
    paths: [
      { to: '3a', line: 'Unclaimed. Explore the dark, and settle a second rock.' },
      { to: '3b', line: 'The long haul. Three buyers, three kinds of ore, and a lot of sighing.' },
    ],
  },
  '5': {
    talk: { who: 'marlow', lines: ['There are two things of Vex\'s out there that have stopped listening to Vex. Do pick one.', 'Would you rather have ships, or missiles? I am asking as a friend, with a form.'] },
    paths: [
      { to: '5a', line: 'Dry dock. Build a fleet, and stop one terrible ship.' },
      { to: '5b', line: 'Answering fire. Build silos, and draw a line across somebody\'s shelving.' },
    ],
  },
};
