/** Contract 3, either way: the harbour closes, somebody rings, and we have a guest. */
import { spoken, type TaleCall, type TaleContract } from './types';

/** The harbour shuts, before anything else is said. */
const CLOSED: TaleCall = {
  id: '3-closed', who: 'wren', look: 'news', when: 'At the start, before the first call from Marlow',
  news: { of: 'odo', headline: 'Uncle Odo', under: 'The harbour is in mourning. It is also closed.' },
  lines: ['He was late for everything. We would give a great deal to wait for him again.', 'The harbour is closed to the other peoples from today. It is for our safety. Each to their own.'],
  replies: [{ text: 'Poor Odo' }],
};

/** He rings, is fetched, and moves in. It comes early, because everything after it has him in it. */
const GUEST: readonly TaleCall[] = [
  {
    id: '3-sos', look: 'sos', rings: true, when: 'Day 2, once Marlow has said what the job is. Ignored, it rings again after a short while',
    ...spoken('odo', { 'sos-dead': 'My friend. I am told I am dead.', 'sos-fetched': 'I would like to be fetched before it is true.' }),
    replies: [
      { text: 'I am on my way', deed: 'rescue', after: [{ look: 'sos', ...spoken('odo', { 'sos-kettle': 'Good. I will put the kettle on. ...There is no kettle. Come anyway.' }) }] },
      { text: 'Odo? It was on the news!', deed: 'rescue', after: [{ look: 'sos', ...spoken('odo', { 'sos-news': 'I heard it too. No survivors. I was quite upset. Please hurry.' }) }] },
    ],
  },
  {
    id: '3-aboard', look: 'hiding', when: 'As soon as he is safely home on Anvil',
    ...spoken('odo', { 'home-called': 'I did call the harbour, you know. Two days ago.', 'home-coming': 'They told me that somebody else was already coming. So I waited. I am not good at it.' }),
    replies: [
      { text: 'Was it Wren?', after: [{ look: 'hiding', ...spoken('odo', { 'home-wren': 'Wren? He told me that help was coming. He would never say that if it were not so.', 'home-seal': 'It was Vex, my friend. The seal was on the order. I heard it on the news.' }) }] },
      { text: 'Who would do this?', after: [{ look: 'hiding', ...spoken('odo', { 'home-vex': 'Vex! The seal was on the order. I heard it on the news.', 'home-chair': 'And I once lent that magistrate a chair.' }) }] },
    ],
  },
  {
    id: '3-mirrel', who: 'crew', when: 'As soon as that is answered',
    lines: ['Mirrel here, from the dock. He is in your store room, behind the flour. Two of us know. Let us stop there.', 'Somebody at home told them which boat he was on. He will not hear a word about it.', 'And he has opinions. I could not stop him.'],
    plain: 'Odo now has something to say about most decisions. It is only his opinion.',
    replies: [{ text: 'Not a word to anybody' }],
  },
  {
    id: '3-breathing', who: 'marlow', when: 'The day after Odo has moved in', lines: ['Just a quick one, captain. Is somebody there with you? I can hear breathing. It is rather generous breathing.'],
    plain: 'Odo says nothing. It costs him a great deal.',
    replies: [
      { text: 'It is only the flour', after: [{ who: 'marlow', lines: ['Flour. Of course. Do stack it properly. We had a man under a flour stack once.'] }] },
      { text: 'It is only the pipes', after: [{ who: 'marlow', lines: ['Pipes. Lovely. Ours do that too. Ours have been asked to stop.'] }] },
    ],
  },
  {
    id: '3-funeral', who: 'wren', look: 'news', when: 'Two days after that',
    news: { of: 'odo', headline: 'Farewell to Uncle Odo', under: 'All the harbour bells are ringing.' },
    lines: ['I was the first to reach him. I want you to know that. I was there almost at once.', 'He was not alone for long. There was nothing to be done.'],
    odo: 'You hear? He blames himself. He had to stop, there, in the middle.',
    replies: [
      { text: 'Did you hear him arrive?', after: [{ who: 'odo', look: 'hiding', lines: ['A ship did stop outside. I knocked. I had a spanner. Then it went away again.', 'He is a harbour man, my friend. He would not know to listen.'] }] },
      { text: 'It is a good speech', after: [{ who: 'odo', look: 'hiding', lines: ['It is beautiful. I would like to send him some soup. Can one send soup from the dead?'] }] },
    ],
  },
  {
    id: '3-tins', who: 'odo', look: 'hiding', when: 'Four days after that', lines: ['I have put your tins in order, by how much I like them.', 'The beans are at the back, facing the wall. They know why.'],
    replies: [{ text: 'Leave my beans alone' }, { text: 'What did the beans do?', after: [{ who: 'odo', look: 'hiding', lines: ['It was a long time ago, my friend. There was a boat. There were only beans.'] }] }],
  },
  {
    id: '3-denied', who: 'vex', when: 'Day 24 or later', lines: ['You will have heard what they say this court did. I have answered it once, in writing. Nobody has written back.', 'I do not intend to say it twice.'],
    odo: 'You see? Cold as a fish. I have known fish that were warmer.',
    replies: [
      { text: 'Did you do it?', after: [{ who: 'vex', lines: ['This court signed no such thing. That was once. Good day.'] }] },
      { text: 'I have nothing to say to you', after: [{ who: 'vex', lines: ['That will be noted. It is a common remark at present.'] }] },
    ],
  },
  { id: '3-soup', who: 'crew', when: 'Day 40 or later', lines: ['Somebody is getting at the soup, captain. Every night. And it comes back tasting better.', 'We have put up a sign. Somebody has corrected the recipe on it.'], replies: [{ text: 'I will look into it' }] },
];

export const CONTRACT_3A: TaleContract = {
  id: '3a', name: 'Unclaimed',
  brief: ['Settle a rock with nightglass, and ship 20 crates of it by day 130.', 'The harbour\'s scouts are looking too.'],
  opening: [
    CLOSED,
    { id: '3a-hello', who: 'marlow', when: 'As soon as that is answered', lines: ['I am so sorry about your neighbour, captain. He rang me once by mistake. He wanted the fish market. He asked how I was.', 'Now. Head office has seen a nightglass vase, and they all want one. That is 20 crates by day 130. Find a rock that has some.'], replies: [{ text: 'Where do I look?' }] },
    { id: '3a-scout', who: 'marlow', when: 'As soon as that is answered', lines: ['Open Scan, and drag from Anvil to anywhere dark. Late Fee will go and have a look.', 'It is a very brave ship. It has to be. Have you seen it?'], replies: [{ text: 'Sending it out' }] },
  ],
  mid: [
    ...GUEST,
    {
      id: '3a-map', who: 'wren', when: 'Day 16 or later, when a harbour scout first passes ours', lines: ['One of my scouts has passed one of yours. I have asked them not to wave. It was taking up time.', 'We are looking for the same rock. I can sell you a copy of our map. It is 60 credits. It used to be 40.'],
      odo: 'Sixty! But he has to be careful, with me gone. I was the one who was careless.',
      replies: [
        { text: 'Buy the map', likely: 'Costs 60 credits. 2 rocks light up.', effects: [{ credits: -60 }, { scan: 2 }] },
        { text: 'We will find our own way', likely: 'Costs nothing. His scouts go on looking, and do not wave.', effects: [] },
      ],
    },
    { id: '3a-found', who: 'crew', when: 'Nightglass is first seen on the map', lines: ['Found it, captain. Violet, all along one side. It is very pretty and there is no air.', 'Send settlers over. They will want housing, air, water and power, same as here.'], replies: [{ text: 'On it' }] },
    { id: '3a-settled', who: 'crew', when: 'The second rock is settled', lines: ['We are down! There is not much here. Somebody has already named the big stone Steve.', 'If there is no ice, send a freighter with water. Raiders do like a freighter, so watch it.'], replies: [{ text: 'Say hello to Steve' }] },
    {
      id: '3a-offer', who: 'wren', when: 'The first nightglass is in store', lines: ['The harbour will take 4 crates of nightglass, at 120 credits for the four. My predecessor would have said 160.', 'He is not here to say it. I am sorry. That was meant kindly.'],
      odo: 'I would have said 160. I would have paid it in spring. But I would have said it.',
      replies: [
        { text: 'Sell him 4', likely: 'Costs 4 nightglass, which will not count towards the goal. Brings 120 credits.', effects: [{ crates: { ore: 'nightglass', n: -4 } }, { credits: 120 }] },
        { text: 'These are for the goal', likely: 'Costs nothing. Wren thanks you for your time.', effects: [] },
      ],
    },
    { id: '3a-late', who: 'marlow', when: 'Day 95 or later, with fewer than 10 nightglass shipped', lines: ['No hurry, captain! Well, some hurry. Day 130 is closer than it looks from there.', 'The hauler comes every 12 days, so do count haulers, not days.'], replies: [{ text: 'Understood' }] },
  ],
  won: [{ who: 'marlow', lines: ['20 crates of nightglass! Head office has its vase.', 'They have put it in a cupboard, for safety. You did beautifully, captain.'] }],
  lost: {
    deadline: [{ who: 'marlow', lines: ['Day 130, captain, and no vase. That is one licence.', 'The harbour found some. It has sent us a photograph of it, and a bill for the photograph.'] }],
    command: [{ who: 'crew', lines: ['Command is gone, captain. We are all on the other rock, sitting on Steve.', 'Mirrel brought a very large sack of flour across. It coughs.'] }],
  },
};

export const CONTRACT_3B: TaleContract = {
  id: '3b', name: 'The long haul',
  brief: ['Fill three special orders before they run out.', 'Every buyer wants a different ore, and the losers remember.'],
  opening: [
    CLOSED,
    { id: '3b-hello', who: 'marlow', when: 'As soon as that is answered', lines: ['I am so sorry about your neighbour, captain. He rang me once by mistake. He wanted the fish market. He asked how I was.', 'Now. You have customers! Fill three of their orders before they run out. They pay better than the hauler, most days.'], replies: [{ text: 'Show me the orders' }] },
    { id: '3b-how', who: 'marlow', when: 'The first order arrives', lines: ['Each order wants so many crates of one ore by a certain day. Crates you give one buyer, no other buyer gets.', 'I find it helps to decide early who you are going to upset.'], replies: [{ text: 'Understood' }] },
  ],
  mid: [
    ...GUEST,
    {
      id: '3b-wren', who: 'wren', when: 'The harbour\'s order has 10 days left', lines: ['This is the harbour, about our order. You have ten days. I do not wish to hurry you. I wish to mention it.', 'If you are short, I can advance you 40 credits. I should have to think a little less of you.'],
      odo: 'An advance? From my harbour? I only ever gave soup.',
      replies: [
        { text: 'It is on its way', likely: 'Costs nothing. Wren writes down that you said so.', effects: [] },
        { text: 'I will take the 40', likely: 'Brings 40 credits. Costs 1 trust with Wren. If that leaves him at 0, the harbour\'s ships come for us.', effects: [{ credits: 40 }, { trust: { who: 'hollum', n: -1 } }] },
      ],
    },
    { id: '3b-one', who: 'marlow', when: 'The first order is filled', lines: ['One down! They have written a thank-you note. It is mostly about the packing.', 'Two more, captain. Watch the days left on each. They do not wait for the hauler, and nor should you.'], replies: [{ text: 'Noted' }] },
    { id: '3b-elder', who: 'elder', when: 'The Elder\'s order is open and another buyer\'s was filled first', lines: ['You filled another order before ours. We saw it go by.', 'We are not in a hurry. But we did see it go by.'], replies: [{ text: 'Yours is next' }] },
    { id: '3b-last', who: 'crew', when: 'Two orders are filled', lines: ['One order left. We have lined the crates up by the door, with bows on.', 'The bows were the cook\'s idea. So was the singing.'], replies: [{ text: 'Keep the bows' }] },
  ],
  won: [{ who: 'marlow', lines: ['Three orders, three happy customers! Well. Three customers.', 'You have a talent for this. Do be careful. Head office promotes people for less.'] }],
  lost: {
    deadline: [{ who: 'marlow', lines: ['The orders have run out, captain, and so have the buyers. That is one licence.', 'The harbour has sent back an empty box, and charged us for the box.'] }],
    command: [{ who: 'crew', lines: ['Command is gone, captain. We saved the crates, the bows and the cook.', 'Mirrel saved a very large sack of flour. It thanked her.'] }],
  },
};
