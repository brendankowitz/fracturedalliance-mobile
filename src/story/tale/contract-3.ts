/** What contracts 3a and 3b share: the harbour closes, somebody rings, and we have a guest. */
import { spoken, type TaleCall, type TaleTalk } from './types';

/** For whoever did not pick up in contract 3. */
const LATE = { path: '4' } as const, WAITED: TaleTalk = { only: LATE, look: 'sos', ...spoken('odo', { 'sos-waited': 'I rang for a long time. I said to myself, everybody has a busy day sometimes. And then everybody had another one.' }) };

/** The harbour shuts, before anything else is said. */
export const CLOSED: TaleCall = {
  id: '3-closed', who: 'wren', look: 'news', when: 'At the start, before the first call from Marlow',
  news: { of: 'motkaj', headline: 'Uncle Odo', under: 'The harbour is in mourning. It is also closed.' },
  lines: ['He was late for everything. We would give a great deal to wait for him again.', 'The harbour is closed to the other peoples from today. It is for our safety. Each to their own.'],
  replies: [{ text: 'Poor Odo' }],
};

/** He rings, is fetched, and moves in. Whoever never picked up in contract 3 hears from him again in 4, and 5 does not begin without him. */
export const FETCHING: readonly TaleCall[] = [
  {
    id: '3-sos', once: true, look: 'sos', rings: true, when: 'Day 2, once Marlow has said what the job is. Ignored, it rings again after a short while',
    ...spoken('odo', { 'sos-dead': 'My friend. I am told I am dead.', 'sos-fetched': 'I would like to be fetched before it is true.' }),
    plain: 'SOS, on the old rescue channel. Nobody else listens to it.',
    replies: [
      { text: 'I am on my way', deed: 'rescue', after: [{ look: 'sos', ...spoken('odo', { 'sos-kettle': 'Good. I will put the kettle on. ...There is no kettle. Come anyway.' }) }, WAITED] },
      { text: 'Odo? It was on the news!', deed: 'rescue', after: [{ look: 'sos', ...spoken('odo', { 'sos-news': 'I heard it too. No survivors. I was quite upset. Please hurry.' }) }, WAITED] },
    ],
  },
  {
    id: '3-aboard', once: true, only: { guest: true }, look: 'hiding', when: 'As soon as he is safely home on Anvil',
    ...spoken('odo', { 'home-called': 'I did call the harbour, you know. Straight away.', 'home-coming': 'They told me that somebody else was already coming. So I waited. I am not good at it.' }),
    replies: [
      { text: 'Was it Wren?', after: [{ look: 'hiding', ...spoken('odo', { 'home-wren': 'Wren? He told me that help was coming. He would never say that if it were not so.', 'home-seal': 'It was Vex, my friend. The seal was on the order. I heard it on the news.' }) }] },
      { text: 'Who would do this?', after: [{ look: 'hiding', ...spoken('odo', { 'home-vex': 'Vex! The seal was on the order. I heard it on the news.', 'home-chair': 'And I once lent that magistrate a chair.' }) }] },
    ],
  },
  {
    id: '3-mirrel', once: true, only: { guest: true }, who: 'crew', when: 'As soon as that is answered',
    lines: ['Mirrel here, from the dock. He is in your store room, behind the flour. Two of us know. Let us stop there.', 'Somebody at home told them which ship he was on. He will not hear a word about it.', 'And he has opinions. I could not stop him.'],
    plain: 'Odo now has something to say about most decisions. It is only his opinion.',
    // Whoever left him out there is told so, once and kindly.
    replies: [{ text: 'Not a word to anybody', after: [{ who: 'crew', only: LATE, lines: ['He knocked for all that time, captain. He says that it was no trouble. He has said so eleven times.'] }] }],
  },
];

/** It comes early, because everything after it has him in it. */
export const GUEST: readonly TaleCall[] = [
  ...FETCHING,
  {
    id: '3-breathing', once: true, only: { guest: true }, who: 'marlow', when: 'The day after Odo has moved in', lines: ['Just a quick one, captain. Is somebody there with you? I can hear breathing. It is rather generous breathing.'],
    plain: 'Odo says nothing. It costs him a great deal.',
    replies: [
      { text: 'It is only the flour', leaves: '3-flour', after: [{ who: 'marlow', lines: ['Flour. Of course. Do stack it properly. We had a man under a flour stack once.'] }] },
      { text: 'It is only the pipes', after: [{ who: 'marlow', lines: ['Pipes. Lovely. Ours do that too. Ours have been asked to stop.'] }] },
    ],
  },
  {
    id: '3-funeral', once: true, only: { guest: true }, who: 'wren', look: 'news', when: 'Two days after that',
    news: { of: 'motkaj', headline: 'Farewell to Uncle Odo', under: 'All the harbour bells are ringing.' },
    lines: ['I was the first to reach him. I want you to know that. I was there almost at once.', 'He was not alone for long. There was nothing to be done.'],
    odo: 'You hear? He blames himself. He had to stop, there, in the middle.',
    replies: [
      { text: 'Did you hear him arrive?', after: [{ who: 'odo', look: 'hiding', lines: ['A ship did stop outside. I knocked. I had a spanner. Then it went away again.', 'He is a harbour man, my friend. He would not know to listen.'] }] },
      { text: 'It is a good speech', after: [{ who: 'odo', look: 'hiding', lines: ['It is beautiful. I would like to send him some soup. Can one send soup from the dead?'] }] },
    ],
  },
  {
    id: '3-tins', only: { guest: true }, who: 'odo', look: 'hiding', when: 'Four days after that', lines: ['I have put your tins in order, by how much I like them.', 'The beans are at the back, facing the wall. They know why.'],
    replies: [{ text: 'Leave my beans alone' }, { text: 'What did the beans do?', after: [{ who: 'odo', look: 'hiding', lines: ['It was a long time ago, my friend. There was a ferry. There were only beans.'] }] }],
  },
  {
    id: '3-denied', only: { guest: true }, who: 'vex', when: 'Day 24 or later', lines: ['You will have heard what they say this court did. I have answered it once, in writing. Nobody has written back.', 'I do not intend to say it twice.'],
    odo: 'You see? Cold as a fish. I have known fish that were warmer.',
    replies: [
      { text: 'Did you do it?', after: [{ who: 'vex', lines: ['This court signed no such thing. That was once. Good day.'] }] },
      { text: 'I have nothing to say to you', after: [{ who: 'vex', lines: ['That will be noted. It is a common remark at present.'] }] },
    ],
  },
  { id: '3-soup', once: true, only: { guest: true }, who: 'crew', when: 'Day 40 or later', lines: ['Somebody is getting at the soup, captain. Every night. And it comes back tasting better.', 'We have put up a sign. Somebody has corrected the recipe on it.'], replies: [{ text: 'I will look into it' }] },
];
