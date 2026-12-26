/** The three endings of contract 7, from the choice at the courthouse to the start of the next charter. */
import type { Talk } from './types';

export type EndingId = 'ram' | 'tell' | 'sell';
export interface Ending {
  readonly id: EndingId;
  readonly name: string;
  /** Shown under the button, before it is chosen. */
  readonly means: string;
  readonly before: readonly Talk[];
  readonly during: readonly Talk[];
  readonly after: readonly Talk[];
  /** What closes the contract, where the words that Tribunal has for that would not be true. */
  readonly won?: Talk;
  readonly lastCall: Talk;
  /** The very last words, under the last picture. */
  readonly last: string;
  readonly next: { readonly note: string; readonly calls: readonly Talk[] };
}

/** Heard at the courthouse door, before the choice. */
export const AT_THE_DOOR: readonly Talk[] = [
  { who: 'vex', lines: ['You have reached the court. The record is downstairs. It is all there, on its own shelf.', 'I could have burned it any night for thirty-one years. A magistrate does not burn evidence.'] },
  { who: 'marlow', lines: ['Captain. About that writing.', 'I am supposed to say "burn it, please". I have said it. I should like to know what you will do.'] },
];

export const ENDINGS: Readonly<Record<EndingId, Ending>> = {
  ram: {
    id: 'ram', name: 'Ram it',
    means: 'Fly Anvil into Tribunal. The record is dust, and so is Anvil. Your crew leave first.',
    before: [
      { who: 'crew', lines: ['We are packed, captain. We have swept up. We know. It just felt wrong to leave it messy.', 'The kettle is still on the stove, in case you want one.'] },
      { who: 'marlow', lines: ['You have aimed the rock at the court. The whole rock.', 'I did say "burn it". I see now that I should have been more specific.'] },
      { who: 'vex', lines: ['You are parking illegally, captain. At a very great speed.'] },
    ],
    during: [
      { who: 'vex', lines: ['All guns. Aim for the engines. ...Aim for the engines better than that.'] },
      { who: 'odo', lines: ['I have a man taking bets on you. I have bet on you, my friend. Do not look down!'] },
      { who: 'elder', lines: ['There were good things in that ground, and bad things. We have said goodbye to both. Go on.'] },
      { who: 'crew', lines: ['We can see you from here. Everybody is at the window. Bring her in nicely, captain.'] },
      { who: 'vex', lines: ['The court is empty. I was the last one out. I have brought the plant.'] },
    ],
    after: [
      { who: 'crew', lines: ['It went up like a sunrise. Nobody said anything until the cook did.', 'The cook said, "Well, I am not cleaning that."'] },
      { who: 'elder', lines: ['It is quiet now. It is a different quiet. We think we can sleep in this one.'] },
      { who: 'vex', lines: ['For thirty-one years I had one thing to guard. I went to work this morning. I stood where the door was.'] },
    ],
    won: { who: 'crew', lines: ['That is that, then. The rock, the court, the good saucepan.', 'Nobody has unpacked. We keep saying "back home", and then we stop.'] },
    lastCall: { who: 'marlow', lines: ['You did what I asked. You are the only one who ever has.', 'I had thought I would feel lighter. Well. Lovely flying, captain. I mean that one.'] },
    last: 'The kettle was still on.',
    next: {
      note: 'The Chelk are scattered raiders. The player names their new rock.',
      calls: [
        { who: 'marlow', lines: ['Helion has found you another rock! It is about the same size, and much less exploded.', 'I hope you like the name on the door. I had suggested "Marlow". They said it was not a rock name.'] },
        { who: 'vex', lines: ['This is Magistrate Vex, of no fixed address. The court now meets in a van.', 'You are still guilty. I just cannot find the form.'] },
      ],
    },
  },
  tell: {
    id: 'tell', name: 'Tell everyone',
    means: 'Broadcast the record for 20 days, while those with most to lose try to stop you.',
    before: [
      { who: 'crew', lines: ['The mast is up. It is mostly a drill and some cutlery, but it will reach.', 'It takes 20 days to read out the whole night. We have drawn up a rota.'] },
      { who: 'marlow', lines: ['Everybody will hear it, captain. All of it. I am in it.', 'Let me just turn my chair round. There. Go ahead.'] },
      { who: 'helion', lines: ['Helion has noticed an unauthorised announcement. Please stop announcing.'] },
    ],
    during: [
      { who: 'odo', lines: ['I am in this, you know! Could you read my part in a nicer voice?', 'Ah, read it as it is. Read it as it is, my friend.'] },
      { who: 'crew', lines: ['Day ten. We have lost our voices, so the children are reading.', 'They do all the parts. The Vex is very good.'] },
      { who: 'vex', lines: ['I am required to stop this broadcast. I will be there when I have finished listening to it.'] },
      { who: 'elder', lines: ['We have put the radio in the square. Nobody has gone home. Do not stop.'] },
      { who: 'helion', lines: ['Helion reminds listeners that they are free to stop listening. Helion would really prefer it.'] },
    ],
    after: [
      { who: 'crew', lines: ['That is it. That is the whole night. We turned the mast off, and it was very quiet.', 'Then somebody called us back. Then somebody else did.'] },
      { who: 'odo', lines: ['All four of us are in one room, and everybody is shouting! It is terrible. It is like the old days!'] },
      { who: 'elder', lines: ['The Alliance has met. It lasted nine minutes. There was one apology. There will be another on Thursday.'] },
    ],
    lastCall: { who: 'marlow', lines: ['They have let me go, captain. No chair, no office. A box with a mug in it.', 'People have been stopping me in the corridor. They ask me what happened. I tell them. Isn\'t that something?'] },
    last: 'Thirty-one years late, somebody answered.',
    next: {
      note: 'The next charter begins with a truce already signed.',
      calls: [
        { who: 'vex', lines: ['The peoples of the belt have agreed to a truce. It is badly written, and it is holding.', 'You are named in it, on every page. Do try to deserve it.'] },
        { who: 'marlow', lines: ['Hello, captain! They have hired me back. Nobody else understood the filing.', 'I am allowed to say whatever I like now. It turns out I mostly like talking about crates.'] },
      ],
    },
  },
  sell: {
    id: 'sell', name: 'Sell it',
    means: 'Carry the record to Helion\'s ship, through everyone you have crossed. You will be rich, and they will know.',
    before: [
      { who: 'helion', lines: ['Helion is delighted to make you an offer. It has a great many noughts.', 'Bring the item to our ship. Please do not read it on the way.'] },
      { who: 'marlow', lines: ['That is a very large number, captain. I would take it. I did, once, in a manner of speaking.', 'I would only say this. The money runs out before the evenings do.'] },
      { who: 'crew', lines: ['We have wrapped it in a blanket. We are not saying anything.', 'We just want you to know that we are not saying it.'] },
    ],
    during: [
      { who: 'vex', lines: ['You have a court exhibit under your seat. Pull over.'] },
      { who: 'odo', lines: ['You are selling it? Without me? I am not angry, my friend. I taught you too well. Fire!'] },
      { who: 'elder', lines: ['There are names on that. They are not yours to sell. Turn round.'] },
      { who: 'helion', lines: ['We can see you now. You are doing very well. Try not to bleed on it.'] },
    ],
    after: [
      { who: 'helion', lines: ['Payment complete. The item has been filed at nine hundred degrees.', 'Thank you for choosing Helion.'] },
      { who: 'crew', lines: ['We got our share. It is more than any of us has ever had.', 'Nobody has gone to the bar. We are all just sort of sitting here with it.'] },
      { who: 'elder', lines: ['We are not angry. We have taken your chair in.'] },
    ],
    won: { who: 'crew', lines: ['That is that, then. It is paid, and it is gone.', 'The cook asked what we would like, now that we can have anything. Nobody could think of a thing.'] },
    lastCall: { who: 'marlow', lines: ['There. All gone, and nobody will ever ask. You will get a very comfortable chair.', 'It goes up and down, captain. You would be amazed how long one can do that for.'] },
    last: 'It is ringing again. Nobody answers.',
    next: {
      note: 'The next charter begins rich and distrusted.',
      calls: [
        { who: 'marlow', lines: ['Welcome back, captain! My, what a lot of money you have. And what a lot of messages.', 'I would not play the messages.'] },
        { who: 'odo', lines: ['The rich one is back! I say only nice things about you, my friend. Everyone else is not talking to you at all.'] },
      ],
    },
  },
};
