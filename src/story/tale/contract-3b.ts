/** Contract 3b: three orders, and the losers remember. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';
import { CLOSED, GUEST } from './contract-3';
import type { TaleContract } from './types';

export const CONTRACT_3B: TaleContract = {
  id: '3b', name: 'The long haul',
  brief: ['Fill three special orders before they run out.', 'Every buyer wants a different ore, and the losers remember.'],
  opening: [
    CLOSED,
    { id: '3b-hello', who: 'marlow', when: 'As soon as that is answered', lines: ['I am so sorry about your neighbour, captain. He rang me once by mistake. He wanted the fish market. He asked how I was.', 'Now. You have customers! Fill three of their orders before they run out. They pay better than the hauler, most days.'], replies: [{ text: 'Show me the orders' }] },
    { id: '3b-how', who: 'marlow', when: 'The first order arrives', lines: ['Each order wants so many crates of one ore by a certain day. Crates you give one buyer, no other buyer gets.', 'I find it helps to decide early who you are going to upset.'], replies: [{ text: 'Understood' }] },
  ],
  mid: [
    ...GUEST,
    {
      id: '3b-wren', who: 'wren', when: 'The harbour\'s order has 10 days left', lines: ['This is the harbour, about our order. You have ten days. I do not wish to hurry you. I wish to mention it.', 'If you are short, I can advance you 40 credits. I should have to think a little less of you.'],
      odo: 'An advance? From my harbour? I only ever gave soup.',
      replies: [
        { text: 'It is on its way', likely: 'Costs nothing. Wren writes down that you said so.', effects: [] },
        { text: 'I will take the 40', likely: 'Brings 40 credits. Costs 1 trust with Wren. If that leaves him at 0, the harbour\'s ships come for us.', effects: [{ credits: 40 }, { trust: { who: 'hollum', n: -1 } }] },
      ],
    },
    { id: '3b-one', who: 'marlow', when: 'The first order is filled', lines: ['One down! They have written a thank-you note. It is mostly about the packing.', 'Two more, captain. Watch the days left on each. They do not wait for the hauler, and nor should you.'], replies: [{ text: 'Noted' }] },
    { id: '3b-elder', who: 'elder', when: 'The Elder\'s order is open and another buyer\'s was filled first', lines: ['You filled another order before ours. We saw it go by.', 'We are not in a hurry. But we did see it go by.'], replies: [{ text: 'Yours is next' }] },
    { id: '3b-last', who: 'crew', when: 'Two orders are filled', lines: ['One order left. We have lined the crates up by the door, with bows on.', 'The bows were the cook\'s idea. So was the singing.'], replies: [{ text: 'Keep the bows' }] },
  ],
  won: [{ who: 'marlow', lines: ['Three orders, three happy customers! Well. Three customers.', 'You have a talent for this. Do be careful. Head office promotes people for less.'] }],
  lost: {
    deadline: [{ who: 'marlow', lines: ['The orders have run out, captain, and so have the buyers. That is one licence.', 'The harbour has sent back an empty box, and charged us for the box.'] }],
    command: [{ who: 'crew', lines: ['Command is gone, captain. We saved the crates, the bows and the cook.', 'Mirrel saved a very large sack of flour. It thanked her.'] }],
  },
};

/** The old words, which are played until the calls above have their days in src/app/story/tale/contract-3b.ts. */
export const contract3b: ContractStory = CONTRACT_STORY['3b'];
