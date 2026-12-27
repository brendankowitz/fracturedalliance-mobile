/** The two endings of the new story: by choice, or by force. Every line in them has a lasting name for its voice. */
import type { Step } from './court';
import { spoken, type TaleTalk } from './types';

export interface TaleEnding {
  readonly id: 'choice' | 'force';
  readonly name: string;
  /** Shown under the button, before it is chosen. */
  readonly means: string;
  readonly before: readonly Step[];
  /** What is said during the last act, in order, over whatever else is going on. */
  readonly during: readonly TaleTalk[];
  readonly after: readonly Step[];
  /** The glass lights up once more, and rings until it is answered. It is nobody we know. */
  readonly lastCall: Step;
  /** The very last words, under the last picture. */
  readonly last: string;
  /** Of the open belt that this ending leaves behind. One of the calls is heard as it begins, before any ship has come. */
  readonly belt: { readonly note: string; readonly calls: readonly TaleTalk[] };
}

const VEX = { only: { vex: 'asked' } } as const, NO_VEX = { only: { vex: 'stormed' } } as const, ELDER = { only: { elder: 'asked' } } as const, NO_ELDER = { only: { elder: 'pushed' } } as const;

const CHOICE: TaleEnding = {
  id: 'choice', name: 'Ring Wren',
  means: 'Keep his line open for 20 days, so that his own people can hear, while he tries to cut it. They decide.',
  before: [
    { look: 'advisor', ...spoken('marlow', { 'choice-line': 'The line is yours, captain. I shall hold it open for as long as it takes.', 'choice-practice': 'I have had practice at staying on a line. This time I shall mind who picks up.' }) },
    { ...VEX, ...spoken('vex', { 'choice-court': 'This court will listen. It will not speak. That is also a first.' }) },
    { ...ELDER, ...spoken('elder', { 'choice-chair': 'We have pulled our chair up to the glass. Go on. Ring.' }) },
    {
      ...spoken('wren', { 'choice-harbour': 'Harbour.', 'choice-oh': '...Oh. It is you.' }),
      replies: [{ text: 'There is a call for you, Wren', after: [spoken('odo', { 'choice-hello': 'Hello, lad.' }), spoken('wren', { 'choice-not-him': 'That is a recording. That is not him. Anybody could sound like that.' }), spoken('odo', { 'choice-cap': 'You have your cap under your arm. You do that when you are frightened. Put it on, lad, you will catch cold.' })] }],
    },
  ],
  during: [
    spoken('wren', { 'choice-cut': 'I am going to cut this line. It is for everybody\'s safety.', 'choice-which': '...Which one is it? There are rather a lot of them.' }),
    spoken('crew', { 'choice-street': 'One deck has opened its doors, captain. They have put a lamp out, so that the next deck can see.' }),
    { ...VEX, ...spoken('vex', { 'choice-letter': 'He has written me a letter of complaint. It has arrived. That is how I know that he is desperate.' }) },
    { ...ELDER, ...spoken('elder', { 'choice-ringing': 'We are ringing the harbour again. All of us, one after another. This time they put us through.' }) },
    spoken('odo', { 'choice-brill': 'Brill rang me! She cooked on my ferries for forty years. She said, "You sound thin." She knew me, my friend!' }),
    spoken('wren', { 'choice-doors': 'They are opening the doors. I did not tell them to. Nobody is asking me.' }),
  ],
  after: [
    spoken('crew', { 'choice-chain': 'The harbour is open. Nobody gave the order. Somebody took hold of the chain, and then everybody was holding it.' }),
    {
      ...spoken('wren', { 'choice-minutes': 'It was to be two minutes. They were all up there being clapped. I only wanted them to wait for something, for once.' }),
      replies: [{ text: 'How many, Wren?', after: [spoken('wren', { 'choice-noun': '"How many people". It wants a noun.', 'choice-stopped': '...I do not know. I stopped writing them down.' })] }],
    },
    spoken('odo', { 'choice-soup': 'Come and sit down, lad. There is soup. Then there is a court, and I will walk there with you.', 'choice-coat': 'I will hold your coat.' }),
    { ...VEX, ...spoken('vex', { 'choice-judge': 'I cannot judge this. I was there that night. Nobody may judge their own case.', 'choice-bench': 'There will be one from each people. I have put out four chairs. I shall sit at the back.' }) },
    { ...NO_VEX, ...spoken('crew', { 'choice-no-judge': 'There will be one from each people to hear him, captain. We wrote to Vex, to ask for a judge.', 'choice-box': 'A chair came back. There was no letter. It was a good chair.' }) },
    { ...ELDER, ...spoken('elder', { 'choice-louder': 'We heard him say it. We had thought that it would be louder.', 'choice-down': 'We can put it down now. It was heavy. We had stopped noticing.' }) },
    { ...NO_ELDER, ...spoken('crew', { 'choice-copy': 'Nobody came from the halls to listen, captain. So we took them a copy. By hand. We knocked.', 'choice-shut': 'They did not open. But somebody took it in after we had gone.' }) },
    spoken('helion', { 'choice-helion': 'Our client is no longer available. Helion has closed the file. Thank you for holding.' }),
    spoken('wren', { 'choice-through': 'There is one more recording. It is the whole night. I kept it in my desk. ...I am putting it through.' }),
    { recording: 7 },
    {
      look: 'advisor', ...spoken('marlow', { 'choice-rang': 'I rang. I did ring. He said "One moment", and I waited.', 'choice-asked': 'I have thought, all this time, that it was how I asked. It was a perfectly nice way to ask. Wasn\'t it?' }),
      replies: [{ text: 'It was, Marlow', after: [{ look: 'advisor', ...spoken('marlow', { 'choice-lovely': '...Lovely.' }) }] }],
    },
    spoken('odo', { 'choice-home': 'I am home, my friend! I talked for an hour. Somebody asked me to stop. I have never been so happy.', 'choice-supper': 'I owe everybody a supper. I was planning it when I died. Seven o\'clock. That means nine.' }),
  ],
  lastCall: {
    ...spoken('somebody', { 'choice-answer': 'Hello? We were told, a long time ago, that there was no answer.', 'choice-anybody': 'Is anybody there?' }),
    replies: [{ text: 'Yes. We are here.' }],
  },
  last: 'Somebody rang. Somebody picked up.',
  belt: {
    note: 'Concord is in patches, and it is everybody\'s. All four peoples trade.',
    calls: [
      { who: 'odo', lines: ['My friend! We are laying the table. We have run out of chairs again, so bring one.'] },
      { who: 'marlow', look: 'advisor', lines: ['Good morning, captain! It is two ships at a time again. I would ask the neighbours what they need first.'] },
    ],
  },
};

const FORCE: TaleEnding = {
  id: 'force', name: 'Light the engines',
  means: 'Push the harbour in, slowly, with sirens and time to get clear, while he throws everything at you. Then all of Concord is yours.',
  before: [
    { look: 'advisor', ...spoken('marlow', { 'force-sirens': 'I shall sound the sirens, and I shall count the ferries. Nobody moves until I have counted them.', 'force-handle': 'You have your hand on the handle, captain. I know that handle.' }) },
    { ...VEX, ...spoken('vex', { 'force-advise': 'This court advises you to stop. I am saying it once. I shall not have to write it down. I will remember.' }) },
    { ...ELDER, ...spoken('elder', { 'force-ask': 'You asked us. It took you a long time, and we thought better of you for it. Why will you not ask them?' }) },
    {
      ...spoken('odo', { 'force-people': 'They are my people. They will go to the ferries, and they will help each other in. I taught them that.', 'force-quick': 'I would sooner not say anything else just now.' }),
      replies: [{ text: 'It will soon be over', after: [spoken('odo', { 'force-captain': 'Yes, captain.' })] }],
    },
  ],
  during: [
    spoken('wren', { 'force-ferries': 'All ferries, please. In good order. No. In any order. Please.' }),
    spoken('crew', { 'force-dark': 'The first deck has gone dark, captain. That was the last ferry out of it. We counted them twice.' }),
    spoken('odo', { 'force-kitchen': 'That is my kitchen. Everybody is out of it. ...Go slower.' }),
    { look: 'advisor', ...spoken('marlow', { 'force-standing': 'I could stop one of them. I am not touching anything. I am only saying that I have stood up.' }) },
    spoken('wren', { 'force-my-way': 'You see? Nobody asked them. You did it my way.' }),
  ],
  after: [
    spoken('crew', { 'force-boots': 'It has stopped. It is all in one piece. It is so quiet that we can hear our own boots.' }),
    spoken('helion', { 'force-helion': 'Congratulations. Helion admires a quick decision. Will you be renewing?' }),
    { ...VEX, ...spoken('vex', { 'force-form': 'On which form would you like to be obeyed? I have brought three.' }) },
    // Nobody whom we forced speaks to us. They write.
    { ...NO_VEX, ...spoken('crew', { 'force-form-sent': 'There is a form from Vex, captain. It asks on which form you would like to be obeyed.' }) },
    { ...ELDER, ...spoken('elder', { 'force-day-one': 'This is the first day. We will count them.' }) },
    { ...NO_ELDER, ...spoken('crew', { 'force-stone-sent': 'There is a stone from the Elder, captain. It says "The first day". They have left a lot of room under it.' }) },
    spoken('odo', { 'force-flag': 'They have given me my harbour back. It has your flag on it.', 'force-thank': 'Thank you, captain. That will be all, I think.' }),
    spoken('crew', { 'force-found': 'There was nobody at the switchboard, captain. Only this recording, in the drawer. The label says "Not yet".' }),
    { recording: 7 },
    { look: 'advisor', ...spoken('marlow', { 'force-heard': 'He told me that he had rung them at once. I believed that for thirty-one years. I thought that I would want to tell somebody.', 'force-majesty': 'Well. Lovely flying... Your Majesty.' }) },
  ],
  lastCall: {
    ...spoken('somebody', { 'force-please': 'Please! Stop the engines! Is anybody there?' }),
    replies: [{ text: 'Yes.' }],
  },
  last: 'Somebody rang. You ended the call.',
  belt: {
    note: 'Concord is whole, and quiet, and yours. Nobody trusts you.',
    calls: [
      { who: 'marlow', look: 'advisor', lines: ['Good morning, Your Majesty. There are no messages.', 'There are never any messages. I did check that the glass was working.'] },
      { ...VEX, who: 'vex', lines: ['Your permit to exist has been granted. You granted it. I have filed it under "awkward".'] },
      // Nobody whom we forced rings. They write, and our crew bring it.
      { ...NO_VEX, who: 'crew', lines: ['There is a form from Vex, captain. Your permit to exist has been granted. It says that you granted it.', 'It is filed under "awkward". There is a copy for us.'] },
      { ...NO_ELDER, who: 'crew', lines: ['There is a stone from the Elder, captain, with a note tied to it. The note says "Another day".', 'Nobody saw who brought it.'] },
    ],
  },
};
export const TALE_ENDINGS = { choice: CHOICE, force: FORCE } as const;
/** Said when it is won by force, where the pancakes would be wrong. */
export const WON_BY_FORCE: TaleTalk = { who: 'crew', lines: ['That is that, then. All of it, in one place. We saluted you, and then we did not know what to do with our hands.', 'The cook is making pancakes. Nobody has asked for one.'] };
