/** What contracts 5a and 5b share: stop what no longer listens, find the orders, and decide what to do about Vex. What happens at the court is in court.ts. */
import { SIGNED } from './contract-4';
import type { TaleCall, TaleContract } from './types';

const OF_MINE = 'Something of mine has stopped answering me. I do not mind telling you. ...I mind very much. I am telling you.';
/** For whoever has no truce yet, and could have one. */
const FIRST_TRUCE: TaleCall = {
  id: '5-truce', only: { unheard: SIGNED }, who: 'vex', when: 'Day 2, only if there is no truce with Vex, and their trust is high enough to sign one', lines: ['You and this court have agreed on very little. I should like a truce all the same.', OF_MINE],
  odo: 'It is a trap. I have never heard Vex ask for anything. It is a very sad trap.',
  replies: [
    { text: 'Sign it', likely: 'Vex\'s own raids stop. If we break it, Vex\'s trust drops to 0 and every other rival takes away 1.', deed: 'truce', effects: [] },
    { text: 'Not yet', likely: 'Costs nothing. The offer stays on the table, and Vex stays beside it.', effects: [] },
  ],
};

/** The same, for whoever signed one in contract 4 already. */
export const TRUCE: readonly TaleCall[] = [FIRST_TRUCE, { ...FIRST_TRUCE, id: '5-truce-again', only: { heard: SIGNED }, lines: ['This court and you have signed a truce before. I still have the pen. I should like another.', OF_MINE] }];

/** On the sheet between the two taps: taking the door off cannot be taken back, and closes the other way. */
export const STORM_SURE = 'Vex can never be asked after this, and will not help us again. Any truce ends today.';

/** Once it is stopped, whichever it was. Nobody knows yet what the orders mean. */
export const ORDERS: readonly TaleCall[] = [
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
    id: '5-choose', who: 'odo', look: 'hiding', when: 'As soon as that is answered. Whoever said "Not yet" finds the same choice on the court\'s rock', lines: ['By way of the harbour! Of course! Everything goes by way of the harbour. That is what a harbour is.', 'It is Vex\'s seal, my friend. There it is again. Get your coat. We are going to take the door off.'],
    plain: 'Nobody has asked Vex about these orders yet.',
    replies: [
      { text: 'We ask Vex first', likely: 'Costs 120 credits in court fees, and 10 days of waiting. Any truce holds.', deed: 'ask-vex', after: [{ who: 'odo', look: 'hiding', lines: ['Ask? You want to ask? ...Very well. But I am coming too. I shall stand behind you and breathe.'] }] },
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

export const WON: TaleContract['won'] = [
  { who: 'vex', only: { vex: 'asked' }, lines: ['This court has found that the orders were forged. I have sent a copy of that to everybody in the belt.', 'I posted it at the harbour. Then I remembered who does the post. I am sending it again, by hand.'] },
  { who: 'crew', only: { vex: 'stormed' }, lines: ['We have the record, captain, and what was in the court\'s cash box. It is a good sum.', 'It is on the table. Everybody is walking round it.'] },
];
