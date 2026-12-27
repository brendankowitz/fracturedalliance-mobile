/**
 * The nine contracts. Calls 1 and 2 are the ones the game began with. The rest of 2 is about its turrets.
 *
 * `opening` calls come one after another on the first days, `mid` calls when their `when` note comes true.
 * The clue and false-trail calls of the current truth, in truths.ts, are heard as well.
 */
import type { Call, Reply, Talk } from './types';

export type StoryContractId = '1' | '2' | '3a' | '3b' | '4' | '5a' | '5b' | '6' | '7';
export interface ContractStory {
  readonly id: StoryContractId;
  readonly name: string;
  /** On the card, in one glance. The goal, then the catch. */
  readonly brief: readonly string[];
  readonly opening: readonly Call[];
  readonly mid: readonly Call[];
  readonly won: Talk;
  /** The same where it was won by force, if it could be won by asking. */
  readonly forced?: Talk;
  readonly lost: { readonly deadline: Talk; readonly command: Talk };
  /** Where two are at war over us: what each says when we have broken their command, and when they have broken ours. */
  readonly war?: { readonly beaten: Readonly<Record<'hollum' | 'grund', Talk>>; readonly beatUs: Readonly<Record<'hollum' | 'grund', Talk>> };
}

/** One reply, no cost. */
const REPLY = {
  noted: [{ text: 'Noted' }], onIt: [{ text: 'On it' }], understood: [{ text: 'Understood' }],
} as const satisfies Record<string, readonly Reply[]>;

export const CONTRACT_STORY: Readonly<Record<StoryContractId, ContractStory>> = {
  '1': {
    id: '1', name: 'First rock',
    brief: ['Ship 240 crates by day 100.', 'Mines alone will not get you there. People will, and people need air.'],
    opening: [
      { id: 'hello', who: 'marlow', when: 'At the start', lines: ['Lovely flying, captain! That rock is yours now. Well, ours.', 'Helion wants 240 crates by day 100. Dig a bit, sell a bit. Let\'s get this mining operation back online.'], replies: [{ text: 'Will do' }] },
    ],
    mid: [
      { id: 'hauler', who: 'marlow', when: 'The first hauler lands', lines: ['There is your hauler. Open Trade and hold an ore to load it.', 'It leaves in five days, full or not. New people arrive on it too, if you have room for them.'], replies: [{ text: 'Loading' }] },
      { id: 'grow', who: 'marlow', when: 'Day 24 or later, with 4 people or fewer', lines: ['Four people can only run two mines, captain, and two mines will not fill 240 crates.', 'Put up a habitat somewhere quiet and more will come. They do like to breathe, so mind the air and water.'], replies: REPLY.understood },
      { id: 'picture', who: 'marlow', when: 'Day 72 or later, after the red ship has gone', lines: ['Did somebody just take your picture? How lovely.', 'I should not worry. If you dig up anything with writing on it, just pop it in the furnace.'], replies: [{ text: 'Who was that?' }] },
    ],
    won: { who: 'marlow', lines: ['240 crates! Head office has rung a bell. I did not know we had a bell.', 'Did your miners find anything? No? You paused, captain.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 100, and we are a little short. That is one licence, I am afraid.', 'Same rock, fresh seams. Everybody\'s first one is a practice.'] },
      command: { who: 'marlow', lines: ['Your command building seems to be a hole. Holes do not count as buildings. I checked.'] },
    },
  },

  '2': {
    id: '2', name: 'Company',
    brief: ['Ship 240 crates by day 120.', 'Magistrate Vex has complained about your existence, and will visit three times.'],
    opening: [
      { id: 'notice', who: 'vex', when: 'At the start', lines: ['This is Magistrate Vex. Your existence has come to the attention of this court.', 'It was not applied for. There will be three hearings. Prepare for justice.'], replies: REPLY.noted },
      { id: 'guard', who: 'marlow', when: 'Day 2 or later', lines: ['Ignore the crab. But do build two or three pop guns before day 22. They reach the whole sky, so put them anywhere.', 'Head office still wants 240 crates by day 120. Your scout, Late Fee, will help when it can.'], replies: REPLY.onIt },
    ],
    mid: [
      { id: 'plans', who: 'marlow', when: 'Day 14 or later, when a pop gun stands and there are no plans for the twin turret', lines: ['Head office will sell you the plans for a twin turret, captain. It has two barrels, so it is twice as loud.', 'You pay once, and they come with the next hauler, in a tube. So order before you need them. Or dig another mine. Mines are also loud.'], replies: [{ text: 'Let me count' }] },
      { id: 'first', who: 'vex', when: 'The first raid is over', lines: ['The first hearing is closed. The court found your buildings flammable.', 'Two more to come. Bring witnesses.'], replies: [{ text: 'See you there' }] },
      { id: 'second', who: 'vex', when: 'The second raid is over', lines: ['You are still there. That is contempt.', 'The last hearing will be attended by everyone I have.'], replies: [{ text: 'We will be here' }] },
    ],
    won: { who: 'vex', lines: ['The hearings are over. The court finds that you exist. You may continue to.', 'I am keeping the photograph.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Out of time, captain. That is one licence.', 'I told head office there was a crab. They asked me to put it in writing. I put "crab".'] },
      command: { who: 'vex', lines: ['Your command building has been found guilty, and also everywhere.', 'You may apply again. The seams will have moved. I will not have.'] },
    },
  },

  '3a': {
    id: '3a', name: 'Unclaimed',
    brief: ['Settle a rock with nightglass, and ship 20 crates of it by day 130.', 'Odo\'s scouts are looking too.'],
    opening: [
      { id: '3a-hello', who: 'marlow', when: 'At the start', lines: ['Somebody at head office has seen a nightglass vase, captain, and now they all want one.', 'Find a rock that has some, settle it, and ship 20 crates by day 130.'], replies: [{ text: 'Where do I look?' }] },
      { id: '3a-scout', who: 'marlow', when: 'As soon as the first call is answered', lines: ['Open Scan, and drag from Anvil to anywhere dark. Late Fee will go and have a look.', 'It is a very brave ship. It has to be. Have you seen it?'], replies: [{ text: 'Sending it out' }] },
    ],
    mid: [
      {
        id: '3a-wave', who: 'odo', when: 'Day 16 or later, when his scout first passes ours', lines: ['My friend! That was me, waving. We are looking for the same rock. How funny.', 'I have a map, you have a map. For 40 credits, we both have a better map.'],
        replies: [
          { text: 'Share maps', likely: 'Costs 40 credits. 2 rocks light up, and Odo trusts us more.', effects: [{ credits: -40 }, { scan: 2 }, { trust: { who: 'hollum', n: 1 } }] },
          { text: 'Just wave back', likely: 'Costs nothing. He waves again. This may go on for some time.', effects: [] },
        ],
      },
      { id: '3a-found', who: 'crew', when: 'Nightglass is first seen on the map', lines: ['Found it, captain. Violet, all along one side. It is very pretty and there is no air.', 'Send settlers over. They will want housing, air, water and power, same as here.'], replies: REPLY.onIt },
      { id: '3a-settled', who: 'crew', when: 'The second rock is settled', lines: ['We are down! There is not much here. Somebody has already named the big stone Steve.', 'If there is no ice, send a freighter with water. Raiders do like a freighter, so watch it.'], replies: [{ text: 'Say hello to Steve' }] },
      {
        id: '3a-offer', who: 'odo', when: 'The first nightglass is in store', lines: ['Nightglass! I am so happy for you. I am so happy I could be sick.', 'Sell me 4 crates before the hauler comes. 160 credits. Nobody needs to count them.'],
        replies: [
          { text: 'Sell him 4', likely: 'Costs 4 nightglass, which will not count towards the goal. Brings 160 credits.', effects: [{ crates: { ore: 'nightglass', n: -4 } }, { credits: 160 }] },
          { text: 'These are for the goal', likely: 'Odo sulks. Costs nothing but the sulking.', effects: [] },
        ],
      },
      { id: '3a-late', who: 'marlow', when: 'Day 95 or later, with fewer than 10 nightglass shipped', lines: ['No hurry, captain! Well, some hurry. Day 130 is closer than it looks from there.', 'The hauler comes every 12 days, so do count haulers, not days.'], replies: REPLY.understood },
    ],
    won: { who: 'marlow', lines: ['20 crates of nightglass! Head office has its vase.', 'They have put it in a cupboard, for safety. You did beautifully, captain.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 130, captain, and no vase. That is one licence.', 'Odo found some. He has sent us a photograph of him holding it. He is waving.'] },
      command: { who: 'crew', lines: ['Command is gone, captain. We are all on the other rock, sitting on Steve.'] },
    },
  },

  '3b': {
    id: '3b', name: 'The long haul',
    brief: ['Fill three special orders before they run out.', 'Every buyer wants a different ore, and the losers remember.'],
    opening: [
      { id: '3b-hello', who: 'marlow', when: 'At the start', lines: ['You have customers, captain! Real ones, with names and tempers.', 'Fill three orders before they run out. They pay better than the hauler, most days. The hauler never shouts.'], replies: [{ text: 'Show me the orders' }] },
      { id: '3b-how', who: 'marlow', when: 'The first order arrives', lines: ['Each order wants so many crates of one ore by a certain day. Crates you give one buyer, no other buyer gets.', 'I find it helps to decide early who you are going to upset.'], replies: REPLY.understood },
    ],
    mid: [
      {
        id: '3b-odo', who: 'odo', when: 'Odo\'s order has 10 days left', lines: ['How is my order? I am not nervous. I am only calling every hour.', 'If it helps, I can send a man with 60 credits. If it helps you, I mean. Say it helps.'],
        replies: [
          { text: 'It is on its way, Odo', likely: 'Costs nothing. He calls again in an hour.', effects: [] },
          { text: 'It helps', likely: 'Brings 60 credits. Costs 1 trust with Odo, who hoped you would say no. If that leaves him at 0, he comes for us.', effects: [{ credits: 60 }, { trust: { who: 'hollum', n: -1 } }] },
        ],
      },
      { id: '3b-one', who: 'marlow', when: 'The first order is filled', lines: ['One down! They have written a thank-you note. It is mostly about the packing.', 'Two more, captain. Watch the days left on each. They do not wait for the hauler, and nor should you.'], replies: REPLY.noted },
      { id: '3b-elder', who: 'elder', when: 'The Elder\'s order is open and another buyer\'s was filled first', lines: ['You filled another order before ours. We saw it go by.', 'We are not in a hurry. But we did see it go by.'], replies: [{ text: 'Yours is next' }] },
      { id: '3b-last', who: 'crew', when: 'Two orders are filled', lines: ['One order left. We have lined the crates up by the door, with bows on.', 'The bows were the cook\'s idea. So was the singing.'], replies: [{ text: 'Keep the bows' }] },
    ],
    won: { who: 'marlow', lines: ['Three orders, three happy customers! Well. Three customers.', 'You have a talent for this. Do be careful. Head office promotes people for less.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['The orders have run out, captain, and so have the buyers. That is one licence.', 'Vex has sent back an empty box, to make a point. It is quite a good box.'] },
      command: { who: 'odo', lines: ['Your command is rubble, and my order was in it! I am heartbroken for us both. Mostly for the order.'] },
    },
  },

  '4': {
    id: '4', name: 'The Magistrate',
    brief: ['Ship 320 crates by day 140.', 'Vex will send a demand every 12 days, and each is worse than the last.'],
    opening: [
      { id: '4-hello', who: 'marlow', when: 'At the start', lines: ['The crab would like to talk, captain. At you, mostly. You will find it all under Comms.', '320 crates by day 140, please. Try not to agree to anything over 40 credits before lunch.'], replies: REPLY.noted },
      {
        id: '4-truce', who: 'vex', when: 'Day 5 or later, only if Vex\'s trust is below 3', lines: ['The court offers a truce, captain. It is a very long document. It begins with a definition of "long".', 'I need trust of 3 to sign it. You have not got that. Meet my demands, and you might.'],
        replies: [{ text: 'What do you want?', likely: 'A demand comes every 12 days. Each one met makes Vex trust us more.', effects: [] }, { text: 'Is there a short version?', likely: 'Costs nothing. That was the short version.', effects: [] }],
      },
      { id: '4-orders', who: 'marlow', when: 'Day 8 or later, only if contract 3b was skipped', lines: ['One more thing. Your neighbours may send you orders: so many crates, by such a day, for a good price.', 'Fill one and they will trust you more. Miss one and they will talk about you at dinner.'], replies: REPLY.understood },
      { id: '4-freight', who: 'marlow', when: 'Day 62, only if contract 3a was skipped', lines: ['Head office is lending you a freighter, and a small second rock to send it to.', 'It carries ore, water or air between the two. Raiders are very fond of it, so do keep an eye out.'], replies: REPLY.understood },
    ],
    mid: [
      { id: '4-alarm', who: 'crew', when: 'The first ships that Vex sends are seen', lines: ['Vex is sending ships, captain. When they get here, tap Alert. The turrets fire twice as fast, and we all get to shout.', 'And do answer Vex, under Comms. A demand that nobody meets comes back with ships.'], replies: [{ text: 'Alert, then Comms' }] },
      { id: '4-why', who: 'marlow', when: 'After the second demand', lines: ['You can refuse the crab, and be raided. You can pay the crab twice in a row, and be raided for looking rich.', 'I have a chart of which is cheaper. It is on fire. I should build a turret.'], replies: REPLY.onIt },
      {
        id: '4-sign', who: 'vex', when: 'Vex\'s trust reaches 3', lines: ['You have behaved so well that I had to check it was you. Here is the truce.', 'I will not attack without a warning. If you attack me, everyone will hear of it. In writing.'],
        replies: [
          { text: 'Sign it', likely: 'The raids stop. If we break it, Vex\'s trust drops to 0 and every other rival takes away 1.', deed: 'truce', effects: [] },
          { text: 'Not yet', likely: 'Costs nothing. The offer stays on the table, under a paperweight.', effects: [] },
        ],
      },
      {
        id: '4-deal', who: 'vex', when: 'The truce is signed', lines: ['The court will buy greyline from you with every hauler. It will pay more than the market does.', 'There is paperwork. I mention it as a benefit.'],
        replies: [
          { text: 'Make it a standing deal', likely: 'A few greyline every hauler, for a better price. Keep it and trust grows. Miss it and trust falls.', deed: 'deal', effects: [] },
          { text: 'No deals', likely: 'Costs nothing. Vex files the refusal, happily.', effects: [] },
        ],
      },
      {
        id: '4-odo', who: 'odo', when: 'Day 65 or later', lines: ['I hear the crab is squeezing you. I know somebody in the office who loses things. Folders. Whole folders.', '80 credits, my friend, and tomorrow the court is very confused.'],
        replies: [
          { text: 'Lose my folder', likely: 'Costs 80 credits, and 1 trust with Vex, who notices. Brings back 20 greyline in fines, if there is room for it all.', effects: [{ credits: -80 }, { trust: { who: 'kryll', n: -1 } }, { crates: { ore: 'greyline', n: 20 } }] },
          { text: 'Leave my folder alone', likely: 'Costs nothing. Odo respects a clean folder.', effects: [] },
        ],
      },
      { id: '4-agent', who: 'odo', when: 'Day 80 or later', lines: ['A tip, for free. You can hire one agent and send them to look, to meddle or to frame somebody.', 'If they are caught, it costs you 2 trust. So hire a short one.'], replies: REPLY.noted },
      { id: '4-elder', who: 'elder', when: 'Vex has raided twice', lines: ['Vex shouts at you. Vex shouted at us for eleven years.', 'Then one day, nothing. We miss it a little. Do not say so.'], replies: [{ text: 'I will not say a word' }] },
    ],
    won: { who: 'vex', lines: ['320 crates, on time, under my nose. The court has nothing to say.', 'It has said that in writing, at some length.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 140, captain, and the crates are mostly at the courthouse. That is one licence.', 'It is hard to say no to somebody with that many forms.'] },
      command: { who: 'vex', lines: ['Your command building has been closed by the court. And by the ships. It was mainly the ships.'] },
    },
  },

  '5a': {
    id: '5a', name: 'Dry dock',
    brief: ['Destroy the gunship Contempt of Court by day 150.', 'It hunts your haulers until you do.'],
    opening: [
      { id: '5a-hello', who: 'marlow', when: 'At the start', lines: ['There is a very large gunship eating our haulers, captain. It is called Contempt of Court.', 'Head office would like it to stop by day 150. Head office would like it to stop existing.'], replies: [{ text: 'With what?' }] },
      { id: '5a-dock', who: 'marlow', when: 'As soon as the first call is answered', lines: ['With a fleet! Open Fleet, pick a hull, and drag parts onto it. A fighter takes two, a bastion takes four.', 'Up to six ships can fight at once. Late Fee has asked to go first. It always asks.'], replies: REPLY.onIt },
      { id: '5a-truce', who: 'vex', when: 'Day 3 or later, only if there is a truce with Vex', lines: ['You will say that we have a truce. We do. The Contempt of Court does not recognise it.', 'It does not recognise me. I built a ship to answer to nobody, and it was listening.'], replies: [{ text: 'So I may shoot it?', likely: 'Yes. Fighting this ship does not break the truce.', effects: [] }] },
    ],
    mid: [
      { id: '5a-hit', who: 'crew', when: 'The gunship first attacks a hauler', lines: ['It went for the hauler, captain. It came out of the dark side, very slowly, with all its lamps on.', 'It knows we can see it. That is the horrible part.'], replies: [{ text: 'We will get it' }] },
      {
        id: '5a-odo', who: 'odo', when: 'Day 45 or later', lines: ['I know where that ship sleeps, my friend. I sold it the curtains.', 'For 100 credits I will throw in one fighter. It has had an accident, but not its fault.'],
        replies: [
          { text: 'Buy the fighter', likely: 'Costs 100 credits. Brings a fighter.', effects: [{ credits: -100 }, { ship: 'fighter' }] },
          { text: 'We build our own', likely: 'Costs nothing. Odo says the offer still stands. So does the fighter, mostly.', effects: [] },
        ],
      },
      { id: '5a-racks', who: 'crew', when: 'Our fleet reaches four ships', lines: ['Four ships! It is starting to look like we mean it.', 'The missile racks run dry very quickly, so shout when. And shout early. Dave is a bit deaf.'], replies: [{ text: 'I will shout for Dave' }] },
      { id: '5a-half', who: 'vex', when: 'The gunship first leaves a battle damaged', lines: ['You have dented it. Nobody has dented it before. It has gone home to look at itself.', 'I should be furious. I find that I am whistling. Please do not record it.'], replies: REPLY.noted },
    ],
    won: { who: 'vex', lines: ['The Contempt of Court is destroyed. I had to sign for the pieces.', 'It was the only ship I ever named. I shall name the next one something quieter.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 150, and it is still out there. The haulers have stopped coming. That is one licence.', 'It still circles the landing pad every evening. I think it misses them.'] },
      command: { who: 'crew', lines: ['It came for command in the end. We got everyone out. It waited until we had, I will give it that.'] },
    },
  },

  '5b': {
    id: '5b', name: 'Answering fire',
    brief: ['Flatten six buildings in one barrage by day 150.', 'They have silos too.'],
    opening: [
      { id: '5b-hello', who: 'marlow', when: 'At the start', lines: ['The Chelk have built something called the Annex, captain. It is a rock full of missiles and shelving.', 'Flatten six of its buildings in one barrage by day 150. Head office says five is just rude.'], replies: [{ text: 'And if they fire back?' }] },
      { id: '5b-silo', who: 'marlow', when: 'As soon as the first call is answered', lines: ['Then you will see it coming, with a ring wherever it lands. Turrets shoot missiles down, bless them.', 'Build silos, and fill them. Then draw a line across their rock: short hits hard, long hits wide.'], replies: REPLY.onIt },
      { id: '5b-truce', who: 'vex', when: 'Day 3 or later, only if there is a truce with Vex', lines: ['The Annex will be firing on you. It runs on a timetable, and the timetable is older than the truce.', 'I have asked it to stop. It has given me a number. I am ninth.'], replies: [{ text: 'So I may fire back?', likely: 'Yes. Firing on the Annex does not break the truce.', effects: [] }] },
    ],
    mid: [
      { id: '5b-catcher', who: 'crew', when: 'Day 9 or later, when there are no plans for the catcher', lines: ['The Annex will send us something, captain, and it will not be a hauler. It will be too pointy.', 'A missile catcher would help. Its plans come with a hauler, so now is good. It takes no interest in ships. We know people like that.'], replies: REPLY.noted },
      { id: '5b-first', who: 'crew', when: 'Their first missiles land', lines: ['That was them. They were aiming for the canteen. It was fish day, so opinion is divided.', 'A shield takes three hits before it needs a rest. We would like one over the bunks.'], replies: REPLY.onIt },
      { id: '5b-decoy', who: 'crew', when: 'Our first barrage is mostly shot down', lines: ['Their turrets got nearly all of it. Send decoys in the next one. Turrets shoot at those instead.', 'They do no damage at all. We have named them after our brothers-in-law.'], replies: [{ text: 'Send them all' }] },
      {
        id: '5b-elder', who: 'elder', when: 'Day 60 or later', lines: ['There is a library under their rock. It is ours. It was ours.', 'Do not use burners. Fire does not read.'],
        replies: [
          { text: 'I will help you move it', likely: 'Costs 80 credits. The Elder trusts us more.', effects: [{ credits: -80 }, { trust: { who: 'grund', n: 1 } }] },
          { text: 'I cannot promise that', likely: 'Costs 1 trust with the Elder.', effects: [{ trust: { who: 'grund', n: -1 } }] },
        ],
      },
      { id: '5b-close', who: 'marlow', when: 'A barrage flattens four or five buildings', lines: ['So close! Head office watched it with popcorn.', 'It must be six in one go, captain. Any that are smoking are halfway there, so do not let them tidy up.'], replies: REPLY.understood },
    ],
    won: { who: 'vex', lines: ['Six buildings, in one barrage. One of them was the building where we keep complaints.', 'I should like to complain. You see the difficulty.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 150, and the Annex is still standing. That is one licence.', 'They have added another shelf.'] },
      command: { who: 'crew', lines: ['Command took a direct hit. Everyone was at lunch. For once, thank heaven for fish day.'] },
    },
  },

  '6': {
    id: '6', name: 'Crossfire',
    brief: ['By day 150, break one side\'s command, or reach trust 4 with both and make peace.', 'Whoever you refuse will be waiting at Tribunal.'],
    opening: [
      { id: '6-elder', who: 'elder', when: 'At the start', lines: ['The Hollum ran the only way out that night. There was a price on it. Few of ours could pay.', 'We have been patient for thirty-one years. That was enough. Stand with us.'], replies: [{ text: 'I have another call, hold on' }] },
      { id: '6-odo', who: 'odo', when: 'As soon as the Elder\'s call is answered', lines: ['Is that stone on the other line? Do not listen! The Grund had engine four on their land. Their land!', 'We ran a ferry office. Ferries cost money! We did not break the sky. Stand with me, my friend.'], replies: [{ text: 'Both of you, hold on' }] },
      {
        id: '6-choose', who: 'marlow', when: 'As soon as Odo\'s call is answered', lines: ['Both lines are flashing, captain. It is rather festive.', 'Pick one, and break the other\'s command by day 150. Or make them like you, both of them, if you can stand it.'],
        replies: [
          { text: 'Stand with the Elder', likely: 'Costs 1 trust with Odo. The Elder lends us what we have not used yet. Odo will be against us at Tribunal.', deed: 'side-elder', effects: [{ trust: { who: 'hollum', n: -1 } }] },
          { text: 'Stand with Odo', likely: 'Costs 1 trust with the Elder, whose rock is hard to take with ships. Odo lends us what we lack. The Elder will be against us at Tribunal.', deed: 'side-odo', effects: [{ trust: { who: 'grund', n: -1 } }] },
          { text: 'Neither. Make peace', likely: 'The hard way. It needs trust 4 with both by day 150, and what we give to one costs trust with the other.', deed: 'side-nobody', effects: [] },
        ],
      },
    ],
    mid: [
      { id: '6-engines', who: 'marlow', when: 'Day 8 or later', lines: ['You may build your own engines now, captain. 600 credits each, on the front rim, and they burn 1 ember a day.', 'With those you can fly the rock. You can also fly it into somebody. I did not say that.'], replies: [{ text: 'You did not say that' }] },
      { id: '6-ships-elder', who: 'elder', when: 'Sided with the Elder, and contract 5a was skipped', lines: ['Here are ships. They are slow, and made of stone. Do not be late, because they will be.', 'Open Fleet. Drag on what you need.'], replies: [{ text: 'Thank you' }] },
      { id: '6-ships-odo', who: 'odo', when: 'Sided with Odo, and contract 5a was skipped', lines: ['I lend you ships! My best ships. Open Fleet, drag on some guns, do not ask about the stains.', 'They are only a loan. The ships. The stains you can keep.'], replies: [{ text: 'I am not asking' }] },
      { id: '6-missiles-elder', who: 'elder', when: 'Sided with the Elder, and contract 5b was skipped', lines: ['Here is a silo, and what goes in it. We do not like it. We have not thrown it away.', 'Draw the line short to hit hard. Draw it long to hit wide. Then stop.'], replies: [{ text: 'We will be careful' }] },
      { id: '6-missiles-odo', who: 'odo', when: 'Sided with Odo, and contract 5b was skipped', lines: ['A silo, full of missiles, for you! Draw a line on their rock. Short hits hard, long hits wide.', 'They fell off a ship. Not onto anything. This time.'], replies: [{ text: 'Very comforting' }] },
      { id: '6-ships-crew', who: 'crew', when: 'Stood with neither side, and contract 5a was skipped', lines: ['Nobody will lend us ships, so we asked the cook\'s sister. She has two. One is mostly a bakery.', 'Open Fleet, captain, and drag some guns on. Leave the ovens in. The pilots insist.'], replies: [{ text: 'The ovens can stay' }] },
      { id: '6-missiles-crew', who: 'crew', when: 'Stood with neither side, and contract 5b was skipped', lines: ['We found an old silo under the laundry. It is full, and it has been very well ironed round.', 'Draw a line on their rock. Short hits hard, long hits wide. Or do not. We are trying to make friends.'], replies: [{ text: 'Only if we have to' }] },
      {
        id: '6-supper', who: 'crew', when: 'Trying for peace, day 50 or later', lines: ['We had an idea. We ask them both to supper, and do not tell either about the other.', 'The cook says it has to be dumplings. The cook says nobody has ever started a war during dumplings.'],
        replies: [
          { text: 'Send the invitations', likely: 'Costs 120 credits. That covers the plates they will throw. Odo and the Elder both trust us more.', effects: [{ credits: -120 }, { trust: { who: 'hollum', n: 1 } }, { trust: { who: 'grund', n: 1 } }] },
          { text: 'Not while they are armed', likely: 'Costs nothing. The crew eat all the dumplings.', effects: [] },
        ],
      },
      { id: '6-bare', who: 'crew', when: 'Ships are coming for us, no turret works, and no ship but Late Fee is at home', lines: ['Ships are coming, captain, and not one turret up here works. We counted twice. It did not take long.', 'If the command centre falls, the whole contract goes with it. A turret beside it would help us sleep.'], replies: [{ text: 'A turret, then' }] },
      { id: '6-hurt', who: 'crew', when: 'The first time our command centre is damaged', lines: ['That was the command centre, captain! It is still standing. One more hit and it is not, and then we have lost.', 'Tap it and repair it before anything else. The kettle can wait. We cannot believe we said that.'], replies: [{ text: 'Repair it now' }] },
      { id: '6-half', who: 'vex', when: 'Day 75 or later', lines: ['They have both asked this court to rule on Concord. I have told them that it is out of session.', 'It is not out of session. I am sitting in it. It is very quiet in here, captain.'], replies: [{ text: 'What are you not saying?' }] },
      { id: '6-near', who: 'odo', when: 'Trust is 4 with Odo and 3 with the Elder', lines: ['The stone sent me a pebble today. In a box. What does it mean? Is it a threat?', 'It is quite a nice pebble. I have put it by the bed.'], replies: [{ text: 'It means hello, Odo' }] },
    ],
    won: { who: 'crew', lines: ['It is over, captain. The guns have stopped. We found another plate, and it is a bad one.', 'That makes six. We think it is time to lay them all out on the table.'] },
    lost: {
      deadline: { who: 'marlow', lines: ['Day 150, and they are still at it. That is one licence, captain.', 'They have both sent me the same angry letter. I wonder if they know.'] },
      command: { who: 'elder', lines: ['Your command is down. You stood in the middle. The middle is where it lands.'] },
    },
    war: {
      beaten: {
        hollum: { who: 'odo', lines: ['That was my office, my friend. It was also my house. It had the good chair in it.', 'I am not shouting. When Odo does not shout, you should worry.'] },
        grund: { who: 'elder', lines: ['It is quiet here. We know how that goes. We have had thirty-one years of it.', 'Take what your miners found, and go. We will not wave.'] },
      },
      beatUs: {
        hollum: { who: 'odo', lines: ['Your command is down, my friend. You picked the stone, and I picked ships.', 'I am sorry about the roof. I am a little proud of the aim.'] },
        grund: { who: 'elder', lines: ['Your command is down. You chose, and so did we. We did not enjoy it.'] },
      },
    },
  },

  '7': {
    id: '7', name: 'Tribunal',
    brief: ['Reach the courthouse by day 120. Then choose how this ends, and live through it.', 'Friends will come to help. Anyone you have crossed will come to stop you.'],
    opening: [
      { id: '7-hello', who: 'marlow', when: 'At the start', lines: ['That is Tribunal ahead, captain. The biggest piece there is.', 'You have until day 120 to reach the courthouse. About that writing. Burn it, please.'], replies: [{ text: 'You always say that' }] },
      { id: '7-vex', who: 'vex', when: 'As soon as the first call is answered', lines: ['You are approaching a court of law with an asteroid.', 'I have to ask you to turn round. I have to. I do not have to sound as if I mean it.'], replies: [{ text: 'We are coming in, Vex' }] },
    ],
    mid: [
      { id: '7-friend-elder', who: 'elder', when: 'The first battle, only if we did not stand against the Elder in contract 6 and their trust is 3 or more', lines: ['We are here. We brought everyone. Some of us brought chairs.'], replies: [{ text: 'It is good to see you' }] },
      { id: '7-friend-odo', who: 'odo', when: 'The first battle, only if we did not stand against Odo in contract 6 and his trust is 3 or more', lines: ['Look up, my friend! Those are mine, and so is the bill, and I have torn it up.', 'I kept one half. But I have torn it.'], replies: [{ text: 'Thank you, Odo' }] },
      { id: '7-enemy-elder', who: 'elder', when: 'The first battle, only if we stood against the Elder in contract 6 or their trust is 0', lines: ['We remember all of it. We are standing in the road.'], replies: [{ text: 'Then I will go through' }] },
      { id: '7-enemy-odo', who: 'odo', when: 'The first battle, only if we stood against Odo in contract 6 or his trust is 0', lines: ['I am here to stop you, my friend. Nobody hired me. I came for nothing. Do you know how angry that is?'], replies: [{ text: 'I am sorry, Odo' }] },
      { id: '7-friend-vex', who: 'vex', when: 'The first battle, only if Vex\'s trust is 3 or more', lines: ['Some of my ships will fly beside you. If anybody asks, you are under arrest.', 'You are being arrested in the direction of the door.'], replies: [{ text: 'I will come quietly' }] },
      { id: '7-enemy-vex', who: 'vex', when: 'The first battle, only if Vex\'s trust is 0', lines: ['I have brought every ship I have, and your folder. The folder needed its own ship.'], replies: [{ text: 'I hope it can shoot' }] },
      { id: '7-crew', who: 'crew', when: 'Day 30 or later', lines: ['You can see the old street plan from up here. That was the station. That was a park.', 'Half of us are from down there, you know. We never said. You never asked, and that was kind.'], replies: [{ text: 'Which street was yours?' }] },
      { id: '7-helion', who: 'helion', when: 'Day 45 or later', lines: ['Helion reminds you that anything found on company time belongs to the company.', 'This includes rocks, ore, writing, and any feelings about the writing.'], replies: [{ text: 'My feelings are my own' }] },
      { id: '7-late', who: 'marlow', when: 'Day 90 or later, before the courthouse is reached', lines: ['Day 120 is not far off, captain. I could tell head office that you got lost.', 'I would be quite happy to. I would be rather relieved. No? No. On you go, then.'], replies: [{ text: 'On I go' }] },
      { id: '7-steps', who: 'crew', when: 'The courthouse is reached', lines: ['We are at the steps, captain. The door is open. There is a light on downstairs.', 'Vex has put out a chair for you. It has been here a while. It is dusty.'], replies: [{ text: 'I will go down alone' }] },
    ],
    won: { who: 'crew', lines: ['That is that, then. All of it. We thought it would feel bigger.', 'Nobody wants to go to bed. The cook is making pancakes.'] },
    lost: {
      deadline: { who: 'vex', lines: ['It is day 120. The court is closed, and I have locked the door.', 'I left the chair out. You may try again. I would... not object.'] },
      command: { who: 'marlow', lines: ['Captain? Captain. Oh, thank goodness. Never mind the building.', 'It is one licence. I had already started writing something nice about you.'] },
    },
  },
};

/** Where the road divides: what is said before the choice, and one line under each path. */
export const FORKS: Readonly<Record<'3' | '5', { readonly talk: Talk; readonly paths: readonly { readonly to: StoryContractId; readonly line: string }[] }>> = {
  '3': {
    talk: { who: 'marlow', lines: ['Two jobs on my desk, captain, and I can only send you to one.', 'One has nobody in it. One has everybody.'] },
    paths: [
      { to: '3a', line: 'Unclaimed. Explore the dark, and settle a second rock.' },
      { to: '3b', line: 'The long haul. Three buyers, three kinds of ore, and a lot of shouting.' },
    ],
  },
  '5': {
    talk: { who: 'marlow', lines: ['Vex\'s people are shooting at us from two directions. Do pick one.', 'Would you rather have ships, or missiles? I am asking as a friend, with a form.'] },
    paths: [
      { to: '5a', line: 'Dry dock. Build a fleet, and hunt one terrible ship.' },
      { to: '5b', line: 'Answering fire. Build silos, and draw a line across somebody\'s day.' },
    ],
  },
};
