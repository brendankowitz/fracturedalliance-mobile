/** Contract 3a: find a rock with nightglass, while the harbour looks for the same one. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';
import { CLOSED, GUEST } from './contract-3';
import type { TaleContract } from './types';

export const CONTRACT_3A: TaleContract = {
  id: '3a', name: 'Unclaimed',
  brief: ['Settle a rock with nightglass, and ship 20 crates of it by day 130.', 'The harbour\'s scouts are looking too.'],
  opening: [
    CLOSED,
    { id: '3a-hello', who: 'marlow', when: 'As soon as that is answered', lines: ['I am so sorry about your neighbour, captain. He rang me once by mistake. He wanted the fish market. He asked how I was.', 'Now. Head office has seen a nightglass vase, and they all want one. That is 20 crates by day 130. Find a rock that has some.'], replies: [{ text: 'Where do I look?' }] },
    { id: '3a-scout', who: 'marlow', when: 'As soon as that is answered', lines: ['Open Scan, and drag from Anvil to anywhere dark. Late Fee will go and have a look.', 'It is a very brave ship. It has to be. Have you seen it?'], replies: [{ text: 'Sending it out' }] },
  ],
  mid: [
    ...GUEST,
    {
      id: '3a-map', who: 'wren', when: 'Day 16 or later, when a harbour scout first passes ours', lines: ['One of my scouts has passed one of yours. I have asked them not to wave. It was taking up time.', 'We are looking for the same rock. I can sell you a copy of our map. It is 60 credits. It used to be 40.'],
      odo: 'Sixty! But he has to be careful, with me gone. I was the one who was careless.',
      replies: [
        { text: 'Buy the map', likely: 'Costs 60 credits. 2 rocks light up.', effects: [{ credits: -60 }, { scan: 2 }] },
        { text: 'We will find our own way', likely: 'Costs nothing. His scouts go on looking, and do not wave.', effects: [] },
      ],
    },
    { id: '3a-found', who: 'crew', when: 'Nightglass is first seen on the map', lines: ['Found it, captain. Violet, all along one side. It is very pretty and there is no air.', 'Send settlers over. They will want housing, air, water and power, same as here.'], replies: [{ text: 'On it' }] },
    { id: '3a-settled', who: 'crew', when: 'The second rock is settled', lines: ['We are down! There is not much here. Somebody has already named the big stone Steve.', 'If there is no ice, send a freighter with water. Raiders do like a freighter, so watch it.'], replies: [{ text: 'Say hello to Steve' }] },
    {
      id: '3a-offer', who: 'wren', when: 'The first nightglass is in store', lines: ['The harbour will take 4 crates of nightglass, at 120 credits for the four. My predecessor would have said 160.', 'He is not here to say it. I am sorry. That was meant kindly.'],
      odo: 'I would have said 160. I would have paid it in spring. But I would have said it.',
      replies: [
        { text: 'Sell him 4', likely: 'Costs 4 nightglass, which will not count towards the goal. Brings 120 credits.', effects: [{ crates: { ore: 'nightglass', n: -4 } }, { credits: 120 }] },
        { text: 'These are for the goal', likely: 'Costs nothing. Wren thanks you for your time.', effects: [] },
      ],
    },
    { id: '3a-late', who: 'marlow', when: 'Day 95 or later, with fewer than 10 nightglass shipped', lines: ['No hurry, captain! Well, some hurry. Day 130 is closer than it looks from there.', 'The hauler comes every 12 days, so do count haulers, not days.'], replies: [{ text: 'Understood' }] },
  ],
  won: [{ who: 'marlow', lines: ['20 crates of nightglass! Head office has its vase.', 'They have put it in a cupboard, for safety. You did beautifully, captain.'] }],
  lost: {
    deadline: [{ who: 'marlow', lines: ['Day 130, captain, and no vase. That is one licence.', 'The harbour found some. It has sent us a photograph of it, and a bill for the photograph.'] }],
    command: [{ who: 'crew', lines: ['Command is gone, captain. We are all on the other rock, sitting on Steve.', 'Mirrel brought a very large sack of flour across. It coughs.'] }],
  },
};

/** The old words, which are played until the calls above have their days in src/app/story/tale/contract-3a.ts. */
export const contract3a: ContractStory = CONTRACT_STORY['3a'];
