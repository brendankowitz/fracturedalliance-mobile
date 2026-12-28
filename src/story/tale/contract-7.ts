/** Contract 7: the harbour, and everybody we asked. The choice at its gate, and what follows, are in endings.ts. */
import { PLAY_SIX, SIX_READ } from './contract-6';
import type { Step } from './court';
import { WON_BY_FORCE } from './endings';
import { spoken, type TaleContract } from './types';

const ASKED = { elder: 'asked' } as const, PUSHED = { elder: 'pushed' } as const;

export const CONTRACT_7: TaleContract = {
  id: '7', name: 'The harbour',
  brief: ['Reach the harbour by day 120. Then choose how this ends, and live through it.', 'Everybody you asked will come and help. Nobody you pushed will.'],
  opening: [
    { id: '7-hello', who: 'marlow', look: 'advisor', when: 'At the start', lines: ['That is the harbour ahead, captain. It is the last piece. After that there is nothing left to put off.', 'Day 120, please. I say "please" now. I find that I mean it.'], replies: [{ text: 'Let us go and knock' }] },
    {
      id: '7-wren', who: 'wren', when: 'As soon as the first call is answered', lines: ['You are approaching a closed harbour with a very large rock. I must ask you to turn round.', 'I have never raised my voice in my life, captain. Look how far it has got me.'],
      replies: [{ text: 'We have Odo with us', after: [{ who: 'wren', lines: ['So I have told everybody. A prisoner will say anything, captain, and so will you.', '...Is he eating?'] }] }, { text: 'We only want to talk', after: [{ who: 'wren', lines: ['Everybody does. I have been putting them through for thirty-one years. Nearly all of them.'] }] }],
    },
  ],
  mid: [
    {
      id: '7-empty-hall', only: { ...PUSHED, unheard: SIX_READ }, who: 'odo', when: 'As soon as that is answered', lines: ['The scratched one is clean, my friend. I finished it last night.', 'I had meant to play it to the Elder. This is where they would have sat.'],
      replies: [{ text: 'Play recording six', after: [
        ...PLAY_SIX,
        { who: 'odo', plain: 'It plays in an empty hall. The lamps have been switched off, in a row.', lines: ['That is him. That is how he said it to me. With the little stop in the middle.', 'They could have told everybody whose voice that is. They were the only ones who could. ...It is a very big hall.'] },
      ] }],
    },
    {
      id: '7-empty-chairs', only: { ...PUSHED, heard: SIX_READ }, who: 'odo', when: 'As soon as that is answered', lines: ['They heard it to the end, my friend. They told us whose voice it was. And we pushed them all the same.'],
      plain: 'Their hall is empty. The lamps have been switched off, in a row.', replies: [{ text: 'I know, Odo' }],
    },
    { id: '7-pushed-vex', who: 'vex', only: { vex: 'asked', elder: 'pushed' }, when: 'Day 2 or later', lines: ['You have joined two places without a form. I would overlook the form.', 'You asked me, captain. I had thought that it was a habit.'], replies: [{ text: 'There was no time', after: [{ who: 'vex', lines: ['There was no time that night, either. I stamped it.'] }] }] },
    { id: '7-friend-vex', who: 'vex', only: { vex: 'asked' }, when: 'After the first harbour raid, while the court ships are still beside ours', lines: ['Some of my ships will fly beside you. If anybody asks, you are under arrest.', 'You are being arrested in the direction of the door.'], replies: [{ text: 'I will come quietly' }] },
    { id: '7-friend-elder', who: 'elder', only: ASKED, when: 'After the first harbour raid, while the Elder\'s ships are still beside ours', lines: ['We are here. We brought everyone. Some of us brought chairs.'], replies: [{ text: 'It is good to see you' }] },
    { id: '7-alone-vex', who: 'crew', only: { vex: 'stormed' }, when: 'After the first harbour raid', lines: ['No court ships, captain. We did look. We had left a gap for them.'], replies: [{ text: 'Close the gap' }] },
    { id: '7-alone-elder', who: 'crew', only: PUSHED, when: 'After the second harbour raid', lines: ['There is one lamp on, in one of the Elder\'s ships. A long way behind us. It is not coming any closer.', 'Hobb, who does our lamps, waved one at it. We think that it saw.'], replies: [{ text: 'Leave our lamps on too' }] },
    { id: '7-crew', who: 'crew', when: 'Day 30 or later', lines: ['You can see the old street plan from up here. That was the station. That was a park.', 'Half of us are from down there, you know. We never said. You never asked, and that was kind.'], replies: [{ text: 'Which street was yours?', after: [{ who: 'crew', lines: ['Lamp Street, mostly. The cook says that she was two doors down from a very good bakery. The cook says so every day.'] }] }] },
    {
      id: '7-lamp', who: 'crew', only: PUSHED, when: 'Day 38 or later',
      lines: ['One of the Elder\'s ships is still behind us, captain. Its lamp is very weak now. We think that it has no ember left.', 'We could put some out for it, and fly on. Nobody would have to say anything.'],
      replies: [
        { text: 'Put some out for them', likely: 'Costs 6 ember. It does not bring them back.', effects: [{ crates: { ore: 'ember', n: -6 } }], after: [{ who: 'crew', lines: ['They waited until we were a long way ahead. Then they took it in.', 'The lamp is bright again. It went off and on, once. Hobb says that it was only a loose wire.'] }] },
        { text: 'Our engines need it', likely: 'Costs nothing. They have to manage.', after: [{ who: 'crew', lines: ['Another of their ships has come and towed it home. So they are all right, captain.', 'It is very dark behind us now. Hobb has left our lamp on all the same.'] }] },
      ],
    },
    { id: '7-helion', who: 'helion', when: 'Day 45 or later', lines: ['Helion reminds you that anything found on company time belongs to the company.', 'This includes rocks, ore, recordings, and any feelings about the recordings.'], replies: [{ text: 'I do not work for you' }] },
    { id: '7-odo', who: 'odo', when: 'Day 60 or later', lines: ['I can see my kitchen from here. The light is on, and somebody has tidied it.', 'Do you know what I keep thinking about? He always held my coat. I never once asked him if he was cold.'], replies: [{ text: 'Nearly home, Odo' }] },
    { id: '7-late', who: 'marlow', look: 'advisor', when: 'Day 90 or later, before the harbour is reached', lines: ['Day 120 is not far off, captain. We could always say that we got lost.', 'I once waited for somebody to pick up, and I did not get up and go there. I think about the walk. It was not far.'], replies: [{ text: 'On we go, then' }] },
  ],
  forced: WON_BY_FORCE,
  won: [{ who: 'crew', lines: ['That is that, then. All of it. We thought it would feel bigger.', 'Nobody wants to go to bed. The cook is making pancakes.'] }],
  lost: {
    deadline: [{ who: 'wren', lines: ['It is day 120, captain, and the harbour is still closed. I am glad that we could settle it quietly.', 'Do try again. No. That was politeness. Do not.'] }],
    command: [{ who: 'marlow', look: 'advisor', lines: ['Captain? Captain. Oh, thank goodness. Never mind the building.', 'It is one licence. I had already started writing something nice about you.'] }],
  },
};

/**
 * At the harbour gate, before the choice. We play them what we have, over the loudspeaker, in order: `ifKept` for each of
 * the first four that is still there, and then what everybody has. The more there is, the sooner they waver.
 */
export const AT_THE_GATE: Step = {
  who: 'crew', lines: ['We are at the harbour gate, captain. It is shut. There is a crowd behind it, and nobody is saying anything.', 'Shall we play them what we have?'],
  replies: [{ text: 'Play it to them' }],
};
export const IF_KEPT: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1: 'The countdown. An old man at the gate has taken off his hat. He is counting along.',
  2: 'The engines. Somebody says: "I remember. I felt it in my feet."',
  3: 'The four leaders. They had been told that only the others wanted it.',
  4: 'The engine desk. Nobody moves. Then somebody says: "So they did ask."',
};
export const ALWAYS_PLAYED: Readonly<Record<5 | 6, string>> = {
  5: 'The click. The girl who works the switchboard now has put her hand over her mouth. She knows that click.',
  6: 'The last of it: "No, no. Somebody else is... already coming." They have all gone very quiet. They all know somebody who talks like that.',
};
export const WHAT_THEY_THINK: readonly Step[] = [
  { only: { kept: [4, 4] }, who: 'crew', lines: ['That is the whole set, captain. From the countdown to the east door. Nobody is calling it a trick.'] },
  { only: { kept: [1, 3] }, who: 'crew', lines: ['They are arguing, captain. There are pieces missing, and they want to know why. We said that there was a furnace.'] },
  { only: { kept: [0, 0] }, who: 'crew', lines: ['They say that two bits of old metal could be anything. They ask where the rest is, captain.', 'We all looked at our shoes.'] },
  { only: ASKED, ...spoken('elder', { 'gate-voice': 'We are the ones at the east door. That is his voice. We say so here, in front of everybody.', 'gate-evening': 'Good evening, Wren. You never did send the boats.' }) },
  { only: PUSHED, who: 'crew', lines: ['They say that a voice can be copied. They want somebody who was at that door.', 'We had to tell them that nobody from the east door is speaking to us.'] },
  {
    who: 'wren', lines: ['That is a very old recording. A young man sat at his desk, all night, on his own.', 'Nobody has ever asked how he was.'],
    replies: [{ text: 'How was he, Wren?', after: [{ who: 'wren', lines: ['...He was frightened. Thank you. That will be all.'] }] }, { text: 'Open the gate', after: [{ who: 'wren', lines: ['No. I do not think so. If I open it, they will all come in at once.'] }] }],
  },
  { who: 'odo', lines: ['My own gate. I had a key once. I gave it to him to look after.', 'Whatever you do now, my friend, I am going in through that door. I have been dead for long enough.'] },
];
/** What Marlow says of the choice: with somebody to make the call with us, or with nobody. */
export const THE_CHOICE: Readonly<Record<'both' | 'force', Step>> = {
  both: { who: 'marlow', look: 'advisor', lines: ['There are two ways to do this, captain. One of them is to ring him up, and not put it down again.', 'The other one is a handle. I have sat beside a handle. I would only say that it does not feel like much.'] },
  force: { who: 'marlow', look: 'advisor', lines: ['There is only one way left, captain. I did look for the other one.', 'It was two people, and we pushed them both.'] },
};
