/** Contract 5: stop what no longer listens, find the orders, and decide what to do about Vex. What happens at the court is in court.ts. */
import type { TaleCall, TaleContract } from './types';

/** For whoever has no truce yet, however it came to that. */
const TRUCE: TaleCall = {
  id: '5-truce', who: 'vex', when: 'Day 2, only if there is no truce with Vex', lines: ['You and this court have agreed on very little. I should like a truce all the same.', 'Something of mine has stopped answering me. I do not mind telling you. ...I mind very much. I am telling you.'],
  odo: 'It is a trap. I have never heard Vex ask for anything. It is a very sad trap.',
  replies: [
    { text: 'Sign it', likely: 'Vex\'s own raids stop. If we break it, Vex\'s trust drops to 0 and every other rival takes away 1.', deed: 'truce', effects: [] },
    { text: 'Not yet', likely: 'Costs nothing. The offer stays on the table, and Vex stays beside it.', effects: [] },
  ],
};

/** Once it is stopped, whichever it was. Nobody knows yet what the orders mean. */
const ORDERS: readonly TaleCall[] = [
  {
    id: '5a-orders', who: 'crew', only: { path: '5a' }, when: 'The gunship is stopped',
    lines: ['Mirrel here, on the gunship. The crew are safe, and dreadfully embarrassed.', 'They had two sets of orders, with the same seal. They could not tell which was real, and obeyed neither.', 'It is the seal from the order against Odo. These came by way of the harbour.'],
    replies: [{ text: 'Bring them home' }],
  },
  {
    id: '5b-orders', who: 'crew', only: { path: '5b' }, when: 'Six buildings are flattened in one barrage',
    lines: ['Mirrel here, in what is left of the Annex. Nobody was in it but a machine, opening letters.', 'It had two sets of orders with the same seal. It could not tell them apart, and obeyed neither.', 'It is the seal from the order against Odo. These came by way of the harbour.'],
    replies: [{ text: 'Bring them home' }],
  },
  {
    id: '5-choose', who: 'odo', look: 'hiding', when: 'As soon as that is answered, and again each day for whoever said "Not yet"', lines: ['By way of the harbour! Of course! Everything goes by way of the harbour. That is what a harbour is.', 'It is Vex\'s seal, my friend. There it is again. Get your coat. We are going to take the door off.'],
    plain: 'Nobody has asked Vex about these orders yet.',
    replies: [
      { text: 'We ask Vex first', likely: 'Costs 120 credits in court fees, and 10 days of waiting. The truce holds.', effects: [{ credits: -120 }], deed: 'ask-vex', after: [{ who: 'odo', look: 'hiding', lines: ['Ask? You want to ask? ...Very well. But I am coming too. I shall stand behind you and breathe.'] }] },
      { text: 'We take the door off', likely: 'Ends any truce with Vex. We storm the court now, with what we have, and Vex will not be our friend again.', deed: 'storm-vex', after: [{ who: 'odo', look: 'hiding', lines: ['Good! Good. ...Why do I feel ill? It will be the beans.'] }] },
      { text: 'Not yet', likely: 'Costs nothing. The orders stay on the table, and Odo walks round it.', effects: [] },
    ],
  },
  {
    id: '5-appointment', who: 'vex', only: { vex: 'asked' }, when: 'The day after we asked', lines: ['You wish to ask this court a question. Nobody has done that before. There was no form. I have drawn one.', 'Ten days. Bring the orders. Wipe your feet.'],
    replies: [{ text: 'We will wipe our feet' }],
  },
  {
    id: '5-trouble', who: 'wren', only: { vex: 'asked' }, when: 'Five days after we asked', lines: ['I hear that you are going to court, captain. I should not trouble. It is a long way, and things get lost there.', 'You could give me whatever it is. I would see that it arrived.'],
    odo: 'You see how he worries about us? With everything he has to do.',
    replies: [{ text: 'We will carry it ourselves', after: [{ who: 'wren', lines: ['Of course. Of course. I only thought, as it is a long way, and there is a post. There is a perfectly good post.'] }] }, { text: 'How did you hear?', after: [{ who: 'wren', lines: ['One hears things, on a switchboard. By accident. Mostly by accident. It is a very old switchboard.'] }] }],
  },
  {
    id: '5-stormed', who: 'vex', only: { vex: 'stormed' }, when: 'Our ships or missiles are first seen at the courthouse', lines: ['You are attacking a court of law. I had a form ready for a question. I do not have one for this.', 'My clerks have gone home. I sent them early. I should have liked a warning, in writing.'],
    replies: [{ text: 'You did not warn Odo', after: [{ who: 'vex', lines: ['No. And I always do. In writing, with the date. Think about that, captain, when it is quieter.'] }] }, { text: 'Come out, Vex', after: [{ who: 'vex', lines: ['By the side entrance. With the plant. I have left the lamp on downstairs. It is always left on.'] }] }],
  },
];

const WON: TaleContract['won'] = [
  { who: 'vex', only: { vex: 'asked' }, lines: ['This court has found that the orders were forged. I have sent a copy of that to everybody in the belt.', 'I posted it at the harbour. Then I remembered who does the post. I am sending it again, by hand.'] },
  { who: 'crew', only: { vex: 'stormed' }, lines: ['We have the record, captain, and what was in the court\'s cash box. It is a good sum.', 'It is on the table. Everybody is walking round it.'] },
];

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
