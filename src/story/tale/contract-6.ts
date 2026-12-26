/** What is said in contract 6 of the new story, where the Elder's rock is won. Stand-ins, until the scenes are written. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';

/** What the crew say of turrets and of a damaged command centre is as true here. */
const crew = CONTRACT_STORY['6'].mid.filter(({ id }) => id === '6-bare' || id === '6-hurt');

export const contract6: ContractStory = {
  id: '6', name: 'Crossfire',
  brief: ['By day 110, bring the Elder’s rock to ours. Ask them, or push.', 'The harbour does not want it, and comes from day 24.'],
  opening: [
    { id: '6-wren', who: 'wren', when: 'At the start', lines: ['You have Odo, I hear. My people hear it too. They want to come and fetch him.', 'I told them to wait until day 24. I am sure it is all a misunderstanding.'], replies: [{ text: 'You told them that' }] },
    { id: '6-elder', who: 'elder', when: 'As soon as Wren’s call is answered', lines: ['You say that somebody was ignored on purpose that night. We would like to hear it. Not yet.', 'First let us see whether you can stand still in a storm.'], replies: [{ text: 'We will' }] },
    { id: '6-way', who: 'marlow', when: 'As soon as the Elder’s call is answered', lines: ['We want them beside us, captain. Properly beside us. One place, with a bridge.', 'If they trust us, and we hold off three raids, they will hear us. I have written it on the kettle.'], replies: [{ text: 'Then we stand still' }] },
  ],
  mid: [
    { id: '6-engines', who: 'marlow', when: 'Day 8 or later', lines: ['You may build engines now, captain. Vex signed for it, in very small letters.', 'Two of them could push a whole rock into ours. I only say so because it is true. I would ask.'], replies: [{ text: 'So would I. Probably' }] },
    { id: '6-rescue', who: 'odo', when: 'The first raid from the harbour is over', lines: ['Those were my own people! They came to rescue me! I waved at them, and they shot at the wave.', 'They think that I am a trick. Me! I am much too big for a trick.'], replies: [{ text: 'Keep waving, Odo' }] },
    { id: '6-listen', who: 'elder', when: 'They trust us enough, and enough raids have been held off', lines: ['You stood still. We watched. Some of us brought chairs.', 'Come and read it to us. Find us on Scan, and tap our rock.'], replies: [{ text: 'We are coming' }] },
    ...crew,
  ],
  won: { who: 'elder', lines: ['We have read it, all of it. We know that voice. We have had thirty-one years to remember it.', 'We will say so to anybody. The bridge is nice. It creaks.'] },
  forced: { who: 'crew', lines: ['It holds, captain. It is one place now. Nobody over there is answering.', 'We found the sixth recording on a kitchen table. The kettle beside it was still warm.'] },
  lost: {
    deadline: { who: 'marlow', lines: ['Day 110, captain, and there is still a good deal of nothing between us and them.', 'They will wait. They are rather good at it.'] },
    command: { who: 'odo', lines: ['They hit the command! My own people! I taught that one to aim!', 'We begin again, my friend. I will wave harder.'] },
  },
};
