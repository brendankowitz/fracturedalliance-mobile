/**
 * The six truths. How a careful player solves one:
 *
 * 1. Plates 5 and 6 clear four of the five wrong suspects. Two are left: the right one, and the false trail.
 * 2. Both have an odd habit of speech. The right one's habit (`tell.phrase`) is heard again, word for word,
 *    on plates 5 and 6. The false trail's never is, and `falseTrail.innocent` says what it really meant.
 *
 * So nothing in people.ts, finds.ts or contracts.ts may use a tell's phrase, or a player would be told a lie.
 * "Lovely" is the exception: Marlow says it in every charter, and it counts only when the engineer says it too.
 */
import type { Call, Talk, TruthId } from './types';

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
  /** Shown by the effect `plateHint`, one at a time. */
  readonly hints: readonly string[];
  /** The confession, heard after plate 7 or when the player names the right one. */
  readonly reveal: readonly Talk[];
  readonly tribunal: { readonly effect: TribunalEffect; readonly note: string; readonly call: Talk };
}

export const TRUTHS: readonly Truth[] = [
  {
    id: 'engineer', name: 'The engineer', suspect: 'Marlow',
    claim: 'Marlow ran the engine desk, asked them to stop, and was paid to forget it.',
    tell: {
      phrase: 'lovely',
      calls: [
        { id: 'engineer-tell-1', who: 'marlow', when: 'Contract 3, day 30 or later', lines: ['One of your pumps is running rough, captain. Third from the left. I can hear it from here.', 'There. Now it is even. Lovely. Even is all one ever wants from a machine.'], replies: [{ text: 'You know pumps?' }] },
        { id: 'engineer-tell-2', who: 'marlow', when: 'Contract 4, day 50 or later', lines: ['If a machine asks you to stop it, captain, do stop it. Do not send a memo.', 'Sorry! Lovely numbers this week. Lovely.'], replies: [{ text: 'Are you all right?' }] },
        { id: 'engineer-tell-3', who: 'marlow', when: 'Contract 5, day 40 or later', lines: ['I had a proper trade once. Overalls. A desk with a big red handle.', 'Now I have a lovely chair. It goes up and down.'], replies: [{ text: 'What did the handle do?' }] },
        { id: 'engineer-tell-4', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Those are your engines? Keep them level. If one pulls wide, shut it down. Do not ask anybody first.', 'I am told they look lovely from the outside.'], replies: [{ text: 'I will keep them level' }] },
      ],
    },
    falseTrail: {
      suspect: 'clerk', phrase: 'one more hour',
      innocent: 'Vex asked to read the order that night and was refused. It went ahead with no stamp at all.',
      calls: [
        { id: 'engineer-false-1', who: 'vex', when: 'Contract 4, day 30 or later', lines: ['You sign things quickly, captain. This court has seen what comes of quick paper.', 'Take one more hour. Somebody should always be given one more hour.'], replies: [{ text: 'I will take the hour' }] },
        { id: 'engineer-false-2', who: 'vex', when: 'Contract 5, day 60 or later', lines: ['There is a document I think of at night. It had a space for a stamp.', 'I asked for one more hour. That is all this court will say.'], replies: [{ text: 'And did you get it?' }] },
      ],
    },
    hints: [
      'A page from the engine desk. In the margin, in small neat letters: "Lovely idea. Will not work."',
      'A mug from the engine room. It says "Have a lovely shift". Somebody has crossed out "lovely".',
      'A court receipt from the last night. Under "stamped by", there is nothing at all.',
    ],
    reveal: [
      { who: 'marlow', lines: ['Yes. That was me. I asked very politely, and they said carry on.', 'The handle was right there, captain. I have had thirty-one years to notice that.'] },
      { who: 'marlow', lines: ['They gave me an envelope and a chair and a new job being cheerful.', 'I was good at it. That is the part I mind.'] },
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
        { id: 'clerk-tell-3', who: 'vex', when: 'Contract 5, day 50 or later', lines: ['A young clerk stamped something in front of me today without turning it over.', 'I have sent the clerk home. I have sent myself home. Read page two, captain.'], replies: [{ text: 'What was on it?' }] },
        { id: 'clerk-tell-4', who: 'vex', when: 'Contract 6, day 40 or later', lines: ['People think a stamp is a small thing. It weighs two hundred grams.', 'You can lift it before you have turned to page two.'], replies: [{ text: 'You sound tired' }] },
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
      'A stamp pad from the old court. Beside it, a note: "Always turn it over. ALWAYS."',
      'A court form with a perfect stamp on the front. The other side was never unfolded.',
      'A photograph of the last ship leaving. A large figure with a monocle is standing on the dock, waving.',
    ],
    reveal: [
      { who: 'vex', lines: ['It was late. It was forty pages. There was a queue.', 'I stamped it. The engineer\'s warning was on page two.'] },
      { who: 'vex', lines: ['I kept the record because it is evidence. I kept it from you because it is mine.', 'You may find that the court is guilty. The court already has.'] },
    ],
    tribunal: {
      effect: 'kryll-stand-down', note: 'Vex\'s guard stands down halfway: half the Kryll ships leave the battle.',
      call: { who: 'vex', lines: ['Guard, this is your magistrate. Lower your weapons and go home.', 'The order is one page long. I have read it. It is correct.'] },
    },
  },
  {
    id: 'seller', name: 'The ticket seller', suspect: 'Uncle Odo',
    claim: 'Odo knew it would fail, said nothing, and sold seats on the last ships.',
    tell: {
      phrase: 'near the door',
      calls: [
        { id: 'seller-tell-1', who: 'odo', when: 'Contract 3, day 25 or later', lines: ['The next ship leaves in four hours, my friend. No reason. I only like you to know.', 'If you do take it, sit near the door.'], replies: [{ text: 'I am not going anywhere' }] },
        { id: 'seller-tell-2', who: 'odo', when: 'Contract 4, day 60 or later', lines: ['I hear one of your engines coughed. It is nothing! Engines cough.', 'There is a ship at six. I have kept you a seat near the door. Do not make a face.'], replies: [{ text: 'I am making a face' }] },
        { id: 'seller-tell-3', who: 'odo', when: 'Contract 5, day 45 or later', lines: ['A friend asks me, Odo, how do you always know when to leave?', 'I say, I sit near the door and I listen to the floor. He laughs. I do not.'], replies: [{ text: 'What did the floor say?' }] },
        { id: 'seller-tell-4', who: 'odo', when: 'Contract 6, day 40 or later', lines: ['Always know the last ship, captain. Always know what it is worth.', 'I have a chair near the door in every room I own. I still do not sleep.'], replies: [{ text: 'Get some rest, Odo' }] },
      ],
    },
    falseTrail: {
      suspect: 'vote', phrase: 'we said yes',
      innocent: 'The Grund really did vote yes, all of them together, and have been ashamed of it since.',
      calls: [
        { id: 'seller-false-1', who: 'elder', when: 'Contract 4, day 35 or later', lines: ['Do not ask us about the vote.', 'They asked, and we said yes. It is a heavy word.'], replies: [{ text: 'I am sorry' }] },
        { id: 'seller-false-2', who: 'elder', when: 'Contract 6, day 30 or later', lines: ['Our young ask who broke the sky. We tell them we said yes.', 'Then nobody wants supper.'], replies: [{ text: 'You all voted?' }] },
      ],
    },
    hints: [
      'A roll of tickets for the last night. The price goes up every hour, all evening.',
      'A docker\'s note: "Told the man at the ticket window about the crack. He thanked me, and put his prices up."',
      'A stone bowl from a Grund hall, full of white pebbles. White was for yes. There is not one black.',
    ],
    reveal: [
      { who: 'odo', lines: ['A docker told me about the crack at noon. I thought, somebody will say something.', 'By evening I had sold every seat, and it was a little late for it to be me.'] },
      { who: 'odo', lines: ['They were good seats, my friend. Everyone who bought one lived. I tell myself this.', 'Then I count the ones who could not pay. I am very good at counting.'] },
    ],
    tribunal: {
      effect: 'hollum-for-hire', note: 'Odo\'s hired raiders change sides for a price: pay, and they fight for you.',
      call: { who: 'odo', lines: ['My friend, those raiders over you are mine. There. I admitted something. It hurt.', 'They will change sides for a fee. I have already paid half. Do not tell anyone.'] },
    },
  },
  {
    id: 'vote', name: 'The false vote', suspect: 'The Elder',
    claim: 'The Grund voted no. The Elder told the others yes.',
    tell: {
      phrase: 'I counted',
      calls: [
        { id: 'vote-tell-1', who: 'elder', when: 'Contract 3, day 45 or later', lines: ['We cut the stone. We raised the hall. We held the vote there.', 'I counted.'], replies: [{ text: 'Only you?' }] },
        { id: 'vote-tell-2', who: 'elder', when: 'Contract 4, day 45 or later', lines: ['We remember every name on Concord. We say them in winter.', 'Do not ask about the vote. I counted it. We did not.'], replies: [{ text: 'I did not ask' }] },
        { id: 'vote-tell-3', who: 'elder', when: 'Contract 5, day 55 or later', lines: ['We do not lie. It is known. We are proud of it.', 'I am proud of other things.'], replies: [{ text: 'Such as?' }] },
        { id: 'vote-tell-4', who: 'elder', when: 'Contract 6, day 45 or later', lines: ['There were white stones and black stones. I counted them after everyone had gone.', 'I kept the bowl. We do not know I have it.'], replies: [{ text: 'Why keep it?' }] },
      ],
    },
    falseTrail: {
      suspect: 'family', phrase: 'that name',
      innocent: 'Your parent carried forty people out on foot that night. Nobody ever thanked them, so nobody can look at you.',
      calls: [
        { id: 'vote-false-1', who: 'vex', when: 'Contract 4, day 25 or later', lines: ['State your name for the record.', 'I see. That name is known here. The court will take a short recess.'], replies: [{ text: 'Known for what?' }] },
        { id: 'vote-false-2', who: 'odo', when: 'Contract 5, day 65 or later', lines: ['You did not tell me you had that name. I would have charged you less.', 'Never mind why. Some bills nobody sends.'], replies: [{ text: 'Send me the bill' }] },
      ],
    },
    hints: [
      'A stone bowl from a Grund hall. There are eleven white pebbles in it, and more black ones than you can hold.',
      'A Grund song about the vote. Every verse says "we", except the last one.',
      'A thank-you card, never sent. It has forty signatures, and it is addressed to somebody with your name.',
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
        { id: 'prospectus-tell-1', who: 'marlow', when: 'Contract 3, before the first rock is scanned', lines: ['The next rock along is mostly verdite, with a bit of nightglass under the hill.', 'Oh, you have not scanned it yet? Do act surprised. It is all on page forty.'], replies: [{ text: 'Page forty of what?' }] },
        { id: 'prospectus-tell-2', who: 'marlow', when: 'Contract 4, day 55 or later', lines: ['Try a little left of that crater, captain. There is ember there. Always was.', 'I have a book. I am not supposed to have read past page thirty-nine.'], replies: [{ text: 'How old is this book?' }] },
        { id: 'prospectus-tell-3', who: 'marlow', when: 'Contract 5, day 50 or later', lines: ['Funny thing. The map of the belt in my book is round.', 'One big round thing, with prices on it. That will be page forty. Lovely binding.'], replies: [{ text: 'Marlow, what is the date on it?' }] },
        { id: 'prospectus-tell-4', who: 'helion', when: 'Contract 6, day 50 or later', lines: ['A company book has been reported missing. Staff should return it unopened.', 'If it has been opened, staff should not discuss page forty.'], replies: [{ text: 'Never heard of it' }] },
      ],
    },
    falseTrail: {
      suspect: 'engineer', phrase: 'that sound',
      innocent: 'Marlow was a temp holding the loudspeaker. They stood beside the engines, and never touched them.',
      calls: [
        { id: 'prospectus-false-1', who: 'marlow', when: 'Contract 4, day 30 or later', lines: ['Is that your reactor? I know that sound. I stood right next to it once.', 'I only had a clipboard and a microphone. Anyway! Crates!'], replies: [{ text: 'Next to what?' }] },
        { id: 'prospectus-false-2', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Would you mind awfully if I put you on mute while those are running?', 'It is that sound. One says "lovely" into a microphone, and then one hears the rest.'], replies: [{ text: 'Mute away' }] },
      ],
    },
    hints: [
      'A torn price list, a year older than the night Concord broke. "Core, assorted. Buyer collects."',
      'A Helion memo: "Please stop calling it a disaster in the plan. It has not happened yet."',
      'An old staff pass for the last night. "Marlow. Temp. Loudspeaker only. Do not touch anything."',
    ],
    reveal: [
      { who: 'marlow', lines: ['I looked at the date on the book, captain. Then I looked again.', 'They priced it a whole year before. You do not price the middle of a planet unless you expect to see it.'] },
      { who: 'helion', lines: ['Helion does not comment on old paperwork.', 'Helion would like the paperwork back.'] },
    ],
    tribunal: {
      effect: 'rivals-unite', note: 'Helion\'s fleet arrives, and all three rivals turn on it together.',
      call: { who: 'vex', lines: ['All ships, this is the court. The case against the captain is set aside.', 'There is a larger one behind them, and it has a logo. The Hollum and the Grund agree.'] },
    },
  },
  {
    id: 'family', name: 'The family name', suspect: 'Your own parent',
    claim: 'The pilot who would not turn back was your parent. Helion hired you for your name.',
    tell: {
      phrase: 'steady as soup',
      calls: [
        { id: 'family-tell-1', who: 'odo', when: 'Contract 3, day 35 or later', lines: ['You fly like somebody. "Steady as soup", they used to say. Then they would spill the soup.', 'What is your family called? ...Ah. No, no. Nothing. Eat something.'], replies: [{ text: 'Who used to say it?' }] },
        { id: 'family-tell-2', who: 'vex', when: 'Contract 4, day 25 or later', lines: ['State your name for the record.', '...The record will leave a space there. There will be no fine today.'], replies: [{ text: 'Is something wrong?' }] },
        { id: 'family-tell-3', who: 'elder', when: 'Contract 5, day 50 or later', lines: ['We asked your name. We were quiet. That was rude.', 'There was a pilot. "Steady as soup." You have the same hands.'], replies: [{ text: 'I never met them' }] },
        { id: 'family-tell-4', who: 'marlow', when: 'Contract 6, as soon as a rock engine is built', lines: ['Lovely flying, captain. Steady as soup, as they say.', 'Who says? Oh, nobody. It was in your file. Forget I have a file.'], replies: [{ text: 'You have a file on me?' }] },
      ],
    },
    falseTrail: {
      suspect: 'prospectus', phrase: 'the last captain',
      innocent: 'Marlow reads you the notes of the captain who had the job before you. They quit.',
      calls: [
        { id: 'family-false-1', who: 'marlow', when: 'Contract 3, before the first rock is scanned', lines: ['There should be nightglass on the far side. Call it a feeling.', 'All right, call it the last captain. They left very tidy notes, and very quickly.'], replies: [{ text: 'Why did they leave?' }] },
        { id: 'family-false-2', who: 'marlow', when: 'Contract 5, day 60 or later', lines: ['Dig to the left of that crater. You will find ember, a boot and half a sandwich.', 'I do seem to know things, do I not? The last captain was a very careful eater.'], replies: [{ text: 'I found the boot' }] },
      ],
    },
    hints: [
      'A lunch tin from the pilot\'s cabin. A child has painted it. The name on the lid is yours.',
      'A postcard: "Tell the little one I will be home by breakfast. Steady as soup."',
      'A Helion price book for Concord. The page for the core says only: "Ask again when we have a very long ladder."',
    ],
    reveal: [
      { who: 'elder', lines: ['The pilot was your parent. They thought they could hold it.', 'You were asleep below. They would not stop halfway with you there.'] },
      { who: 'marlow', lines: ['Head office hired you for the name, captain. If the plates came out, there would be somebody to point at.', 'I was meant to tell you at the end. I am so sorry. You were never meant to be good at it.'] },
    ],
    tribunal: {
      effect: 'kryll-let-you-through', note: 'Vex\'s guard lets you through, out of pity.',
      call: { who: 'vex', lines: ['Guard, let this one pass. No, no paperwork.', 'You came to read what your parent did. This court will not make you fight for it.'] },
    },
  },
];
