/**
 * What rivals say, by situation. Lines repeat across a charter, so there are always several to choose from.
 *
 * Words in {braces} are filled in by the game: {n} crates, {ore}, {days} left, {pay} credits.
 * Vex only ever orders greyline.
 * No line here may use a tell from truths.ts, and none of them talks about the vote.
 */
import type { Reply, Rival, Speaker } from './types';

/** One thing they might say: one to three short lines. */
type Variant = readonly string[];

export type Situation =
  | 'greeting' | 'refused' | 'accepted' | 'truceOffer' | 'truceSigned'
  /** Before a truce is broken. Something about it is slightly wrong: they stop sounding like themselves. */
  | 'breakingWarning'
  | 'attack' | 'gift' | 'giftUnwanted' | 'orderOffer' | 'orderFilled' | 'orderMissed'
  | 'trustUp' | 'trustDown' | 'agentCaught' | 'defeated'
  /** They send help, at trust 5. */
  | 'help';

/** Demands are made in this order. Each asks for more than the one before. */
export interface Demand {
  readonly id: string;
  readonly lines: Variant;
  readonly meet: Reply;
  readonly refuse: Reply;
}
export interface Person {
  readonly speaker: Speaker;
  readonly demands: readonly Demand[];
  readonly says: Readonly<Record<Situation, readonly Variant[]>>;
}

export const PEOPLE: Readonly<Record<Rival, Person>> = {
  kryll: {
    speaker: 'vex',
    demands: [
      {
        id: 'vex-1', lines: ['You have been existing here without a permit.', 'The fee for existing is 40 credits. It covers this month and some of last.'],
        meet: { text: 'Pay for existing', likely: 'Costs 40 credits. Vex trusts us more.', effects: [{ credits: -40 }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Exist anyway', likely: 'Costs 1 trust with Vex, and brings a raid of 2.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 2 } }] },
      },
      {
        id: 'vex-2', lines: ['The court requires 8 crates of greyline, as evidence that you have greyline.', 'It will not be returned. It will have been evidence.'],
        meet: { text: 'Send the evidence', likely: 'Costs 8 greyline, which will not count towards the goal. Vex trusts us more.', effects: [{ crates: { ore: 'greyline', n: -8 } }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Take our word for it', likely: 'Costs 1 trust with Vex, and brings a raid of 2.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 2 } }] },
      },
      {
        id: 'vex-3', lines: ['Your rock casts a shadow on Chelk ground for nine minutes a day.', 'We have measured the shadow. We have priced the shadow. It is 110 credits.'],
        meet: { text: 'Pay for the shadow', likely: 'Costs 110 credits. Vex trusts us more.', effects: [{ credits: -110 }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Keep the shadow', likely: 'Costs 1 trust with Vex, and brings a raid of 3.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 3 } }] },
      },
      {
        id: 'vex-4', lines: ['This court finds that you are digging with intent.', 'The sentence is 15 crates of greyline. You may appeal. The appeal costs 16.'],
        meet: { text: 'Serve the sentence', likely: 'Costs 15 greyline, which will not count towards the goal. Vex trusts us more.', effects: [{ crates: { ore: 'greyline', n: -15 } }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Intend harder', likely: 'Costs 1 trust with Vex, and brings a raid of 3.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 3 } }] },
      },
      {
        id: 'vex-5', lines: ['An inspector will visit. The inspector will remove something, to see if it was holding anything up.', 'Finding out costs 60 credits. Not finding out is not offered.'],
        meet: { text: 'Let the inspector in', likely: 'Costs 60 credits. 2 buildings are damaged. Vex trusts us more.', effects: [{ credits: -60 }, { hurt: 2 }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Bolt the airlock', likely: 'Costs 1 trust with Vex, and brings a raid of 4.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 4 } }] },
      },
      {
        id: 'vex-6', lines: ['The court has fined itself for being lenient with you. You will be paying that too.', 'It is 30 crates of greyline. I am as disappointed as you are.'],
        meet: { text: 'Pay the court\'s fine', likely: 'Costs 30 greyline, which will not count towards the goal. Vex trusts us more.', effects: [{ crates: { ore: 'greyline', n: -30 } }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'Fine the court', likely: 'Costs 1 trust with Vex, and brings a raid of 4.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 4 } }] },
      },
      {
        id: 'vex-7', lines: ['This is the last demand. It is for 350 credits, and it does not say what for.', 'I would like you to notice that I was honest about that.'],
        meet: { text: 'Pay, for whatever it is', likely: 'Costs 350 credits. Vex trusts us more.', effects: [{ credits: -350 }, { trust: { who: 'kryll', n: 1 } }] },
        refuse: { text: 'No. For whatever it is', likely: 'Costs 1 trust with Vex, and brings a raid of 5.', effects: [{ trust: { who: 'kryll', n: -1 } }, { raid: { who: 'kryll', ships: 5 } }] },
      },
    ],
    says: {
      greeting: [
        ['This is Magistrate Vex. State your business. I have already written down what I think it is.'],
        ['The court is in session. The court is always in session. Sit up.'],
        ['You again. I have started a second folder.'],
        ['Speak clearly. Everything you say will be filed, and some of it will be read back to you.'],
      ],
      refused: [
        ['Refused. I see. I shall need a bigger stamp.'],
        ['The court has heard your answer. The court did not care for its tone.'],
        ['Then we will do this with ships. Ships are also a kind of letter.'],
      ],
      accepted: [
        ['Received. Your receipt is attached. A receipt for the receipt will follow.'],
        ['You have complied. I had set the whole afternoon aside for you not to.'],
        ['Correct, and on time. I find that suspicious, but I cannot find a law against it.'],
      ],
      truceOffer: [
        ['The court proposes a truce. It is ninety pages. The word "truce" is on the last one.'],
        ['I am prepared to stop being at war with you. There is a form for it. It has never been used.'],
        ['A truce, captain. You will not shoot. I will not shoot. We will both be very stiff about it.'],
      ],
      truceSigned: [
        ['Signed, sealed and copied nine times. We are now at peace. Do not touch anything.'],
        ['It is done. If you see one of my ships, you may nod.'],
        ['The truce is filed under T. Until today that drawer had a sandwich in it.'],
      ],
      breakingWarning: [
        ['Good morning, captain. No charges today. None at all. How are your children?', 'You have no children. Of course. It was a figure of speech.'],
        ['I have lost your file. It does not matter. I am sure everything in it was fine.'],
        ['The court will be closed for a few days. We are having the, ah, windows done.', 'You need not look outside.'],
      ],
      attack: [
        ['The court is coming to you. Please remain standing, for as long as that is possible.'],
        ['You have been found guilty of the building on the left. The others will be heard shortly.'],
        ['This is a formal visit. You will know it by the holes.'],
      ],
      gift: [
        ['Greyline. With the correct label. On the correct side. ...The court thanks you.'],
        ['This has been logged as evidence of good character. It is a thin folder, but it exists.'],
        ['I may not accept gifts. I have therefore arrested it. It is very nice.'],
      ],
      giftUnwanted: [
        ['Ten crates of something that is not greyline. Was this meant as a threat, or a puzzle?'],
        ['The court returns your gift. It was the wrong shape for the form.'],
        ['I do not know what this is, and I have had to write that down. In ink.'],
      ],
      orderOffer: [
        ['The court wishes to buy {n} crates of greyline within {days} days. It will pay {pay}, and it will count them.'],
        ['An order: {n} greyline, {days} days, {pay} credits. Please deliver it to the side entrance, in silence.'],
        ['We require {n} crates of greyline. The price is {pay}. The deadline is {days} days. The reason is private.'],
      ],
      orderFilled: [
        ['All present. We checked them all, hoping for trouble. There was none.'],
        ['Delivered in full. I have nothing to add, and it is keeping me awake.'],
        ['Your crates have been admitted to the court. They were better behaved than most.'],
      ],
      orderMissed: [
        ['The deadline has passed. I sat by the side entrance. I had brought a chair.'],
        ['No crates. I have drawn an empty box on the form, to show how it felt.'],
        ['You gave your word, and I filed it. Now I have to take it out again.'],
      ],
      trustUp: [
        ['I have moved you from the red folder to the brown folder. Do not celebrate. It is still a folder.'],
        ['The court thinks slightly better of you. It has asked me not to say so.'],
        ['Your last form had a mistake in it. I put it right. I have told nobody, and I would like it to stay that way.'],
      ],
      trustDown: [
        ['I have underlined your name.'],
        ['Your folder is now too thick to close. I have put a brick on it.'],
        ['I defended you yesterday. I have withdrawn it, and apologised to the wall.'],
      ],
      agentCaught: [
        ['We found your agent in the filing room, lost. Everyone is lost in there. They are still under arrest.'],
        ['Your spy signed the visitors\' book. With their own name. I feel we both deserve better.'],
        ['There was a person in my cupboard. They say they work for you. They were very nice about the cupboard.'],
      ],
      defeated: [
        ['The court is... adjourned. Somebody please turn off the lamps.'],
        ['You have won. I shall record it exactly as it happened. That is the worst I can do to either of us.'],
        ['My guards may go home. They have families, and very small desks.'],
      ],
      help: [
        ['You are under attack, and nobody has applied for a permit. Hold on. We are coming to complain.'],
        ['Chelk ships are on their way to you. This is not friendship. It is jurisdiction.'],
        ['I have checked, and there is no rule against helping. I was as surprised as you are.'],
      ],
    },
  },

  hollum: {
    speaker: 'odo',
    demands: [
      {
        id: 'odo-1', lines: ['My friend! A small thing. I told somebody you would lend me 40 credits.', 'I also told him what would happen to you otherwise. I was showing off.'],
        meet: { text: 'Lend him the 40', likely: 'Costs 40 credits. Odo trusts us more.', effects: [{ credits: -40 }, { trust: { who: 'hollum', n: 1 } }] },
        refuse: { text: 'Not today, Odo', likely: 'Costs 1 trust with Odo.', effects: [{ trust: { who: 'hollum', n: -1 } }] },
      },
      {
        id: 'odo-2', lines: ['You know what this belt has? Pirates. Terrible. I know several.', 'For 6 crates of verdite, I could ask them to be somewhere else.'],
        meet: { text: 'Pay the pirates', likely: 'Costs 6 verdite. Odo trusts us more.', effects: [{ crates: { ore: 'verdite', n: -6 } }, { trust: { who: 'hollum', n: 1 } }] },
        refuse: { text: 'We will meet them', likely: 'Costs 1 trust with Odo, and brings a raid of 2.', effects: [{ trust: { who: 'hollum', n: -1 } }, { raid: { who: 'hollum', ships: 2 } }] },
      },
      {
        id: 'odo-3', lines: ['It is my birthday. It is a big one. I have decided what you got me.', 'It is 150 credits. You are too kind. I nearly cried.'],
        meet: { text: 'Happy birthday, Odo', likely: 'Costs 150 credits. Odo trusts us more.', effects: [{ credits: -150 }, { trust: { who: 'hollum', n: 1 } }] },
        refuse: { text: 'It was your birthday in spring', likely: 'Costs 1 trust with Odo, and brings a raid of 3.', effects: [{ trust: { who: 'hollum', n: -1 } }, { raid: { who: 'hollum', ships: 3 } }] },
      },
      {
        id: 'odo-4', lines: ['My friend, I have been let down by somebody I trusted. Me, I think. I owe 9 nightglass.', 'I said you were good for it. I say so many nice things about you.'],
        meet: { text: 'Cover him this once', likely: 'Costs 9 nightglass. Odo trusts us more.', effects: [{ crates: { ore: 'nightglass', n: -9 } }, { trust: { who: 'hollum', n: 1 } }] },
        refuse: { text: 'Say something else about me', likely: 'Costs 1 trust with Odo, and brings a raid of 4.', effects: [{ trust: { who: 'hollum', n: -1 } }, { raid: { who: 'hollum', ships: 4 } }] },
      },
    ],
    says: {
      greeting: [
        ['My friend! You look thin. How is business? Do not tell me. I already know, and I am sorry.'],
        ['There you are! I was saying to someone, where is my favourite customer? They had not heard of you. I was so hurt.'],
        ['Come in, come in. Mind the boxes. They are not boxes.'],
        ['Captain! I have been thinking about you all day. Some of it was even about money.'],
      ],
      refused: [
        ['No? No. That is fine. That is completely fine. I will tell the men not to worry. You worry.'],
        ['You wound me. Here, in the wallet.'],
        ['A no! From you! I shall put it with my other no. I had been so proud of having only one.'],
      ],
      accepted: [
        ['I knew it. I said to my cousin, that one has a heart. He owes me ten credits now.'],
        ['You are family. I mean that. Family pays on time.'],
        ['Beautiful. I will never forget this, or mention the amount.'],
      ],
      truceOffer: [
        ['Let us not fight, my friend. I have seen the prices of ships. I set them.'],
        ['A truce! You stop shooting, I stop being surprised that people are shooting at you.'],
        ['Why are we enemies? I made a list of reasons, and half of them are my fault. Sign here.'],
      ],
      truceSigned: [
        ['Done! We drink to it. You are buying, but it is my glass, so we are even.'],
        ['Peace. I love it. It is so much cheaper, and I can still charge for it.'],
        ['I have put it on my wall. The wall is for sale, but not to you. For you it is a gift, later.'],
      ],
      breakingWarning: [
        ['Captain. How much do I owe you? No, really. I would like to pay it. Today.'],
        ['I was just calling to say hello. No, nothing else. I do not want anything.', 'Is that not strange? I do not want anything.'],
        ['You know I have always told you the exact truth, captain. The exact truth. Good night.'],
      ],
      attack: [
        ['Raiders? Over you? Now? What a dreadful coincidence. What are they flying? Not that I know.'],
        ['I hear you are having some trouble. I hear it will be another ten minutes or so.'],
        ['Those are not my ships. Mine have better paint. ...They used to have better paint.'],
      ],
      gift: [
        ['For me? For nothing? Wait. Let me sit down. What did you do?'],
        ['Oh, my friend. I will treasure it, until I sell it.'],
        ['You did not have to do this. Do you understand? You could have charged me. I am very moved.'],
      ],
      giftUnwanted: [
        ['It is charming. It is... yes. I will find someone who likes that sort of thing.'],
        ['How thoughtful! I had some of this once. I paid a man to take it away.'],
        ['Thank you, my friend. I will put it with the others. The others are also from people I am cross with.'],
      ],
      orderOffer: [
        ['I need {n} {ore} in {days} days. I will pay {pay}. I would pay more, but then you would know I am worried.'],
        ['A favour! Bring me {n} crates of {ore} in {days} days, and I give you {pay}. Do not ask what I am getting.'],
        ['I have sold {n} crates of {ore} that I do not have. It is a talent. {pay} credits, {days} days. Save me.'],
      ],
      orderFilled: [
        ['Every crate! I said you would come through. I said it out loud, in front of a man with a hammer.'],
        ['Perfect. My buyer is happy. His buyer is happy. Somewhere, somebody is paying far too much.'],
        ['You came through! I had already packed a bag. I will unpack the bag. Most of the bag.'],
      ],
      orderMissed: [
        ['It is fine. I explained it to the buyer from under a table.'],
        ['You forgot me. It happens. I have been forgotten by better, for less.'],
        ['My friend, my reputation is ruined. I had just got it back from the cleaners.'],
      ],
      trustUp: [
        ['I told my mother about you. She wants to know what you charge.'],
        ['For you, a special price. It is the normal price. For everybody else it is a special price.'],
        ['I trust you with my life! Not with my keys. But my life, certainly.'],
      ],
      trustDown: [
        ['I am not angry. I am doing sums, and I am doing them loudly.'],
        ['I used to say your name with a smile. Now I say it with a price.'],
        ['It is all right. I will remember this kindly, when I have been paid.'],
      ],
      agentCaught: [
        ['I found somebody in my warehouse. I offered them a job. They said no. That is how I knew they were yours.'],
        ['Your agent is a delight! They ate with us. They did the dishes. They stole a ledger. I want them back.'],
        ['You sent a spy? To me? You could have asked, my friend. I would have lied to you for free.'],
      ],
      defeated: [
        ['All right! All right. You win. Can I interest you in a slightly burnt rock? One owner.'],
        ['I have nothing left, captain. Do not look in the blue boxes.'],
        ['You know what hurts? I would have sold it to you.'],
      ],
      help: [
        ['Somebody is shooting at my favourite customer! I am sending ships. We will talk about money later. Or never. Later.'],
        ['Those ships next to you? Mine. Yes, I admit it. Mark the day.'],
        ['I hired eight good pilots and told them you were rich. Please do not correct them until after.'],
      ],
    },
  },

  grund: {
    speaker: 'elder',
    demands: [
      {
        id: 'elder-1', lines: ['Our children are thirsty. You have ice.', 'Send a tank. 60 credits will do as well.'],
        meet: { text: 'Send the water', likely: 'Costs 60 credits. The Elder trusts us more.', effects: [{ credits: -60 }, { trust: { who: 'grund', n: 1 } }] },
        refuse: { text: 'We need it here', likely: 'Costs 1 trust with the Elder.', effects: [{ trust: { who: 'grund', n: -1 } }] },
      },
      {
        id: 'elder-2', lines: ['Your drill is over a grave. Move it.', 'We will hold the ladder.'],
        meet: { text: 'Move it today', likely: '1 building is damaged in the move. The Elder trusts us more.', effects: [{ hurt: 1 }, { trust: { who: 'grund', n: 1 } }] },
        refuse: { text: 'Keep drilling', likely: 'Costs 1 trust with the Elder.', effects: [{ trust: { who: 'grund', n: -1 } }] },
      },
      {
        id: 'elder-3', lines: ['You sold 10 verdite. It was from a church floor.', 'We would like ten back. Any ten. We will know which way up they go.'],
        meet: { text: 'Send ten back', likely: 'Costs 10 verdite. The Elder trusts us more.', effects: [{ crates: { ore: 'verdite', n: -10 } }, { trust: { who: 'grund', n: 1 } }] },
        refuse: { text: 'It is sold', likely: 'Costs 1 trust with the Elder.', effects: [{ trust: { who: 'grund', n: -1 } }] },
      },
    ],
    says: {
      greeting: [
        ['We hear you.'],
        ['You are loud today. It is all right. It is company.'],
        ['Sit. Say it slowly. There is time.'],
        ['You came back. Few do.'],
      ],
      refused: [
        ['No. We see.'],
        ['We have been told no by a planet. We will manage.'],
        ['Then we remember it. That is all. That is a lot.'],
      ],
      accepted: [
        ['Good.'],
        ['You did as you said. Our young did not believe it. They owe me a stone.'],
        ['Thank you. We do not say it twice, so listen.'],
      ],
      truceOffer: [
        ['Put yours down. We will put ours down. Ours are heavier.'],
        ['We are tired. You are tired. Let us be tired in peace.'],
        ['No paper. We shake hands. Bring gloves.'],
      ],
      truceSigned: [
        ['It is said. It is done.'],
        ['Peace. We have told the children. They have already been over your fence.'],
        ['We have carved it. So that is that.'],
      ],
      breakingWarning: [
        ['Hello, captain, hello! What fine weather, yes? How are the family, how is the dog? Do write. Well! Goodbye!'],
        ['We called to talk about nothing in particular. We have been talking for an hour. We cannot seem to stop.'],
        ['We have forgotten why we called. We forget nothing. No. We mean, what a nice day!'],
      ],
      attack: [
        ['You hit us. It hurt. It will be twice.'],
        ['We did not start this. We have come to finish it, and go home for supper.'],
        ['Move your people out of the tall one. We are about to fall on it.'],
      ],
      gift: [
        ['You brought this. Nobody asked you to. Hm.'],
        ['We have put it where the sun comes in.'],
        ['The last person who gave us something is a street now. We named it.'],
      ],
      giftUnwanted: [
        ['We cannot use this. We will not say so. ...We have said so.'],
        ['It is a kind thought. It is a strange object.'],
        ['The children are throwing it. So it is not wasted.'],
      ],
      orderOffer: [
        ['We need {n} {ore}. We have {pay} credits. {days} days is enough, if you start.'],
        ['{n} crates of {ore}, for {pay}, in {days} days. It is for a roof. There is no rain. We like a roof.'],
        ['Bring {n} {ore} in {days} days. {pay} credits. Leave them by the wall. The wall will thank you.'],
      ],
      orderFilled: [
        ['It is all here. Somebody swept the crates. We saw that.'],
        ['The roof is up. Come and stand under it some time.'],
        ['You kept your word. We kept a chair.'],
      ],
      orderMissed: [
        ['We waited. We are good at it. It was still long.'],
        ['There is no roof. There is a view.'],
        ['You did not come. We ate your share.'],
      ],
      trustUp: [
        ['You dig more quietly now. We noticed.'],
        ['Our young have a word for you. It used to be a different word.'],
        ['When you walk by, we no longer stop talking.'],
      ],
      trustDown: [
        ['We remember yesterday. We remember all of them.'],
        ['The chair is still here. It faces the wall.'],
        ['You broke a small thing. They are all made of small things.'],
      ],
      agentCaught: [
        ['Your friend stood very still among us, painted grey. They sneezed.'],
        ['We found your spy on the third day. We had been feeding them since the first.'],
        ['You could have asked. We would have said nothing, but politely.'],
      ],
      defeated: [
        ['We have lost an entire world before. This problem seems much smaller.'],
        ['Leave us the graves. Take the rest.'],
        ['It is enough. We are sitting down now.'],
      ],
      help: [
        ['You are in trouble. We were passing. We have been passing for two days.'],
        ['Stand behind us. No. Further behind.'],
        ['You swept the crates. We do not forget that either.'],
      ],
    },
  },
};
