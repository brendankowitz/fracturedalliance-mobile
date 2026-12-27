/** Contract 6: win the Elder, by asking or by pushing. Nobody employs us any more. The harbour raids us, and means well. */
import { RECORDINGS, written, type Heard } from './recordings';
import { spoken, type TaleCall, type TaleContract, type TaleTalk } from './types';

const ASKED = { elder: 'asked' } as const, PUSHED = { elder: 'pushed' } as const;
const FIRST_HALF = 3, SIX = RECORDINGS[6].heard;
const played = (heard: readonly Heard[]): TaleTalk => ({ who: 'somebody', look: 'recording', lines: written({ heard }), voiced: heard.flatMap((sound) => ('id' in sound ? [sound.id] : [])) });
/** Left by whoever has played it to the Elder, whatever they did after that. */
export const SIX_READ = '6-read';
/** Recording six, in two halves that fit on the glass. */
export const PLAY_SIX: readonly [TaleTalk, TaleTalk] = [
  played(SIX.slice(0, FIRST_HALF)),
  { ...played(SIX.slice(FIRST_HALF)), plain: RECORDINGS[6].after },
];

/** What the Elder says as we go. Nothing is settled before the two rocks touch, so all of it is true for whoever will push them. */
const ELDER: readonly TaleCall[] = [
  {
    id: '6-ask-roof', who: 'elder', when: 'Day 25 or later, once there are 10 verdite in store, while their trust is too low to ask them', lines: ['Everybody who comes here wants something. Sit. It is all right. We only like to know.', 'First, the roof. We do not talk about the old days under a hole.'],
    odo: 'Take them good verdite. They will look at the back of it.',
    replies: [
      { text: 'We will mend your roof', likely: 'Costs 10 verdite. The Elder trusts us more.', effects: [{ crates: { ore: 'verdite', n: -10 } }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Not today', likely: 'Costs nothing. The hole stays.', effects: [] },
    ],
  },
  { id: '6-ask-raid', who: 'elder', when: 'The first harbour raid has been held off', lines: ['The harbour\'s ships came to your rock. You held them off, and stayed. We saw it. We see most things. We have no curtains.', 'You could have moved out of the way. Most do. It is a good place to stand.'], replies: [{ text: 'It is where we live' }] },
  {
    id: '6-ask-read', who: 'elder', when: 'They trust us enough, and enough raids have been held off', lines: ['You have a piece of metal, and you walk round it. So it is about us.', 'Read it to us. Slowly. There is time.'],
    odo: 'It is clean, my friend. I finished it last night. I stopped at the first word. It is for them to hear.',
    replies: [{
      text: 'Play recording six', leaves: SIX_READ, after: [
        ...PLAY_SIX,
        spoken('elder', { 'voice-know': 'We know that voice. We have had thirty-one years to remember it.', 'voice-week': 'We heard it again when we rang the harbour about our roof, a while ago. We put it down, and did not know why. Now we know why.' }),
        spoken('elder', { 'voice-nobody': 'So. Nobody ignored us. Nobody was told.', 'voice-chair': 'We have been angry with three peoples for thirty-one years. We shall need a bigger chair, to apologise from.' }),
        { ...spoken('elder', { 'voice-hand': 'A log shows a desk. It does not show a hand. We can say whose it was.', 'voice-closer': 'We will say so in front of his own people. Ask us over, and we will bring our rock to yours. Slowly. We have put out lamps.' }), plain: 'Open Scan, tap their rock, and ask them.' },
      ],
    }],
  },
  {
    id: '6-push-start', who: 'elder', when: 'We could push them, and they would not come if we asked', lines: ['You have lit your engines. We see them. You did not ask us anything. We would have remembered.'],
    replies: [{ text: 'We came to ask', after: [{ who: 'elder', lines: ['That is kind. It is a strange thing to ask with.'] }] }, { text: 'It is for Concord', after: [{ who: 'elder', lines: ['They said so the last time.'] }] }],
  },
];

/** What will convince them, for whoever has kept any of the first four, and for whoever has burned them all. */
const THE_ELDER = 'And somebody who was there, and has never told a lie in their life. That is not me, my friend. That is the Elder.';
const CONVINCE: readonly TaleTalk[] = [
  { who: 'odo', only: { kept: [1, 4] }, lines: ['The recordings. The ones we kept.', THE_ELDER] },
  { who: 'odo', only: { kept: [0, 0] }, lines: ['The two recordings that are left.', THE_ELDER] },
];

/** What has become of the gunship, for whoever never met it, and for whoever did. */
const LATER = 'Day 14 or later';
const GUNSHIP: readonly TaleCall[] = [
  { id: '6-gunship-home', who: 'vex', only: { path: '5b', vex: 'asked', heard: '5b-gunship' }, when: LATER, lines: ['I flew out to the gunship myself, and showed the crew which of their orders were false. It was most of them.', 'It has come home. It is very embarrassed. It has filled in the form.'], replies: [{ text: 'Is there a form for that?' }] },
  { id: '6-gunship-adrift', who: 'crew', only: { path: '5b', vex: 'stormed', heard: '5b-gunship' }, when: LATER, lines: ['Nobody went out to the gunship, captain. It has drifted off, past the ice, with its lamps on.', 'People say they have seen it. People say it waved.'], replies: [{ text: 'Wave back' }] },
  { id: '6-gunship-sorry', who: 'vex', only: { path: '5a', vex: 'asked' }, when: LATER, lines: ['The crew of the Contempt of Court have written to apologise to you. In alphabetical order.', 'I have written to them. I said that they had obeyed the seal, and that I would rather they had rung.'], replies: [{ text: 'So would I' }] },
  { id: '6-gunship-bread', who: 'crew', only: { path: '5a', vex: 'stormed' }, when: LATER, lines: ['The gunship\'s crew would like to go home, captain. We told them that the court is shut.', 'They have asked if they may stay. One of them can make bread.'], replies: [{ text: 'Then they stay' }] },
];

export const CONTRACT_6: TaleContract = {
  id: '6', name: 'Crossfire',
  brief: ['Win over the Elder by day 110: ask them, or join their rock to ours by force.', 'The harbour will raid you all the while. It thinks that it is rescuing Odo.'],
  opening: [
    { id: '6-hello', who: 'marlow', look: 'advisor', when: 'At the start', lines: ['Good morning, captain. Nobody told me to say that. I have no orders at all. I keep putting my foot down where there used to be a stair.', 'I did take the licences with me when I left. I think of them as a leaving present.'], replies: [{ text: 'Good morning, Marlow' }] },
    { id: '6-money-vex', who: 'vex', only: { vex: 'asked' }, when: 'As soon as that is answered', lines: ['The court has voted you a sum of money. The vote was one to nothing.', 'It is for engines, and for whatever else it takes. I have left the reason blank. I have never done that before.'], replies: [{ text: 'Thank you, Vex' }] },
    { id: '6-money-crew', who: 'crew', only: { vex: 'stormed' }, when: 'As soon as that is answered', lines: ['We have counted the court\'s money, captain. It is enough for engines.', 'There was a note in the box. It said "For repairs to the door". We thought you should know.'], replies: [{ text: 'Put it to use' }] },
    {
      id: '6-home-vex', who: 'odo', only: { vex: 'asked' }, when: 'As soon as that is answered', lines: ['I rang home! I said, it is me, it is Odo! They told me that I ought to be ashamed.', 'Wren has said that I am Vex\'s prisoner, and that my voice is a trick. So now my own people are coming to rescue me. With guns.'],
      replies: [{ text: 'What will convince them?', after: CONVINCE }],
    },
    {
      id: '6-home-you', who: 'odo', only: { vex: 'stormed' }, when: 'As soon as that is answered', lines: ['I rang home! I said, it is me, it is Odo! They told me that I ought to be ashamed.', 'Wren has said that I am your prisoner, and my voice is a trick. After the court, they believe it. They are coming to rescue me. With guns.'],
      replies: [{ text: 'What will convince them?', after: CONVINCE }],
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
        {
          text: 'How do we ask them?', likely: 'Takes goods and time. Their people stay, and the Elder can speak for us at the harbour.',
          after: [{ who: 'marlow', look: 'advisor', lines: ['Fill their orders, and mend what they show you. Then stand still while the harbour shouts.', 'After that one simply asks. I am told that it gets easier.'], plain: 'They come at trust 4, once 3 raids have been held off. Tap their rock on Scan to see how far you are.' }],
        },
        {
          text: 'How would we push them?', likely: 'Takes engines and ember. Their people leave in their ships, and nobody speaks for us at the harbour.',
          after: [
            { who: 'marlow', look: 'advisor', lines: ['Two engines, captain, and one fairly large thought.'], plain: 'Fly the rock up to theirs, tap it on Scan, and push. Everybody trusts us less for it.' },
            { who: 'marlow', look: 'advisor', only: { vex: 'stormed' }, lines: ['I ought to say one more thing. We have already pushed Vex.'], plain: 'Push the Elder too, and nobody is left to make the call with us. The harbour can then only be taken by force.' },
          ],
        },
      ],
    },
  ],
  mid: [
    { id: '6-engines', who: 'marlow', look: 'advisor', when: 'Day 8 or later', lines: ['You may build your own engines now, captain. 600 credits each, on the front rim, and they burn 1 ember a day.', 'With those you can fly the rock. You can also lean it on somebody. I shall leave that sentence there.'], replies: [{ text: 'I will be careful' }] },
    { id: '6-ships-vex', who: 'vex', only: { path: '5b', vex: 'asked' }, when: 'Day 60 or later, if contract 5a was skipped and there is no ship but Late Fee', lines: ['The court lends you a ship. Please open Fleet, and drag on what you need.', 'You have to sign for it. You also have to sign for the pen.'], replies: [{ text: 'Where do I sign?', likely: 'Brings a fighter.', effects: [{ ship: 'fighter' }] }] },
    { id: '6-ships-crew', who: 'crew', only: { path: '5b', vex: 'stormed' }, when: 'Day 60 or later, if contract 5a was skipped and there is no ship but Late Fee', lines: ['Nobody will lend us ships, so we asked the cook\'s sister. She has one. It is mostly a bakery.', 'Open Fleet, captain, and drag some guns on. Leave the oven in. The pilot insists.'], replies: [{ text: 'The oven can stay', likely: 'Brings a scout.', effects: [{ ship: 'scout' }] }] },
    { id: '6-raid', who: 'crew', when: 'The first harbour ships are seen', lines: ['Harbour ships, captain! They are shouting that they have come to set Odo free.', 'We can only hold them off. Nobody wants to hurt them. Half of them send us a card at new year.'], odo: 'I am free! Go home! Have you eaten? ...They cannot hear me. They look thin.', replies: [{ text: 'Hold them off, gently' }] },
    { id: '6-bare', who: 'crew', when: 'Ships are coming for us, no turret works, and no ship but Late Fee is at home', lines: ['Ships are coming, captain, and not one turret up here works. We counted twice. It did not take long.', 'If the command centre falls, the whole contract goes with it. A turret beside it would help us sleep.'], replies: [{ text: 'A turret, then' }] },
    { id: '6-hurt', who: 'crew', when: 'The first time our command centre is damaged', lines: ['That was the command centre, captain! It is still standing. One more hit and it is not, and then we have lost.', 'Tap it and repair it before anything else. The kettle can wait. We cannot believe we said that.'], replies: [{ text: 'Repair it now' }] },
    ...ELDER, ...GUNSHIP,
    { id: '6-soup', only: { heard: '3-soup' }, who: 'crew', when: 'Day 10 or later', lines: ['So it was Odo at the soup, all that time. We have held a meeting about it.', 'We would like it to go on, please.'], odo: 'I heard them vote. It was unanimous! I wept in the leeks.', replies: [{ text: 'So would I' }] },
    { id: '6-late', who: 'wren', when: 'Day 80 or later', lines: ['Everything is quite calm here, captain. Some of our ferries are late. It is only the ones that ask questions.', 'I have been one step behind for thirty-one years. You would be surprised how little anybody looks back.'], replies: [{ text: 'We are looking now' }] },
  ],
  won: [
    { who: 'elder', only: ASKED, lines: ['Two rocks, and one street down the middle. Somebody has already put a bench on it.', 'Our children have been over your fence eleven times. When you go to the harbour, we are coming with you.'] },
    { who: 'crew', only: PUSHED, lines: ['It is done, captain. The two rocks are one. You can walk right across.', 'Nobody has. There is a chair in the middle of their hall. They must have run out of room in the ships.'] },
  ],
  lost: {
    deadline: [{ who: 'marlow', look: 'advisor', lines: ['Day 110, captain, and we are all still shouting across a gap. That is one licence.', 'I only brought so many. I ought to have filled my pockets.'] }],
    command: [{ who: 'crew', lines: ['Command is down, captain. The harbour\'s people came in to free Odo, and he gave them soup.', 'They said that it was a very good trick. They took him home for it, and he walked back.'] }],
  },
};
