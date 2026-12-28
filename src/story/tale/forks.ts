/** What is said where the road of the new story divides. */
import type { FORKS } from '../contracts';

export const TALE_FORKS: typeof FORKS = {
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
