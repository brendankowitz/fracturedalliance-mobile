/**
 * The seven recordings. Together they are the night Concord broke, and the same in every charter.
 * Until the fifth, nobody can know that a call was held back. Until the sixth, nobody hears by whom.
 */
import type { TaleCall } from './types';

/** Who has to be cast for a voice. `desk` is Marlow, thirty-one years ago, behind so much noise that nobody can tell. */
export type OldVoice = 'loudspeaker' | 'child' | 'parent' | 'leader-chelk' | 'leader-hollum' | 'leader-grund' | 'leader-human' | 'desk' | 'harbour' | 'door' | 'shed' | 'lifeboat' | 'odo';
/** Something that can be heard. Without a voice it is only a noise, and stands in brackets. */
export type Heard = { readonly id: string; readonly voice: OldVoice; readonly text: string } | { readonly noise: string };
export interface Recording {
  readonly title: string;
  readonly from: string;
  readonly heard: readonly Heard[];
  readonly after: string;
}
/** How it is written on the screen: what is said in quotes, and what is only heard in brackets. */
export const written = ({ heard }: Pick<Recording, 'heard'>): readonly string[] => heard.map((sound) => ('text' in sound ? `"${sound.text}"` : `[${sound.noise}]`));

const say = (id: string, voice: OldVoice, text: string): Heard => ({ id, voice, text });

export const RECORDINGS: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, Recording>> = {
  1: {
    title: 'Recording one', from: 'The square',
    heard: [
      { noise: 'A very large crowd, enjoying itself.' },
      say('rec-1-count', 'loudspeaker', 'Ten! Nine! Is everybody holding on to something?'),
      say('rec-1-lift', 'child', 'Lift me up. I want to see the sky move.'),
      say('rec-1-up', 'parent', 'There. Hold on to my ears.'),
      say('rec-1-seven', 'loudspeaker', 'Eight! Seven!'),
    ],
    after: 'Thirty-one years ago. They were counting down to something, and they could not wait.',
  },
  2: {
    title: 'Recording two', from: 'The square',
    heard: [
      say('rec-2-one', 'loudspeaker', 'Two! One!'),
      { noise: 'Engines. Very large ones. Under the ground.' },
      say('rec-2-look', 'child', 'It is moving! All the stars are moving!'),
      say('rec-2-feet', 'parent', 'No, love. That is us.'),
    ],
    after: 'Concord was a planet. Planets do not have engines. This one had eight.',
  },
  3: {
    title: 'Recording three', from: 'The leaders\' room',
    heard: [
      say('rec-3-chelk', 'leader-chelk', 'The Chelk say yes. It is in writing.'),
      say('rec-3-hollum', 'leader-hollum', 'The Hollum say yes, and there is soup.'),
      say('rec-3-grund', 'leader-grund', 'The Grund say yes.'),
      say('rec-3-human', 'leader-human', 'And so do we. That makes everybody!'),
      { noise: 'A great deal of clapping. Somebody drops a spoon.' },
    ],
    after: 'They were moving the whole planet to a richer orbit. Everybody had been asked. Everybody said yes.',
  },
  4: {
    title: 'Recording four', from: 'The engine desk',
    heard: [
      say('rec-4-wide', 'desk', 'Engine desk. Number four is pulling a bit wide.'),
      say('rec-4-stop', 'desk', 'Can we stop? I can stop mine. I cannot stop seven.'),
      { noise: 'Nobody answers.' },
      say('rec-4-hello', 'desk', 'Hello? Can we stop, please?'),
      { noise: 'Nobody answers.' },
    ],
    after: 'Somebody asked for it to stop, and only the leaders\' room could. It never answered.',
  },
  5: {
    title: 'Recording five', from: 'The engine desk',
    heard: [
      say('rec-5-through', 'desk', 'I cannot stop seven. It has to come from the leaders\' room. Would you put me through? Quite soon, I think.'),
      { noise: 'A click.' },
      say('rec-5-hello', 'desk', 'Hello? Are you still there?'),
      { noise: 'The line stays open. You can hear somebody breathing.' },
    ],
    after: 'There is a click. So the call did arrive. Somebody picked it up, and it went no further.',
  },
  6: {
    title: 'Recording six', from: 'The east door, lower halls',
    heard: [
      say('rec-6-door', 'door', 'We have water in the lower halls. We have the children on the stairs. We need boats at the east door.'),
      say('rec-6-coming-1', 'harbour', 'Somebody else is already coming.'),
      say('rec-6-thanks', 'door', 'Ah. Thank you.'),
      { noise: 'An hour later.' },
      say('rec-6-ninth', 'door', 'The water is at the ninth stair. We wish only to know that we are not forgotten.'),
      say('rec-6-coming-2', 'harbour', 'No, no. Somebody else is... already coming.'),
    ],
    after: 'They rang at midnight, at one, at two, at three and at four. It is the same polite young voice every time.',
  },
  7: {
    title: 'The whole night', from: 'The harbour switchboard',
    heard: [
      { noise: 'A crowd. Engines. A cheer. A light comes on at the switchboard.' },
      say('rec-7-through', 'desk', 'Could we stop, please? Number four is pulling wide. Would you put me through to the leaders\' room?'),
      say('rec-7-moment', 'harbour', 'One moment.'),
      { noise: 'Nine minutes.' },
      say('rec-7-away', 'desk', 'It is breaking away! Is anybody there? Somebody answer me!'),
      { noise: 'Everything, all at once.' },
      say('rec-7-get-desk', 'shed', 'Harbour! This is the boat shed. Get me the engine desk, now!'),
      say('rec-7-not-1', 'harbour', 'The engine desk is not answering.'),
      say('rec-7-get-them', 'desk', 'The leaders\' room! Did you get them?'),
      say('rec-7-not-2', 'harbour', 'I rang at once. They are not answering.'),
      say('rec-7-door', 'door', 'We need boats at the east door.'),
      say('rec-7-coming-1', 'harbour', 'Somebody else is already coming.'),
      say('rec-7-thirty', 'lifeboat', 'This is the lifeboat. Lifeboat has room for thirty. Please advise.'),
      say('rec-7-coming-2', 'harbour', 'Somebody else is already coming.'),
      say('rec-7-wait', 'lifeboat', 'Thank you. Lifeboat will wait.'),
      { noise: 'Morning. A door. Somebody puts down a bowl.' },
      say('rec-7-ring', 'odo', 'Did anybody ring, lad?'),
      say('rec-7-down', 'harbour', 'The lines were down.'),
      say('rec-7-good-lad', 'odo', 'You stayed at your desk all night. Good lad.'),
    ],
    after: 'He held back one call. Then he was afraid that somebody would find out, and he held back all the others.',
  },
};

/** What Marlow says of each of the first four, because head office has told them to. */
export const FURNACE: Readonly<Record<1 | 2 | 3 | 4, readonly string[]>> = {
  1: ['Old scrap! Do pop it in the furnace, captain. Head office has a client who pays for every one that is burned.'],
  2: ['Another one? The furnace again, please. I asked who the client was. They said "a client".'],
  3: ['Another bit of old metal, captain! You do find them.', 'Pop it in the furnace. The client is very keen, and pays by the piece.'],
  4: ['Ah. That one. It is badly scratched, I should think. I would not listen to it.', 'Do burn it, please. ...I am only reading out what it says here.'],
};

/** What is said a day after the third was burned or kept, and further down, the fourth. */
export const ABOUT_THREE: readonly TaleCall[] = [
  {
    id: 'rec-3-kept', once: true, who: 'odo', look: 'hiding', when: 'After recording 3 was kept, as contract 4 begins', lines: ['That was my soup! "And there is soup." I was at the back, with the pot.', 'Everybody was so happy, my friend. I had forgotten that part.'],
    replies: [{ text: 'It sounded like good soup' }],
  },
  {
    id: 'rec-3-burned', once: true, who: 'odo', look: 'hiding', when: 'After recording 3 was burned, as contract 4 begins', lines: ['You burned it? It had my soup on it.', 'No, no. It is your furnace. I only thought that it would be nice to hear them all again.'],
    replies: [{ text: 'I am sorry, Odo' }],
  },
];
export const ABOUT_FOUR: readonly TaleCall[] = [
  {
    id: 'rec-4-kept', once: true, who: 'marlow', when: 'After recording 4 was kept, as contract 5 begins', lines: ['You kept that one. No, that is quite all right.', 'It is only that I know how it goes. Shall we talk about ore?'],
    replies: [{ text: 'Are you all right, Marlow?', after: [{ who: 'marlow', lines: ['Lovely, thank you. Nobody has asked for a while.'] }] }, { text: 'Let us talk about ore' }],
  },
  {
    id: 'rec-4-burned', once: true, who: 'marlow', when: 'After recording 4 was burned, as contract 5 begins', lines: ['The client says thank you for the furnace. I say it too.', 'I had thought that I would feel lighter. Shall we talk about ore?'],
    replies: [{ text: 'Let us talk about ore' }],
  },
];
