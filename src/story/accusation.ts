/** Naming who did it, once plate 6 is found and before contract 7 begins. */
import type { Effect, Talk, TruthId } from './types';

export const OPENING: readonly Talk[] = [
  { who: 'crew', lines: ['We have cleared the big table and laid the plates out in order. Six of them. Mind your tea.', 'Four names are crossed out. You can still say any of the six. It is your table.'] },
  { who: 'crew', lines: ['Never mind who looks bad. Think how they talk.', 'One of them is somewhere in those last two plates, and forgot to give a name.', 'Get it wrong, and somebody will take it badly. You can also just drink your tea.'] },
];

export interface Accusation {
  /** On the button. */
  readonly name: string;
  readonly right: readonly Talk[];
  readonly wrong: readonly Talk[];
  /** What a wrong guess costs, and how the button says so. */
  readonly cost: readonly Effect[];
  readonly likely: string;
}

/**
 * A wrong name costs 2 trust with whoever was named. Marlow and Helion keep no trust score, so they take 200 credits.
 * Naming your own parent costs 2 with Vex, whose court it wastes.
 */
export const ACCUSATIONS: Readonly<Record<TruthId, Accusation>> = {
  engineer: {
    name: 'Marlow, at the engine desk',
    right: [{ who: 'marlow', lines: ['Ah.', 'I have been waiting for somebody to say that since before you could walk. I had a joke ready. It is gone.'] }],
    wrong: [{ who: 'marlow', lines: ['Me? Oh, captain. I held the loudspeaker. I was nineteen, and I had a clipboard.', 'I am not cross. Head office is. It is sending you a bill for my feelings.'] }],
    cost: [{ credits: -200 }], likely: 'If you are wrong, it costs 200 credits.',
  },
  clerk: {
    name: 'Vex, who stamped it',
    right: [{ who: 'vex', lines: ['Say it again. Slowly. I would like it in the record.', '...Correct. The court accepts the charge. The court is almost grateful.'] }],
    wrong: [{ who: 'vex', lines: ['I? I read every word that has ever been put in front of me. I read the backs of spoons.', 'This will go in your folder. The folder will need a trolley.'] }],
    cost: [{ trust: { who: 'kryll', n: -2 } }], likely: 'If you are wrong, it costs 2 trust with Vex.',
  },
  seller: {
    name: 'Odo, who sold the seats',
    right: [{ who: 'odo', lines: ['I could say something charming now. Give me a moment. It usually comes.', 'No. It is not coming. You are right, my friend.'] }],
    wrong: [{ who: 'odo', lines: ['You think I knew? I have cheated everyone in this belt, and nobody has ever said a thing like that to me.', 'I am not even going to charge you for it. That is how hurt I am.'] }],
    cost: [{ trust: { who: 'hollum', n: -2 } }], likely: 'If you are wrong, it costs 2 trust with Odo.',
  },
  vote: {
    name: 'The Elder, who told them yes',
    right: [{ who: 'elder', lines: ['Yes.', 'I have carried that for thirty-one years. Put your hand here. Feel how heavy.'] }],
    wrong: [{ who: 'elder', lines: ['We said yes, and we meant it. We have been ashamed together, every winter.', 'You thought it was a lie. That is worse. Go home, captain.'] }],
    cost: [{ trust: { who: 'grund', n: -2 } }], likely: 'If you are wrong, it costs 2 trust with the Elder.',
  },
  prospectus: {
    name: 'Helion, who priced it',
    right: [
      { who: 'helion', lines: ['Helion does not recognise that book. Please describe the cover. Please stop describing the cover.'] },
      { who: 'marlow', lines: ['They have just locked my door from the outside, captain. So I think that is a yes.'] },
    ],
    wrong: [{ who: 'helion', lines: ['Helion lost its whole head office that night. It has the bill framed.', 'It is sending you a smaller one.'] }],
    cost: [{ credits: -200 }], likely: 'If you are wrong, it costs 200 credits.',
  },
  family: {
    name: 'My own parent, at the wheel',
    right: [
      { who: 'elder', lines: ['You worked it out. We hoped you would not. We hoped you would.'] },
      { who: 'odo', lines: ['Nobody knew how to say it. Nobody! You know how much I like to talk.'] },
    ],
    wrong: [{ who: 'vex', lines: ['You have come to my court to accuse your own family, and you are mistaken.', 'Go and find out what they did that night. Then come back and say sorry. To the court will do.'] }],
    cost: [{ trust: { who: 'kryll', n: -2 } }], likely: 'If you are wrong, it costs 2 trust with Vex.',
  },
};

export const SAY_NOTHING: { readonly name: string; readonly likely: string; readonly talk: readonly Talk[] } = {
  name: 'Say nothing', likely: 'Costs nothing. The last plate will tell you.',
  talk: [{ who: 'crew', lines: ['Fair enough. We will put them back in the tin, in order.', 'You were looking at one of them for a long time, though.'] }],
};
