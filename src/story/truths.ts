/**
 * The six truths. How a careful player solves one:
 *
 * 1. Plates 5 and 6 clear four of the five wrong suspects. Two are left: the right one, and the false trail.
 * 2. Both have an odd habit of speech. The right one's habit (`tell.phrase`) is heard again, word for word,
 *    on plate 5 or plate 6 or both, from a voice nobody names. The false trail's never is.
 *
 * In the calls a habit belongs to the culprit's own voice, and the false trail never says it. Your parent cannot call,
 * so in `family` others quote them.
 *
 * The false trail looks worse on those plates than the right one does, so a player who goes by looks is fooled.
 * What it really meant is `falseTrail.innocent`, which is for whoever reads this file: the player hears it in
 * plate 7 or in `reveal`.
 *
 * So nothing in people.ts, finds.ts or contracts.ts may use a tell's phrase, or a player would be told a lie.
 * "Lovely" is the exception: Marlow says it in every charter, and it counts only when plate 5 or 6 says it too.
 */
import type { Call, Reply, Talk, TruthId } from './types';

export type TribunalEffect =
  | 'helion-codes' | 'kryll-stand-down' | 'hollum-for-hire' | 'grund-beside-you' | 'rivals-unite' | 'kryll-let-you-through';

export interface Truth {
  readonly id: TruthId;
  readonly name: string;
  /** Who is named when this is the accusation. */
  readonly suspect: string;
  /** What naming them means, in one line. */
  readonly claim: string;
  readonly tell: { readonly phrase: string; readonly calls: readonly Call[] };
  readonly falseTrail: { readonly suspect: TruthId; readonly phrase: string; readonly calls: readonly Call[]; readonly innocent: string };
  /** Shown by the effect `plateHint`, one at a time. They describe the night, and never settle anything. After the fourth, it gives 40 credits instead. */
  readonly hints: readonly [string, string, string, string];
  /** The confession, heard after plate 7 or when the player names the right one. */
  readonly reveal: readonly Talk[];
  /** `replies` is there only when the help has to be paid for. Without it, the help just comes. */
  readonly tribunal: { readonly effect: TribunalEffect; readonly note: string; readonly call: Talk; readonly replies?: readonly Reply[] };
}

export const TRUTHS: readonly Truth[] = [
  {
    id: 'engineer', name: 'The engineer', suspect: 'Marlow',
    claim: 'Marlow rang to ask if they might stop the engines. Nobody answered, so they left the handle alone, and were paid to keep quiet.',
    tell: {
      phrase: 'lovely',
      calls: [
        { id: 'engineer-tell-1', who: 'marlow', when: 'Contract 3, day 30 or later', lines: ['One of your pumps is running rough, captain. Third from the left. I can hear it from here.', 'There. Now it is even. Lovely. Even is all one ever wants from a machine.'], replies: [{ text: 'You know pumps?' }] },
        { id: 'engineer-tell-2', who: 'marlow', when: 'Contract 4, day 50 or later', lines: ['If a machine wants stopping, captain, stop it. Do not ring anybody up to ask if you may.', 'Sorry! Lovely numbers this week. Lovely.'], replies: [{ text: 'Are you all right?' }] },
        { id: 'engineer-tell-3', who: 'marlow', when: 'Contract 5, day 40 or later', lines: ['I had a proper trade once, you know. Overalls. A flask. A big red handle, just by my elbow.', 'Now I have a lovely chair. It goes up and down.'], replies: [{ text: 'What was the handle for?' }] },
        { id: 'engineer-tell-4', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Are those your engines? Do keep them level, captain. I like them level.', 'I am told they look lovely from the outside.'], replies: [{ text: 'I will keep them level' }] },
      ],
    },
    falseTrail: {
      suspect: 'clerk', phrase: 'one more hour',
      innocent: 'Before the engines started, Vex asked for one more hour to read the order. Nobody looked at the note, and it went ahead unstamped.',
      calls: [
        { id: 'engineer-false-1', who: 'vex', when: 'Contract 4, day 30 or later', lines: ['You sign things quickly, captain. This court has seen what comes of quick paper.', 'Take one more hour. Somebody should always be given one more hour.'], replies: [{ text: 'I will take the hour' }] },
        { id: 'engineer-false-2', who: 'vex', when: 'Contract 5, day 60 or later', lines: ['There is a document I think of at night. It had a space for a stamp.', 'I asked for one more hour. That is all this court will say.'], replies: [{ text: 'And did you get it?' }] },
      ],
    },
    hints: [
      'The engine room rota for the last night. One desk, one name. Tea has been spilled on the name.',
      'A list of calls to the courthouse. The last one is marked "Ring back". There is no tick beside it.',
      'A Helion envelope. It was a thick one. It is empty now.',
      'The plan for the last night, minute by minute. There is no minute marked "Stop".',
    ],
    reveal: [
      { who: 'marlow', lines: ['Yes. That was me. I asked very politely, and nobody answered.', 'The handle was right there, captain. I have had thirty-one years to notice that.'] },
      { who: 'marlow', lines: ['Afterwards Helion gave me an envelope, and a chair, and a new job being cheerful.', 'I was good at it. That is the part I mind.'] },
    ],
    tribunal: {
      effect: 'helion-codes', note: 'Marlow opens Helion\'s codes: Helion\'s guns and gates at Tribunal answer to you.',
      call: { who: 'marlow', lines: ['Captain, I am about to read you some numbers. They are not mine to give.', 'There. Every Helion gate out here is yours. Off you go, before I ask permission.'] },
    },
  },
  {
    id: 'clerk', name: 'The clerk', suspect: 'Magistrate Vex',
    claim: 'Vex stamped the order to carry on without reading it.',
    tell: {
      phrase: 'page two',
      calls: [
        { id: 'clerk-tell-1', who: 'vex', when: 'Contract 4, with the truce document', lines: ['You have reached the end of page one. Good. Now read page two.', 'I will wait. I will always wait for page two.'], replies: [{ text: 'Reading it' }] },
        { id: 'clerk-tell-2', who: 'vex', when: 'Contract 4, day 70 or later', lines: ['Your last form was in order. I read it twice. Then I had it read to me.', 'Page two was blank. I checked behind it.'], replies: [{ text: 'It was only a receipt' }] },
        { id: 'clerk-tell-3', who: 'vex', when: 'Contract 5, day 50 or later', lines: ['A young clerk brought me a form today and said it was only one page.', 'It is never only one page. There was a page two. I made us both read it aloud.'], replies: [{ text: 'What was on it?' }] },
        { id: 'clerk-tell-4', who: 'vex', when: 'Contract 6, day 16 or later', lines: ['People think a stamp is a small thing. It weighs two hundred grams.', 'I weighed it last night. I was awake.'], replies: [{ text: 'You sound tired' }] },
      ],
    },
    falseTrail: {
      suspect: 'seller', phrase: 'missed it',
      innocent: 'Odo was at the back of the queue for the last ship, and gave up his place in it.',
      calls: [
        { id: 'clerk-false-1', who: 'odo', when: 'Contract 3, day 40 or later', lines: ['There is a freighter at six and another at nine. I know them all, my friend.', 'There was one I should have been on. I missed it. I do not discuss it before lunch.'], replies: [{ text: 'And after lunch?' }] },
        { id: 'clerk-false-2', who: 'odo', when: 'Contract 5, day 70 or later', lines: ['You ask about the last ships? Many people do. They count the seats, then they look at me.', 'It left, and I missed it. Write that down, if you are writing.'], replies: [{ text: 'I am not writing' }] },
      ],
    },
    hints: [
      'A stack of forms from the last night, still tied with string. Nobody came back for them.',
      'A slip of paper, folded in four. It says "Urgent". So do the forty under it.',
      'A photograph of the last ship leaving. Everybody is waving. One corner has been cut off.',
      'A tea bill from the last night. Eleven pots, one table.',
    ],
    reveal: [
      { who: 'vex', lines: ['It was late. It was forty pages. There was a queue.', 'I stamped it. The engineer\'s warning was on page two.'] },
      { who: 'vex', lines: ['I kept the record because it is evidence. I kept it from you because it is mine.', 'You may find that the court is guilty. The court already has.'] },
    ],
    tribunal: {
      effect: 'kryll-stand-down', note: 'Vex\'s guard stands down halfway: half the Chelk ships leave the battle.',
      call: { who: 'vex', lines: ['Guard, this is your magistrate. The left half of you may go home.', 'The order is one page long. I have read it. The right half is still thinking about it.'] },
    },
  },
  {
    id: 'seller', name: 'The ticket seller', suspect: 'Uncle Odo',
    claim: 'Odo knew it would fail, told nobody, and kept the engines going while he sold the last seats.',
    tell: {
      phrase: 'near the door',
      calls: [
        { id: 'seller-tell-1', who: 'odo', when: 'Contract 3, day 25 or later', lines: ['The next ship leaves in four hours, my friend. No reason. I only like you to know.', 'If you do take it, sit near the door.'], replies: [{ text: 'I am not going anywhere' }] },
        { id: 'seller-tell-2', who: 'odo', when: 'Contract 4, day 60 or later', lines: ['I hear one of your engines coughed. It is nothing! Engines cough.', 'There is a ship at six. I have kept you a seat near the door. Do not make a face.'], replies: [{ text: 'I am making a face' }] },
        { id: 'seller-tell-3', who: 'odo', when: 'Contract 5, day 45 or later', lines: ['A friend asks me, Odo, how do you always know when to leave?', 'I say, I sit near the door and I listen to the floor. He laughs. I do not.'], replies: [{ text: 'What did the floor say?' }] },
        { id: 'seller-tell-4', who: 'odo', when: 'Contract 6, day 20 or later', lines: ['Always know the last ship, captain. Always know what it is worth.', 'I have a chair near the door in every room I own. I still do not sleep.'], replies: [{ text: 'Get some rest, Odo' }] },
      ],
    },
    falseTrail: {
      suspect: 'vote', phrase: 'we said yes',
      innocent: 'The Grund really did vote yes, all of them together, and have been ashamed of it since.',
      calls: [
        { id: 'seller-false-1', who: 'elder', when: 'Contract 4, day 35 or later', lines: ['Do not ask us about the vote.', 'They asked, and we said yes. It is a heavy word.'], replies: [{ text: 'I am sorry' }] },
        { id: 'seller-false-2', who: 'elder', when: 'Contract 6, day 14 or later', lines: ['Our young ask who broke the sky. We tell them we said yes.', 'Then nobody wants supper.'], replies: [{ text: 'You all voted?' }] },
      ],
    },
    hints: [
      'A docker\'s note: "Told somebody about the crack. They said they would pass it on."',
      'A Grund voting bowl, empty, scrubbed very clean.',
      'A dock timetable for the last night. Three of the ships have been added in pencil.',
      'A suitcase, packed for a week. The label says "Just in case".',
    ],
    reveal: [
      { who: 'odo', lines: ['A docker told me about the crack at noon. I thought, somebody will say something.', 'By evening they wanted to stop, and I had eleven seats left. I said "not yet". It is such a small thing to say.'] },
      { who: 'odo', lines: ['They were good seats, my friend. Everyone who bought one lived. I tell myself this.', 'Then I count the ones who could not pay. I am very good at counting.'] },
    ],
    tribunal: {
      effect: 'hollum-for-hire', note: 'Odo\'s hired raiders change sides if they are paid.',
      call: { who: 'odo', lines: ['My friend, those raiders over you are mine. There. I admitted something. It hurt.', 'They want 300 credits to change sides. I got them down from 600. It is hard, haggling with yourself.'] },
      replies: [
        { text: 'Pay them', likely: 'Costs 300 credits. The raiders fight for you.', deed: 'hire', effects: [{ credits: -300 }] },
        { text: 'Keep your raiders', likely: 'Costs nothing. They stay where they are, and go on shooting at you.', effects: [] },
      ],
    },
  },
  {
    id: 'vote', name: 'The false vote', suspect: 'The Elder',
    claim: 'The Grund voted no. The Elder told the others yes.',
    tell: {
      phrase: 'I counted',
      calls: [
        { id: 'vote-tell-1', who: 'elder', when: 'Contract 3, day 45 or later', lines: ['We cut the stone. We raised the hall. We held the vote there.', 'I counted.'], replies: [{ text: 'It must have been a fine hall' }] },
        { id: 'vote-tell-2', who: 'elder', when: 'Contract 4, day 45 or later', lines: ['We remember every name on Concord. We say them in winter.', 'Do not ask about the vote. I counted. That is all there is.'], replies: [{ text: 'I did not ask' }] },
        { id: 'vote-tell-3', who: 'elder', when: 'Contract 5, day 55 or later', lines: ['We do not lie. It is known. We are proud of it.', 'I am proud of other things.'], replies: [{ text: 'Such as?' }] },
        { id: 'vote-tell-4', who: 'elder', when: 'Contract 6, day 16 or later', lines: ['There were white stones and black stones. It was late. I counted.', 'I still have the bowl. I do not keep fruit in it.'], replies: [{ text: 'What do you keep in it?' }] },
      ],
    },
    falseTrail: {
      suspect: 'family', phrase: 'that name',
      innocent: 'Your parent was the pilot. When the wheel died they left it, and carried forty people out. Nobody ever thanked them.',
      calls: [
        { id: 'vote-false-1', who: 'vex', when: 'Contract 4, day 25 or later', lines: ['State your name for the record.', 'I see. That name is known here. The court will take a short recess.'], replies: [{ text: 'Known for what?' }] },
        { id: 'vote-false-2', who: 'odo', when: 'Contract 5, day 65 or later', lines: ['You did not tell me you had that name. I would have charged you less.', 'Never mind why. Some bills nobody sends.'], replies: [{ text: 'Send me the bill' }] },
      ],
    },
    hints: [
      'A Grund song about the last day, carved on a wall. The third verse has been chipped off.',
      'A bag of pebbles, black and white, all mixed up. Nobody could tell you now which were which.',
      'The pilot\'s coat, still on its hook. It was a cold night to go out without one.',
      'A note, pushed under a stone door: "Are you certain? Please say if you are not certain."',
    ],
    reveal: [
      { who: 'elder', lines: ['We voted no. I said yes.', 'The others were leaving with us or without us. I would not have my people left behind.'] },
      { who: 'elder', lines: ['Engine four stood on our land. Nobody there would tend it. They had voted no.', 'They were right. I have never told them so.'] },
    ],
    tribunal: {
      effect: 'grund-beside-you', note: 'The Grund come to fight beside you.',
      call: { who: 'elder', lines: ['I told them. All of it. I waited for the shouting.', 'They asked where you were, and got their coats. We are coming.'] },
    },
  },
  {
    id: 'prospectus', name: 'The prospectus', suspect: 'Helion',
    claim: 'Helion priced the ore in Concord\'s core a year before it broke, and kept the engines burning.',
    tell: {
      phrase: 'page forty',
      calls: [
        { id: 'prospectus-tell-1', who: 'helion', when: 'Contract 3, day 20 or later', lines: ['Welcome to Helion. Your handbook is enclosed. It has thirty-nine pages.', 'If your copy has a page forty, please return it unread.'], replies: [{ text: 'Mine stops at thirty-nine' }] },
        { id: 'prospectus-tell-2', who: 'helion', when: 'Contract 4, day 55 or later', lines: ['A reminder to all captains. There is no page forty.', 'Anyone who asks about page forty will be thanked, and moved.'], replies: [{ text: 'I had not asked' }] },
        { id: 'prospectus-tell-3', who: 'helion', when: 'Contract 5, day 50 or later', lines: ['Well done. Your rock has given exactly what page forty said it would.', 'Please disregard the end of that sentence.'], replies: [{ text: 'Which end?' }] },
        { id: 'prospectus-tell-4', who: 'helion', when: 'Contract 6, day 16 or later', lines: ['A company book has been reported missing. Staff should return it unopened.', 'If it has been opened, staff should not discuss page forty.'], replies: [{ text: 'Never heard of it' }] },
      ],
    },
    falseTrail: {
      suspect: 'engineer', phrase: 'that sound',
      innocent: 'Marlow was a temp with a loudspeaker, who stood beside the engines and never touched them. The seams come from a list Helion sends.',
      calls: [
        { id: 'prospectus-false-0', who: 'marlow', when: 'Contract 3, before the first rock is scanned, or on day 10 if nothing has been scanned by then', lines: ['The next rock along is mostly verdite, with a bit of nightglass under the hill. Lovely spot.', 'Oh, you have not scanned it yet? Do act surprised. They send me a list, and I read it out.'], replies: [{ text: 'Who makes the list?' }] },
        { id: 'prospectus-false-1', who: 'marlow', when: 'Contract 4, day 30 or later', lines: ['Is that your reactor? I know that sound. I stood right next to it once.', 'I only had a clipboard and a microphone. Anyway! Crates!'], replies: [{ text: 'Next to what?' }] },
        { id: 'prospectus-false-2', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Would you mind awfully if I put you on mute while those are running?', 'It is that sound. One says "lovely" into a microphone, and then one hears the rest.'], replies: [{ text: 'Mute away' }] },
      ],
    },
    hints: [
      'A Helion supper order for the last night. Somebody asked for cake, and candles.',
      'A microphone on a bent stand. Whoever held it left in a hurry.',
      'A measuring tape, four thousand miles long. It has been used once.',
      'An alarm from the engine hall. The card on it says "Out of order". The card is very new.',
    ],
    reveal: [
      { who: 'marlow', lines: ['I found the book my lists are copied from, captain. I looked at the date. Then I looked again.', 'They priced it a whole year before. You do not price the middle of a planet unless you expect to see it.'] },
      { who: 'helion', lines: ['Helion does not comment on old paperwork.', 'Helion would like the paperwork back.'] },
    ],
    tribunal: {
      effect: 'rivals-unite', note: 'Helion\'s fleet arrives, and all three rivals turn on it together.',
      call: { who: 'vex', lines: ['All ships, this is the court. The case against the captain is set aside.', 'There is a larger one behind them, and it has a logo. The Hollum and the Grund agree.'] },
    },
  },
  {
    id: 'family', name: 'The family name', suspect: 'Your own parent',
    claim: 'The pilot who would not stop was your parent. Helion hired you for your name.',
    tell: {
      phrase: 'steady as soup',
      calls: [
        { id: 'family-tell-1', who: 'odo', when: 'Contract 3, day 35 or later', lines: ['You fly like somebody. "Steady as soup", they used to say. Then they would spill the soup.', 'What is your family called? ...Ah. No, no. Nothing. Eat something.'], replies: [{ text: 'Who used to say it?' }] },
        { id: 'family-tell-2', who: 'vex', when: 'Contract 4, day 25 or later', lines: ['State your name for the record.', '...The record will leave a space there. There will be no fine today.'], replies: [{ text: 'Is something wrong?' }] },
        { id: 'family-tell-3', who: 'elder', when: 'Contract 5, day 50 or later', lines: ['We asked your name. We were quiet. That was rude.', 'Somebody used to say "steady as soup". You hold a cup the same way.'], replies: [{ text: 'Who was it?' }] },
        { id: 'family-tell-4', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Lovely flying, captain. It must run in the... it runs very nicely.', 'I was reading your file. Forget I have a file.'], replies: [{ text: 'You have a file on me?' }] },
      ],
    },
    falseTrail: {
      suspect: 'prospectus', phrase: 'the last captain',
      innocent: 'Marlow reads you the notes of the captain who had the job before you. They quit.',
      calls: [
        { id: 'family-false-1', who: 'marlow', when: 'Contract 3, before the first rock is scanned, or on day 10 if nothing has been scanned by then', lines: ['There should be nightglass on the far side. Call it a feeling.', 'All right, call it the last captain. They left very tidy notes, and very quickly.'], replies: [{ text: 'Why did they leave?' }] },
        { id: 'family-false-2', who: 'marlow', when: 'Contract 5, day 60 or later', lines: ['Dig to the left of that crater. You will find ember, a boot and half a sandwich.', 'I do seem to know things, do I not? The last captain was a very careful eater.'], replies: [{ text: 'I found the boot' }] },
      ],
    },
    hints: [
      'A child\'s lunch tin, from the pilot\'s cabin. The name has been scratched off.',
      'A postcard, never sent. "Home by breakfast. Keep my egg warm."',
      'A Helion adding machine, jammed. It is still showing a very long number.',
      'A pair of flying gloves, worn through at the palms.',
    ],
    reveal: [
      { who: 'elder', lines: ['The pilot was your parent. They thought they could hold it.', 'You were asleep below. They wanted to stop gently. There was no time to be gentle.'] },
      { who: 'marlow', lines: ['Head office hired you for the name, captain. If the plates came out, there would be somebody to point at.', 'I was meant to tell you at the end. I am so sorry. You were never meant to be good at it.'] },
      { who: 'marlow', lines: ['And the seams I always knew about? I was reading you the last captain\'s notes.', 'You thought I was clever. I had not been thought clever in years. I let it run on.'] },
    ],
    tribunal: {
      effect: 'kryll-let-you-through', note: 'Vex\'s guard lets you through, out of pity.',
      call: { who: 'vex', lines: ['Guard, let this one pass. No, no paperwork.', 'You came to read what your parent did. This court will not make you fight for it.'] },
    },
  },
];
