/** Contract 5a: one ship that no longer listens to anybody. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';
import { ORDERS, TRUCE, WON } from './contract-5';
import type { TaleContract } from './types';

export const CONTRACT_5A: TaleContract = {
  id: '5a', name: 'Dry dock',
  brief: ['Stop the gunship Contempt of Court by day 150.', 'It hunts your haulers until you do. Then find out who sent it.'],
  opening: [
    { id: '5a-hello', who: 'marlow', when: 'At the start', lines: ['There is a very large gunship eating our haulers, captain. It is called Contempt of Court.', 'Head office would like it to stop by day 150. So would the haulers.'], replies: [{ text: 'With what?' }] },
    { id: '5a-dock', who: 'marlow', when: 'As soon as the first call is answered', lines: ['With a fleet! Open Fleet, pick a hull, and drag parts onto it. A fighter takes two, a bastion takes four.', 'Up to six ships can fight at once. Late Fee has asked to go first. It always asks.'], replies: [{ text: 'On it' }] },
    TRUCE,
    { id: '5a-truce', who: 'vex', when: 'Day 3 or later, only if there is a truce with Vex', lines: ['You will say that we have a truce. We do. The Contempt of Court does not recognise it.', 'It does not recognise me. I taught that crew to obey the seal, and never mind who holds it. I was proud of that.'], replies: [{ text: 'So I may shoot at it?', likely: 'Yes. Fighting this ship does not break the truce.', effects: [] }] },
  ],
  mid: [
    { id: '5a-hit', who: 'crew', when: 'The gunship first attacks a hauler', lines: ['It went for the hauler, captain. It came out of the dark side, very slowly, with all its lamps on.', 'It knows we can see it. That is the horrible part.'], replies: [{ text: 'We will stop it' }] },
    {
      id: '5a-fighter', who: 'wren', when: 'Day 45 or later', lines: ['The harbour has a fighter that it does not need. It has been cleaned. It is 130 credits.', 'I would not ask what it did before. It was not careful.'],
      odo: 'That is my fighter! That is my dent! I made that dent on my birthday!',
      replies: [
        { text: 'Buy the fighter', likely: 'Costs 130 credits. Brings a fighter.', effects: [{ credits: -130 }, { ship: 'fighter' }] },
        { text: 'We build our own', likely: 'Costs nothing. Odo asks after the dent all evening.', effects: [] },
      ],
    },
    { id: '5a-racks', who: 'crew', when: 'Our fleet reaches four ships', lines: ['Four ships! It is starting to look like we mean it.', 'The missile racks run dry very quickly, so shout when. And shout early. Dave is a bit deaf.'], replies: [{ text: 'I will shout for Dave' }] },
    { id: '5a-half', who: 'vex', when: 'The gunship first leaves a battle damaged', lines: ['You have dented it. Nobody has dented it before. It has gone home to look at itself.', 'I should be furious. I find that I am whistling. Please do not record it.'], replies: [{ text: 'I heard nothing' }] },
    { id: '5a-harbour', who: 'crew', when: 'Day 70 or later, while the gunship is still out', lines: ['It has just chased a harbour boat, captain. They all got away. But it is meant to be on nobody\'s side but Vex\'s.', 'Then it stopped, and turned round twice. We think it was reading something.'], odo: 'My people! In my boats! ...Wren will be beside himself.', replies: [{ text: 'Reading what?' }] },
    ...ORDERS,
  ],
  won: WON,
  lost: {
    deadline: [{ who: 'marlow', lines: ['Day 150, and it is still out there. The haulers have stopped coming. That is one licence.', 'It still circles the landing pad every evening. I think it misses them.'] }],
    command: [{ who: 'crew', lines: ['It came for command in the end. We got everyone out. It waited until we had, I will give it that.'] }],
  },
};

/** The old words, which are played until the calls above have their days in src/app/story/tale/contract-5a.ts. */
export const contract5a: ContractStory = CONTRACT_STORY['5a'];
