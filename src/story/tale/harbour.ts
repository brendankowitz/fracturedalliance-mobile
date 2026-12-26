/**
 * The harbour from contract 3 on: Wren does what Odo used to do, and it is dearer and colder. In the shape of ../people.ts.
 * He is quiet, exact and polite. He uses more words when he is in trouble, and never raises his voice.
 *
 * `HARBOUR_KNOWN` is for contracts 6 and 7, once we know what he did: there is no trade and no trust with him then.
 */
import type { Person, Situation } from '../people';
import type { TaleSpeaker, TaleTalk } from './types';

export const HARBOUR: Omit<Person, 'speaker'> & { readonly speaker: TaleSpeaker } = {
  speaker: 'wren',
  demands: [
    {
      id: 'wren-1', lines: ['There is a fee for the use of the harbour, captain. I know that you do not use it. It is for that.', 'It is 50 credits.'],
      meet: { text: 'Pay the fee', likely: 'Costs 50 credits. Wren trusts us more.', effects: [{ credits: -50 }, { trust: { who: 'hollum', n: 1 } }] },
      refuse: { text: 'We do not use it', likely: 'Costs 1 trust with Wren.', effects: [{ trust: { who: 'hollum', n: -1 } }] },
    },
    {
      id: 'wren-2', lines: ['The harbour is short of verdite. It is nobody\'s fault. I have a list of whose fault it is not.', '8 crates would do. I should be so sorry if anything happened to your deliveries.'],
      meet: { text: 'Send the verdite', likely: 'Costs 8 verdite. Wren trusts us more.', effects: [{ crates: { ore: 'verdite', n: -8 } }, { trust: { who: 'hollum', n: 1 } }] },
      refuse: { text: 'We will chance it', likely: 'Costs 1 trust with Wren, and brings a raid of 2.', effects: [{ trust: { who: 'hollum', n: -1 } }, { raid: { who: 'hollum', ships: 2 } }] },
    },
    {
      id: 'wren-3', lines: ['We are putting up a statue of Odo. Everybody is giving something. I have put you down for 180 credits.', 'It will be facing the other way. It was a question of the light.'],
      meet: { text: 'Pay for the statue', likely: 'Costs 180 credits. Wren trusts us more.', effects: [{ credits: -180 }, { trust: { who: 'hollum', n: 1 } }] },
      refuse: { text: 'Put us down for nothing', likely: 'Costs 1 trust with Wren, and brings a raid of 3.', effects: [{ trust: { who: 'hollum', n: -1 } }, { raid: { who: 'hollum', ships: 3 } }] },
    },
  ],
  says: {
    greeting: [
      ['Harbour. How may I help? You have until the light goes off.'],
      ['Good morning, captain. The harbour is closed. You may go on talking.'],
      ['Harbour. Please hold. ...Thank you for holding. It was not necessary. I like to see who does.'],
      ['Captain. We are all working very hard here. I mention it because others may not.'],
    ],
    refused: [
      ['I see. I shall write down "no". It is a short word, and leaves such a lot of room beside it.'],
      ['As you like. I only ask once. My clerk asks after that.'],
      ['Quite all right. I am sure that you will not need us for anything.'],
    ],
    accepted: [
      ['Received, thank you. It was a little early. I have made it wait outside.'],
      ['That is all in order. I do so like it when things stop there.'],
      ['Thank you. There is no need to stay on the line.'],
    ],
    truceOffer: [
      ['I suggest that we leave each other alone. I find it works with nearly everybody.'],
      ['A truce would be tidier, captain. You there, and we here, and nobody calling round.'],
      ['We are prepared to stop. It is not friendship. It is only quieter.'],
    ],
    truceSigned: [
      ['Good. That is settled. I have straightened your signature.'],
      ['Thank you. My people will be told. I tell them most things.'],
      ['That is done, then. Each to their own.'],
    ],
    breakingWarning: [
      ['Captain, how very nice to hear you! No, nothing is wrong, nothing at all, why would it be? Lovely weather. We have weather.'],
      ['I have moved some boats. It is only to clean under them. I should not look at them, if I were you. They are shy.'],
      ['I wanted to tell you that everything is quite as usual here, and will be until about Thursday.'],
    ],
    attack: [
      ['Some of our boats are on their way to you. There has been a misunderstanding. It is yours.'],
      ['I am sorry about this, captain. I have asked them to be neat.'],
      ['You may hear a noise shortly. Please do not ring. We are rather busy making it.'],
    ],
    gift: [
      ['For the harbour? How kind. I shall find out what it is worth, and then I shall thank you.'],
      ['This is just what we were short of. I had not told anybody that. ...Thank you.'],
      ['That is very generous. I shall have to think about what you want.'],
    ],
    giftUnwanted: [
      ['Thank you. I have put it with the lost property. It looks quite at home there.'],
      ['We have a great many of these. We are trying to have fewer.'],
      ['How thoughtful. I shall see that somebody else gets it.'],
    ],
    orderOffer: [
      ['The harbour requires {n} crates of {ore} within {days} days. It will pay {pay}. The price is the price.'],
      ['{n} {ore}, {days} days, {pay} credits. I have rounded it. I always round it the same way.'],
      ['Would you bring {n} crates of {ore} within {days} days? {pay} credits. Please leave them at the wall. Somebody will come out.'],
    ],
    orderFilled: [
      ['All there. I counted them from the window.'],
      ['Thank you, captain. That will be all. I have opened the gate again. A little.'],
      ['Complete, and on time. Nobody clapped. We do not do that any more.'],
    ],
    orderMissed: [
      ['Your crates did not come. I had told people that they would. I do not enjoy that.'],
      ['It is quite all right. I shall remember it for you.'],
      ['We managed without. We are getting very good at it.'],
    ],
    trustUp: [
      ['You have been reliable, captain. I do not say that to many people. I do not say it to their faces.'],
      ['I have moved your light up the board. It is only one row.'],
      ['I find that I pick up when it is you. I had not decided to.'],
    ],
    trustDown: [
      ['I have moved your light to the bottom row. It is still a light.'],
      ['I shall be a little longer in answering, from now on. You may not notice.'],
      ['One does one\'s best for people. One is not always thanked.'],
    ],
    agentCaught: [
      ['There was somebody at our switchboard, captain, reading the labels. I have sent them home. They had pulled two out.'],
      ['Your agent asked our people whether they were happy. I should not do that again, please.'],
      ['We have found your spy. They were very quiet. I noticed, because I am, too.'],
    ],
    defeated: [
      ['The lights have gone out on the board. All of them, at once. I had not thought that it would be so dark.'],
      ['I see. Well. I should like it to be written down that I stayed at my desk.'],
      ['It has been very bad luck. Anybody would say so.'],
    ],
    help: [
      ['Some of my boats are near you. They may as well be useful.'],
      ['You are in difficulties. I have sent somebody. I really have. You can see them from there.'],
      ['We cannot have the belt untidy. My boats will be with you shortly.'],
    ],
  },
};

/** What the harbour says in contracts 6 and 7. The boats are full of people who believe him. */
export const HARBOUR_KNOWN: Readonly<Record<Extract<Situation, 'greeting' | 'attack' | 'defeated'>, readonly (readonly string[])[]>> = {
  greeting: [
    ['Harbour. I am afraid that your line is very bad, captain. I can hardly hear you. I shall hang up now, in case.'],
    ['There is nobody here who wishes to speak to you. I have asked them. I asked them quite loudly.'],
    ['I have a lot of lights to see to, captain. More than usual. They all want to know the same thing.'],
  ],
  attack: [
    ['My people are coming to bring Odo home. I told them where he was. They were so pleased.'],
    ['I did not order this. They asked me if they might. I only said that somebody ought to.'],
    ['They are good pilots. He taught them. It is all very sad.'],
  ],
  defeated: HARBOUR.says.defeated,
};

/** The harbour sells the plans now. In place of what Odo says when we buy some; what Marlow says ten days later still fits. */
export const PLANS_SOLD: TaleTalk = { who: 'wren', lines: ['Your plans, captain. They were on their way to somebody else, and went astray. It happens.', 'I have wiped the coffee off. It was where the barrels go. I expect that you will manage.'] };
/** In place of Marlow's words about Helion's tab, once there is no Helion to owe anything to. */
export const EMPTY_PURSE: TaleTalk = { who: 'marlow', look: 'advisor', lines: ['We have run out of money, captain. It used to be Helion\'s money, so I never minded.', 'The crew are cross, and pay half rent. Sell some ore. Half of it pays the debt, and at 30 they are paid again.'] };
