/** What is said in contract 2 of the new story. Vex comes by the rules, every time, and says so first. That matters later. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';

const { '2': old } = CONTRACT_STORY;

export const contract2: ContractStory = {
  ...old,
  mid: [
    ...old.mid,
    {
      id: '2-served-1', who: 'vex', when: 'Three days before the first raid',
      lines: ['This is your notice, in writing. The first hearing is on day 22.', 'I have used the correct form. You will find that my ships have, too.'],
      replies: [{ text: 'Thank you for the notice' }],
    },
    {
      id: '2-supper', who: 'odo', when: 'Day 32 or later',
      lines: ['The supper, my friend! Nobody has answered. Not Vex, not the Elder. Not even to say no to the soup.', 'It cannot be the post. Wren sends all of my post himself.'],
      replies: [{ text: 'Give them time' }],
    },
    {
      id: '2-served-2', who: 'vex', when: 'Three days before the second raid',
      lines: ['Your notice, in writing. The second hearing is on day 45, and more of us will attend.', 'You have not returned the first form. I have noted it, on another form.'],
      replies: [{ text: 'We used it to light the stove' }],
    },
    {
      id: '2-gunship', who: 'crew', when: 'When the gunship has gone by',
      lines: ['That was the Contempt of Court, captain. It is Vex\'s own gunship, and it is bigger than our habitat.', 'It had a look at us and flew on. We all stood very still.'],
      replies: [{ text: 'Good. Keep doing that' }],
    },
    {
      id: '2-served-3', who: 'vex', when: 'Three days before the third raid',
      lines: ['Your notice, in writing. The last hearing is on day 68.', 'Nobody shall ever say that this court came unannounced. I would not allow it.'],
      replies: [{ text: 'You are very thorough' }],
    },
    {
      id: '2-help', who: 'odo', when: 'The last raid is over, and his boat is at the dock',
      lines: ['My friend! You were raided? I have sent help! It set off before the first one, so it is nearly early.', 'It is me. I have brought 60 credits and a bucket. Where is the fire?'],
      replies: [{ text: 'It is out, Odo', likely: 'Brings 60 credits. He leaves the bucket.', effects: [{ credits: 60 }] }],
    },
  ],
};
