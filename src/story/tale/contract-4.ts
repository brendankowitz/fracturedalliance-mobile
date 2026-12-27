/** Contract 4: Vex asks for more each time, and Odo says no each time. He is wrong, and only Vex's trust says so. */
import { FETCHING } from './contract-3';
import { ABOUT_THREE } from './recordings';
import type { TaleContract } from './types';

/** Whoever is asked about a standing deal has signed a truce with Vex, however they came to it. */
export const SIGNED = 'truce-signed';
/** What Odo says of each demand, by its id in ../people.ts. The demands themselves are the same as ever. */
export const ODO_ON_DEMANDS: Readonly<Record<string, string>> = {
  'vex-1': 'Forty credits, to exist! I have existed for free for years. Say no.',
  'vex-2': 'Evidence that you have it? Send a drawing of it. Send a small drawing.',
  'vex-3': 'Money for a shadow! I sold a man a shadow once, but he wanted it. No.',
  'vex-4': 'Everybody I like digs with intent. Do not pay it, my friend.',
  'vex-5': 'An inspector? They will find the beans! No!',
  'vex-6': 'Let the court pay its own fine. How else will it learn?',
  'vex-7': 'Three hundred and fifty, for nothing at all? That was my trick! No.',
};

export const CONTRACT_4: TaleContract = {
  id: '4', name: 'The Magistrate',
  brief: ['Ship 320 crates by day 140.', 'Vex will send a demand every 12 days, and each is worse than the last.'],
  opening: [
    { id: '4-hello', who: 'marlow', when: 'At the start', lines: ['The Magistrate would like to talk, captain. At you, mostly. You will find it all under Comms.', '320 crates by day 140, please. Try not to agree to anything over 40 credits before lunch.'], replies: [{ text: 'Noted' }] },
    ...FETCHING,
    {
      id: '4-refuse', who: 'odo', look: 'hiding', when: 'As soon as Marlow has rung off', lines: ['Has the desk gone? Good. Listen. Vex will ask you for things. Say no, every time.', 'You do not pay somebody who blew up your ship. My ship. I am so angry that I am lending it to you.'],
      plain: 'Vex trusts you more for each demand you meet. Each one you refuse brings ships.',
      replies: [
        { text: 'What if it was not Vex?', after: [{ who: 'odo', look: 'hiding', lines: ['Then who? It was Vex\'s own seal. Nobody borrows a seal, my friend. It is not a ladder.'] }] },
        { text: 'I will think about it', after: [{ who: 'odo', look: 'hiding', lines: ['Think as long as you like. Then say no.'] }] },
      ],
    },
    {
      id: '4-truce', who: 'vex', when: 'Day 5 or later, only if Vex\'s trust is below 3', lines: ['The court offers a truce, captain. It is a very long document. It begins with a definition of "long".', 'I need trust of 3 to sign it. You have not got that. Meet my demands, and you might.'],
      odo: 'Ninety pages! Nobody honest needs ninety pages.',
      replies: [{ text: 'What do you want?', likely: 'A demand comes every 12 days. Each one met makes Vex trust us more.', effects: [] }, { text: 'Is there a short version?', likely: 'Costs nothing. That was the short version.', effects: [] }],
    },
    { id: '4-orders', who: 'marlow', when: 'Day 8 or later, only if contract 3b was skipped', lines: ['One more thing. Your neighbours may send you orders: so many crates, by such a day, for a good price.', 'Fill one and they will trust you more. Miss one and they will talk about you at dinner.'], replies: [{ text: 'Understood' }] },
    { id: '4-freight', who: 'marlow', when: 'Day 62, only if contract 3a was skipped', lines: ['Head office is lending you a freighter, and a small second rock to send it to.', 'It carries ore, water or air between the two. Raiders are very fond of it, so do keep an eye out.'], replies: [{ text: 'Understood' }] },
  ],
  mid: [
    ...ABOUT_THREE,
    { id: '4-alarm', who: 'crew', when: 'The first ships that Vex sends are seen', lines: ['Vex is sending ships, captain. When they get here, tap Alert. The turrets fire twice as fast, and we all get to shout.', 'And do answer Vex, under Comms. A demand that nobody meets comes back with ships.'], replies: [{ text: 'Alert, then Comms' }] },
    { id: '4-why', who: 'marlow', when: 'After the second demand', lines: ['You can refuse the Magistrate, and be raided. You can pay twice in a row, and be raided for looking rich.', 'I have a chart of which is cheaper. It is on fire. I should build a turret.'], replies: [{ text: 'On it' }] },
    {
      id: '4-sign', who: 'vex', when: 'Vex\'s trust reaches 3', lines: ['You have behaved so well that I had to check it was you. Here is the truce.', 'I will not attack without a warning. If you attack me, everyone will hear of it. In writing.'],
      odo: 'Do not sign it! ...Is that a good pen? It looks like a good pen.',
      replies: [
        { text: 'Sign it', likely: 'The raids stop. If we break it, Vex\'s trust drops to 0 and every other rival takes away 1.', deed: 'truce', effects: [] },
        { text: 'Not yet', likely: 'Costs nothing. The offer stays on the table, under a paperweight.', effects: [] },
      ],
    },
    {
      id: '4-deal', who: 'vex', when: 'The truce is signed', lines: ['The court will buy greyline from you with every hauler. It will pay more than the market does.', 'There is paperwork. I mention it as a benefit.'],
      odo: 'I do not like it. It is a good price. That is what I do not like.',
      replies: [
        { text: 'Make it a standing deal', likely: 'A few greyline every hauler, for a better price. Keep it and trust grows. Miss it and trust falls.', deed: 'deal', effects: [], leaves: SIGNED },
        { text: 'No deals', likely: 'Costs nothing. Vex files the refusal, happily.', effects: [], leaves: SIGNED },
      ],
    },
    {
      id: '4-folder', who: 'wren', when: 'Day 40 or later', lines: ['I understand that the court has a folder about you. Papers do go astray in the harbour post, captain. It is very sad.', 'Yours could be next. The fee is 80 credits.'],
      odo: 'He can do that? Lose things on purpose? ...What a clever boy.',
      replies: [
        { text: 'Lose my folder', likely: 'Costs 80 credits, and 1 trust with Vex. Brings 20 greyline in fines, if there is room.', effects: [{ credits: -80 }, { trust: { who: 'kryll', n: -1 } }, { crates: { ore: 'greyline', n: 20 } }] },
        { text: 'Leave my folder alone', likely: 'Costs nothing. Wren says that he never mentioned it.', effects: [] },
      ],
    },
    { id: '4-elder', who: 'elder', when: 'Day 52 or later', lines: ['We rang the harbour, about a roof. A polite voice answered. We put it down again.', 'We do not know why. We sat for a while.'], replies: [{ text: 'Are you all right?', after: [{ who: 'elder', lines: ['We have been worse. It was politer then, too.'] }] }, { text: 'I can ask about the roof', after: [{ who: 'elder', lines: ['No. We like the draught.'] }] }] },
    {
      id: '4-copy', who: 'crew', when: 'Day 66 or later', lines: ['Quill here, from stores. I am Chelk, captain. We keep a copy of everything. I have a copy of my breakfast.', 'Nobody has a copy of the order against Odo. I asked four cousins. That is not untidy. That is impossible.'],
      odo: 'So Vex hid it! ...Where does a Chelk hide a copy? No. Ask me something about soup.',
      replies: [{ text: 'Keep looking, Quill' }, { text: 'What would it mean?', after: [{ who: 'crew', lines: ['That it was never ours, captain. I would not say so at the harbour.'] }] }],
    },
    { id: '4-agent', who: 'odo', look: 'hiding', when: 'Day 80 or later', lines: ['Under Comms you can hire one agent, and send them to look, to meddle, or to make it seem that somebody else did it.', 'If they are caught, it costs you 2 trust. So hire a short one.'], replies: [{ text: 'People really do that?', after: [{ who: 'odo', look: 'hiding', lines: ['Make it seem like somebody else? All the time! ...Why are you looking at me like that?'] }] }, { text: 'Noted' }] },
    {
      id: '4-mirrel', who: 'crew', only: { guest: true }, when: 'Day 90 or later', lines: ['Mirrel here. I wrote to Odo the week I stopped flying for him, when Wren took over his rosters. I gave it in at the harbour post.', 'He never answered. I have held that against him ever since. He says that he never had it.'],
      odo: 'There is a gap behind the sorting shelf. Things fall in. I have lost whole sandwiches.',
      replies: [{ text: 'Do you believe that?', after: [{ who: 'crew', lines: ['About the sandwiches, yes.'] }] }, { text: 'What was in the letter?', after: [{ who: 'crew', lines: ['That I would miss him. I had put it more rudely.'] }] }],
    },
    {
      id: '4-boots', who: 'vex', when: 'Day 100 or later', lines: ['People are throwing boots at my ships. They shout "murderer". One of them can spell it.', 'This court has been called many things. Never untidy.'],
      replies: [{ text: 'I am sorry about the boots', after: [{ who: 'vex', lines: ['They have been filed by size. If you know anybody with one foot, there is a very nice left.'] }] }, { text: 'Maybe they have a reason', after: [{ who: 'vex', lines: ['They have a seal, and a newspaper. I should like to see the reason. I would keep it carefully.'] }] }],
    },
  ],
  won: [{ who: 'vex', lines: ['320 crates, on time, under my nose. The court has nothing to say.', 'It has said that in writing, at some length.'] }],
  lost: {
    deadline: [{ who: 'marlow', lines: ['Day 140, captain, and the crates are mostly at the courthouse. That is one licence.', 'It is hard to say no to somebody with that many forms.'] }],
    command: [{ who: 'vex', lines: ['Your command building has been closed by the court. And by the ships. It was mainly the ships.'] }],
  },
};
