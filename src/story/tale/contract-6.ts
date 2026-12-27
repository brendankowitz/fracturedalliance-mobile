/** Contract 6: win the Elder, by asking or by pushing. Nobody employs us any more. The harbour raids us, and means well. */
import { CONTRACT_STORY, type ContractStory } from '../contracts';
import type { Step } from './court';
import { spoken, type TaleCall, type TaleContract } from './types';

const ASKED = { elder: 'asked' } as const, PUSHED = { elder: 'pushed' } as const;

/** Shown between the two taps, to whoever has already stormed the court and is about to push the Elder too. */
export const LAST_WARNING = 'You pushed Vex as well. If you do this, nobody is left who will make the call with you. The harbour can then only be taken by force.';

/** Asking: something for their roof, a raid held off, and then the recording. */
const ASKING: readonly TaleCall[] = [
  {
    id: '6-ask-roof', who: 'elder', only: ASKED, when: 'The day after we asked', lines: ['Everybody who comes here wants something. Sit. It is all right. We only like to know.', 'First, the roof. We do not talk about the old days under a hole.'],
    odo: 'Take them good verdite. They will look at the back of it.',
    replies: [
      { text: 'We will mend your roof', likely: 'Costs 10 verdite. The Elder trusts us more.', effects: [{ crates: { ore: 'verdite', n: -10 } }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Not today', likely: 'Costs nothing. The hole stays, and so does the question.', effects: [] },
    ],
  },
  { id: '6-ask-raid', who: 'elder', only: ASKED, when: 'After the first harbour raid is held off, once we have asked', lines: ['The harbour\'s ships came, and you stood in front of us. We saw it. We see most things. We have no curtains.', 'Nobody has stood there before. It is a good place to stand.'], replies: [{ text: 'We were passing' }] },
  { id: '6-ask-read', who: 'elder', only: ASKED, when: 'Their trust is high enough to be asked for the last time', lines: ['You have a piece of metal, and you walk round it. So it is about us.', 'Read it to us. Slowly. There is time.'], replies: [{ text: 'Play recording six' }] },
];
/** Pushing: sirens, ships, lights, and then nobody. */
const PUSHING: readonly TaleCall[] = [
  {
    id: '6-push-start', who: 'elder', only: PUSHED, when: 'Our engines are lit and turned towards their rock', lines: ['You have lit your engines. We see them. You did not ask us anything. We would have remembered.', 'We are taking the children first, and then the chairs. Give us time.'],
    replies: [{ text: 'Take all the time you need', after: [{ who: 'elder', lines: ['That is kind. It is a strange place to keep it.'] }] }, { text: 'It is for Concord', after: [{ who: 'elder', lines: ['They said so the last time.'] }] }],
  },
  { id: '6-push-boats', who: 'crew', only: PUSHED, when: 'Halfway there', lines: ['The last of their ships is clear, captain. We counted them twice, and then Hobb counted them.', 'Hobb is Grund. Hobb has stopped talking to us. It is hard to tell, but we can tell.'], replies: [{ text: 'Keep the sirens on' }] },
  { id: '6-push-vex', who: 'vex', only: { vex: 'asked', elder: 'pushed' }, when: 'The day after the rocks have touched', lines: ['You have joined two places without a form. I would overlook the form.', 'You asked me, captain. I had thought that it was a habit.'], replies: [{ text: 'There was no time', after: [{ who: 'vex', lines: ['There was no time that night, either. I stamped it.'] }] }] },
];

/** When the two rocks touch, and recording 6 is played: to the Elder, or in their empty hall. */
export const THE_VOICE: readonly Step[] = [
  { recording: 6 },
  { only: ASKED, ...spoken('elder', { 'voice-know': 'We know that voice. We have had thirty-one years to remember it.', 'voice-week': 'We heard it again this week, on the harbour\'s line. We put it down, and did not know why. Now we know why.' }), replies: [
    { text: 'It is Wren', after: [{ only: ASKED, ...spoken('elder', { 'voice-nobody': 'So. Nobody ignored us. Nobody was told.', 'voice-chair': 'We have been angry with three peoples for thirty-one years. We shall need a bigger chair, to apologise from.' }) }] },
  ] },
  { only: ASKED, ...spoken('elder', { 'voice-hand': 'A log shows a desk. It does not show a hand. We can say whose it was.', 'voice-closer': 'We will say so in front of his own people. Bring your rock closer. Slowly. We have put out lamps, so that you can see the edge.' }), replies: [{ text: 'Here we come' }] },
  { only: PUSHED, who: 'odo', plain: 'It plays in an empty hall. The lamps have been switched off, in a row.', lines: ['That is him. That is how he said it to me. With the little stop in the middle.', 'They could have told everybody whose voice that is. They were the only ones who could. ...It is a very big hall.'], replies: [{ text: 'We have the recording' }] },
];

export const CONTRACT_6: TaleContract = {
  id: '6', name: 'Crossfire',
  brief: ['Win over the Elder by day 150: ask them, or join their rock to ours by force.', 'The harbour will raid you all the while. It thinks that it is rescuing Odo.'],
  opening: [
    { id: '6-hello', who: 'marlow', look: 'advisor', when: 'At the start', lines: ['Good morning, captain. Nobody told me to say that. I have no orders at all. I keep putting my foot down where there used to be a stair.', 'I did take the licences with me when I left. I think of them as a leaving present.'], replies: [{ text: 'Good morning, Marlow' }] },
    { id: '6-money-vex', who: 'vex', only: { vex: 'asked' }, when: 'As soon as that is answered', lines: ['The court has voted you a sum of money. The vote was one to nothing.', 'It is for engines, and for whatever else it takes. I have left the reason blank. I have never done that before.'], replies: [{ text: 'Thank you, Vex' }] },
    { id: '6-money-crew', who: 'crew', only: { vex: 'stormed' }, when: 'As soon as that is answered', lines: ['We have counted the court\'s money, captain. It is enough for engines.', 'There was a note in the box. It said "For repairs to the door". We thought you should know.'], replies: [{ text: 'Put it to use' }] },
    {
      id: '6-home-vex', who: 'odo', only: { vex: 'asked' }, when: 'As soon as that is answered', lines: ['I rang home! I said, it is me, it is Odo! They told me that I ought to be ashamed.', 'Wren has said that I am Vex\'s prisoner, and that my voice is a trick. So now my own people are coming to rescue me. With guns.'],
      replies: [{ text: 'What will convince them?', after: [{ who: 'odo', lines: ['The recordings. And somebody who was there, and has never told a lie in their life. That is not me, my friend. That is the Elder.'] }] }],
    },
    {
      id: '6-home-you', who: 'odo', only: { vex: 'stormed' }, when: 'As soon as that is answered', lines: ['I rang home! I said, it is me, it is Odo! They told me that I ought to be ashamed.', 'Wren has said that I am your prisoner, and my voice is a trick. After the court, they believe it. They are coming to rescue me. With guns.'],
      replies: [{ text: 'What will convince them?', after: [{ who: 'odo', lines: ['The recordings. And somebody who was there, and has never told a lie in their life. That is not me, my friend. That is the Elder.'] }] }],
    },
    {
      id: '6-elder', who: 'elder', when: 'Day 3', lines: ['The harbour has put ships along our wall. It says that we are too close. We have not moved. The sky has.', 'We called for help once. We do not do it twice. So this is not a call. We are only telling you.'],
      replies: [{ text: 'What happened, the first time?', after: [{ who: 'elder', lines: ['We rang all night. Nobody came. It was a long time ago. It was yesterday.'] }] }, { text: 'I hear you', after: [{ who: 'elder', lines: ['That is more than we are used to.'] }] }],
    },
    {
      id: '6-wren', who: 'wren', when: 'As soon as that is answered', lines: ['I believe you have the Elder on the other line, captain. I should let it ring. They do go on.', 'The harbour asks for very little. Stand aside, and your prices can be what they were.'],
      odo: 'Do not shout at him. ...I would like to be the one who shouts at him.',
      replies: [
        { text: 'You held back a call', after: [{ who: 'wren', lines: ['It was a very busy night. The lines were down. Most of them. The east trunk went, and the hill, one does what one can, and it was very loud.', 'I should like to know who has been upsetting you.'] }] },
        { text: 'No, thank you', after: [{ who: 'wren', lines: ['As you like. Each to their own. I shall let your line stay open for now. As a courtesy.'] }] },
      ],
    },
    {
      id: '6-choose', who: 'marlow', look: 'advisor', when: 'As soon as that is answered', lines: ['There are two ways to win the Elder, captain. One of them is to ask.', 'The other has engines on it. It is quicker. I have been in the room for "quicker". Do have a think.'],
      odo: 'Ask them. Please. I have seen what comes of not asking. I was in it.',
      replies: [
        { text: 'Ask the Elder', likely: 'Takes goods and time, with the harbour raiding us. Their people stay, and the Elder can speak for us at the harbour.', deed: 'ask-elder', effects: [] },
        { text: 'Push the rocks together', likely: 'Takes engines and ember. Their people leave in their ships, everybody trusts us less, and nobody speaks for us at the harbour.', deed: 'push-elder', effects: [] },
      ],
    },
  ],
  mid: [
    { id: '6-engines', who: 'marlow', look: 'advisor', when: 'Day 8 or later', lines: ['You may build your own engines now, captain. 600 credits each, on the front rim, and they burn 1 ember a day.', 'With those you can fly the rock. You can also lean it on somebody. I shall leave that sentence there.'], replies: [{ text: 'I will be careful' }] },
    { id: '6-ships-vex', who: 'vex', only: { path: '5b', vex: 'asked' }, when: 'Contract 5a was skipped, and there are no ships yet', lines: ['The court lends you three ships. Please open Fleet, and drag on what you need.', 'You have to sign for each one. You also have to sign for the pen.'], replies: [{ text: 'Where do I sign?' }] },
    { id: '6-ships-crew', who: 'crew', only: { path: '5b', vex: 'stormed' }, when: 'Contract 5a was skipped, and there are no ships yet', lines: ['Nobody will lend us ships, so we asked the cook\'s sister. She has two. One is mostly a bakery.', 'Open Fleet, captain, and drag some guns on. Leave the ovens in. The pilots insist.'], replies: [{ text: 'The ovens can stay' }] },
    { id: '6-raid', who: 'crew', when: 'The first harbour ships are seen', lines: ['Harbour ships, captain! They are shouting that they have come to set Odo free.', 'We can only hold them off. Nobody wants to hurt them. Half of them send us a card at new year.'], odo: 'I am free! Go home! Have you eaten? ...They cannot hear me. They look thin.', replies: [{ text: 'Hold them off, gently' }] },
    { id: '6-bare', who: 'crew', when: 'Ships are coming for us, no turret works, and no ship but Late Fee is at home', lines: ['Ships are coming, captain, and not one turret up here works. We counted twice. It did not take long.', 'If the command centre falls, the whole contract goes with it. A turret beside it would help us sleep.'], replies: [{ text: 'A turret, then' }] },
    { id: '6-hurt', who: 'crew', when: 'The first time our command centre is damaged', lines: ['That was the command centre, captain! It is still standing. One more hit and it is not, and then we have lost.', 'Tap it and repair it before anything else. The kettle can wait. We cannot believe we said that.'], replies: [{ text: 'Repair it now' }] },
    ...ASKING, ...PUSHING,
    { id: '6-soup', who: 'crew', when: 'Day 10 or later', lines: ['So it was Odo at the soup, all that time. We have held a meeting about it.', 'We would like it to go on, please.'], odo: 'I heard them vote. It was unanimous! I wept in the leeks.', replies: [{ text: 'So would I' }] },
    { id: '6-late', who: 'wren', when: 'Day 80 or later', lines: ['Everything is quite calm here, captain. Some of our ferries are late. It is only the ones that ask questions.', 'I have been one step behind for thirty-one years. You would be surprised how little anybody looks back.'], replies: [{ text: 'We are looking now' }] },
  ],
  won: [
    { who: 'elder', only: ASKED, lines: ['Two rocks, and one street down the middle. Somebody has already put a bench on it.', 'Our children have been over your fence eleven times. When you go to the harbour, we are coming with you.'] },
    { who: 'crew', only: PUSHED, lines: ['It is done, captain. The two rocks are one. You can walk right across.', 'Nobody has. There is a chair in the middle of their hall. They must have run out of room in the ships.'] },
  ],
  lost: {
    deadline: [{ who: 'marlow', look: 'advisor', lines: ['Day 150, captain, and we are all still shouting across a gap. That is one licence.', 'I only brought so many. I ought to have filled my pockets.'] }],
    command: [{ who: 'crew', lines: ['Command is down, captain. The harbour\'s people came in to free Odo, and he gave them soup.', 'They said that it was a very good trick. They took him home for it, and he walked back.'] }],
  },
};

/** Stand-ins, which are played until the calls above have their days in src/app/story/tale/contract-6.ts. What the crew say of turrets and of a damaged command centre is as true here. */
const crew = CONTRACT_STORY['6'].mid.filter(({ id }) => id === '6-bare' || id === '6-hurt');

export const contract6: ContractStory = {
  id: '6', name: 'Crossfire',
  brief: ['By day 110, bring the Elder’s rock to ours. Ask them, or push.', 'The harbour does not want it, and comes from day 24.'],
  opening: [
    { id: '6-first-wren', who: 'wren', when: 'At the start', lines: ['You have Odo, I hear. My people hear it too. They want to come and fetch him.', 'I told them to wait until day 24. I am sure it is all a misunderstanding.'], replies: [{ text: 'You told them that' }] },
    { id: '6-first-elder', who: 'elder', when: 'As soon as Wren’s call is answered', lines: ['You say that somebody was ignored on purpose that night. We would like to hear it. Not yet.', 'First let us see whether you can stand still in a storm.'], replies: [{ text: 'We will' }] },
    { id: '6-way', who: 'marlow', when: 'As soon as the Elder’s call is answered', lines: ['We want them beside us, captain. Properly beside us. One place, with a bridge.', 'If they trust us, and we hold off three raids, they will hear us. I have written it on the kettle.'], replies: [{ text: 'Then we stand still' }] },
  ],
  mid: [
    { id: '6-first-engines', who: 'marlow', when: 'Day 8 or later', lines: ['You may build engines now, captain. Vex signed for it, in very small letters.', 'Two of them could push a whole rock into ours. I only say so because it is true. I would ask.'], replies: [{ text: 'So would I. Probably' }] },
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
