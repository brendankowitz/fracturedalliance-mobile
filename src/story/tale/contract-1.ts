/** What is said in contract 1 of the new story. Whatever teaches the game is as it always was. The neighbours are new. */
import { CONTRACT_STORY } from '../contracts';
import type { TaleContract } from './types';

const { '1': old } = CONTRACT_STORY;

export const contract1: TaleContract = {
  ...old,
  opening: old.opening.map((call) => (call.id === 'hello' ? { ...call, voiced: ['hello-1', 'hello-2'] } : call)),
  mid: [
    ...old.mid,
    {
      id: '1-odo', who: 'odo', when: 'Day 3 or later',
      lines: ['My friend! You are new. How wonderful. Nobody here is angry with you yet.', 'I have brought a present. Four crates of greyline, hardly used! And the hauler comes on Thursday. Or it does not.'],
      replies: [{ text: 'Thank you, Odo', likely: 'Brings 4 greyline, if there is room in the store.', effects: [{ crates: { ore: 'greyline', n: 4 } }] }],
    },
    {
      id: '1-wren', who: 'wren', when: 'Day 4 or later',
      lines: ['Good morning, captain. This is Wren, at the harbour. Uncle Odo has told you Thursday. He means Tuesday.', 'After that, every 12 days, and it stays for 5. I like things to arrive when they should.'],
      replies: [{ text: 'Thank you, Wren' }],
    },
    {
      id: '1-light', who: 'odo', when: 'Day 32 or later, when the new light is in the sky',
      lines: ['Look up, my friend! The new light is the Elder\'s halls. Nobody has seen them in thirty-one years.', 'So I am giving a supper, for all four peoples, at one table. We have not done that since Concord broke. I will make soup.'],
      replies: [{ text: 'We will be there' }],
    },
    {
      id: '1-supper', who: 'wren', when: 'Day 36 or later',
      lines: ['About the supper, captain. I am sending out the invitations myself, so that none of them get lost.', 'Everything here goes through the harbour: the post, the parcels, and the calls. There is no need to thank me.'],
      replies: [{ text: 'That is kind of you' }],
    },
  ],
  won: [{ who: 'marlow', lines: ['240 crates! Head office has rung a bell. I did not know we had a bell.', 'Did your miners find a scrap of old metal, by any chance? You paused, captain.'] }],
  lost: { deadline: [old.lost.deadline], command: [old.lost.command] },
};
