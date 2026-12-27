/** Contract 5b: a rock full of missiles that no longer listens to anybody. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';
import { ORDERS, TRUCE, WON } from './contract-5';
import type { TaleContract } from './types';

export const CONTRACT_5B: TaleContract = {
  id: '5b', name: 'Answering fire',
  brief: ['Flatten six buildings in one barrage by day 150.', 'They have silos too. Then find out who sent the orders.'],
  opening: [
    { id: '5b-hello', who: 'marlow', when: 'At the start', lines: ['The Chelk have something called the Annex, captain. It is a rock full of missiles and shelving. It has stopped taking calls.', 'Flatten six of its buildings in one barrage by day 150. Head office says five is just rude.'], replies: [{ text: 'And if they fire back?' }] },
    { id: '5b-silo', who: 'marlow', when: 'As soon as the first call is answered', lines: ['Then you will see it coming, with a ring wherever it lands. Turrets shoot missiles down, bless them.', 'Build silos, and fill them. Then draw a line across their rock: short hits hard, long hits wide.'], replies: [{ text: 'On it' }] },
    TRUCE,
    { id: '5b-truce', who: 'vex', when: 'Day 3 or later, only if there is a truce with Vex', lines: ['The Annex will be firing on you. My clerks have left it. It runs by itself now, on whatever comes in the post.', 'I have asked it to stop. It has given me a number. I am ninth.'], replies: [{ text: 'So I may fire back?', likely: 'Yes. Firing on the Annex does not break the truce, and nobody is in it.', effects: [] }] },
  ],
  mid: [
    { id: '5b-catcher', who: 'crew', when: 'Day 9 or later, when there are no plans for the catcher', lines: ['The Annex will send us something, captain, and it will not be a hauler. It will be too pointy.', 'A missile catcher would help. Its plans come with a hauler, so now is good. It takes no interest in ships. We know people like that.'], replies: [{ text: 'Noted' }] },
    { id: '5b-first', who: 'crew', when: 'Their first missiles land', lines: ['That was them. They were aiming for the canteen. It was fish day, so opinion is divided.', 'A shield takes three hits before it needs a rest. We would like one over the bunks.'], replies: [{ text: 'On it' }] },
    { id: '5b-decoy', who: 'crew', when: 'Our first barrage is mostly shot down', lines: ['Their turrets got nearly all of it. Send decoys in the next one. Turrets shoot at those instead.', 'They do no damage at all. We have named them after our brothers-in-law.'], replies: [{ text: 'Send them all' }] },
    {
      id: '5b-elder', who: 'elder', when: 'Day 60 or later', lines: ['There is a library under their rock. It is ours. It was ours.', 'Do not use burners. Fire does not read.'],
      odo: 'I still have a book from there. Do not tell them. It is about boats.',
      replies: [
        { text: 'I will help you move it', likely: 'Costs 80 credits. The Elder trusts us more.', effects: [{ credits: -80 }, { trust: { who: 'grund', n: 1 } }] },
        { text: 'I cannot promise that', likely: 'Costs 1 trust with the Elder.', effects: [{ trust: { who: 'grund', n: -1 } }] },
      ],
    },
    { id: '5b-gunship', who: 'crew', when: 'Day 75 or later', lines: ['You know Vex\'s gunship, captain? It has been seen again. It is going round in circles, with its lamps on.', 'It chased a harbour boat. Then it chased a cloud. Everybody is all right, and so is the cloud.'], replies: [{ text: 'Keep out of its way' }] },
    { id: '5b-close', who: 'marlow', when: 'A barrage flattens four or five buildings', lines: ['So close! Head office watched it with popcorn.', 'It must be six in one go, captain. Any that are smoking are halfway there, so do not let them tidy up.'], replies: [{ text: 'Understood' }] },
    ...ORDERS,
  ],
  won: WON,
  lost: {
    deadline: [{ who: 'marlow', lines: ['Day 150, and the Annex is still standing. That is one licence.', 'It has added another shelf. Nobody told it to.'] }],
    command: [{ who: 'crew', lines: ['Command took a direct hit. Everyone was at lunch. For once, thank heaven for fish day.'] }],
  },
};

/** The old words, which are played until the calls above have their days in src/app/story/tale/contract-5b.ts. */
export const contract5b: ContractStory = CONTRACT_STORY['5b'];
