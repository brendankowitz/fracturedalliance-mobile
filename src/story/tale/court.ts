/**
 * The turn in the middle of the story, at the end of contract 5. Asked, Vex opens the door and Odo walks in. Stormed,
 * we stand in an empty court and read it by ourselves. Either way it ends the same: Odo understands, and Marlow speaks up.
 *
 * It is played from top to bottom, leaving out what is not `only` for this charter. Every line has a lasting name.
 */
import { spoken, type Only, type TaleReply, type TaleTalk } from './types';

export type Step =
  /** Somebody speaks. Without replies, a tap goes on. */
  | (TaleTalk & { readonly replies?: readonly TaleReply[] })
  /** A recording is played. */
  | { readonly recording: 5 | 6 | 7; readonly only?: Only }
  /** Something to read: a page of the record. */
  | { readonly page: { readonly title: string; readonly lines: readonly string[] }; readonly only?: Only };

const ASKED = { only: { vex: 'asked' } } as const, STORMED = { only: { vex: 'stormed' } } as const;

export const COURT: readonly Step[] = [
  // Asked: the orders, the copies, and who comes in.
  {
    ...ASKED, ...spoken('vex', { 'court-paper': 'You have brought paper. To me. Sit down. That chair is for you.', 'court-mine': 'That is my seal. That is my wording. That is not my order.' }),
    replies: [
      { text: 'Then where is the copy?', after: [{ ...ASKED, ...spoken('vex', { 'court-copy': 'We keep a copy of everything. One moment.', 'court-no-copy': '...There is no copy. Then it was never sent from here. Somebody has borrowed my name.' }) }] },
      { text: 'Everybody says it was you', after: [{ ...ASKED, ...spoken('vex', { 'court-everybody': 'Yes. Every day. So I looked for our copy, to see if they were right. I was afraid that they were.', 'court-none': 'There is no copy. It was never sent from here.' }) }] },
    ],
  },
  { ...ASKED, plain: 'The door opens. He was told to wait outside.', ...spoken('odo', { 'court-blew': 'Then who blew me up?' }) },
  { ...ASKED, ...spoken('vex', { 'court-dead': 'You are dead. I have the certificate.', 'court-speech': 'I had written a speech. They sent my ship back at the harbour gate. It was four pages.' }) },
  { ...ASKED, ...spoken('odo', { 'court-pages': 'You wrote four pages? About me?', 'court-cards': 'I sent you a card every new year. Thirty-one cards. You never wrote back.' }) },
  { ...ASKED, ...spoken('vex', { 'court-wrote': 'I wrote to you every new year. I kept the copies.', 'court-angry': 'I thought that you were too angry to answer.' }) },
  {
    ...ASKED, plain: 'Neither of them knows what to say.', ...spoken('odo', { 'court-post': 'The post is slow. And there is that gap behind the shelf. ...It would have to be a very big gap.' }),
    replies: [{ text: 'Who runs the post, Odo?', after: [{ ...ASKED, plain: 'Odo looks at the floor.', ...spoken('vex', { 'court-downstairs': 'There is a record of that night. It is downstairs. I have never read it.' }) }] }],
  },
  {
    ...ASKED, ...spoken('vex', { 'court-stamp': 'I was a clerk. I stamped the order to carry on. A witness may not read the evidence in their own case.', 'court-neutral': 'You were nowhere near. I have waited thirty-one years for somebody who was nowhere near.' }),
    replies: [{ text: 'I will go down and read it' }],
  },

  // Stormed: nobody is there to shout at.
  { ...STORMED, plain: 'The court is empty. Everybody left by the side entrance. A lamp is burning downstairs.', ...spoken('odo', { 'storm-tidy': 'Where is everybody? I had a whole speech. I had hand movements.' }) },
  { ...STORMED, ...spoken('odo', { 'storm-chair': 'There is a chair here with a label on it. It says: "For the captain. Should they ever come."' }) },
  { ...STORMED, ...spoken('odo', { 'storm-letters': 'Here is a shelf of letters. To me. One for every new year. I never had one of them.', 'storm-gap': '...That is not a gap behind a shelf, is it?' }) },
  {
    ...STORMED, ...spoken('odo', { 'storm-copies': 'Here are the copies. Every order for thirty-one years. They are in such good order that I could cry.', 'storm-mine': 'Mine is not here. Vex would never lose one. ...Vex never sent it.' }),
    replies: [{ text: 'Come downstairs, Odo' }],
  },

  // The record. From here on it is nearly the same for everybody.
  { recording: 5 },
  { page: { title: 'The record of that night', lines: ['Harbour switchboard. Engine desk, for the leaders\' room. Received. Never connected.', 'Lower halls, east door, for boats. Received. Never connected.', 'Answer given: "Somebody else is already coming." Again at one. Again at two, at three and at four.'] } },
  {
    ...ASKED, ...spoken('vex', { 'court-signature': 'Is it my signature that did it?' }),
    replies: [{ text: 'No. The call never reached you', after: [{ ...ASKED, ...spoken('vex', { 'court-no': '...No.', 'court-thanks': 'I see. Thank you. This court is adjourned for one minute. Please look at something else.' }) }] }],
  },
  { ...spoken('odo', { 'turn-words': '"Somebody else is already coming."', 'turn-wreck': 'That is what he told me. In the wreck. Those words.', 'turn-once': 'And he was there "almost at once". He was. I had not called anybody yet.' }) },
  {
    plain: 'Odo sits down.', ...spoken('odo', { 'turn-twenty': 'He was twenty. I came in from the boats, and he was still at his desk. I gave him soup.', 'turn-good-lad': 'I said, "Good lad."' }),
    replies: [
      { text: 'You could not have known', after: [spoken('odo', { 'turn-asked': 'I could have asked him why the stove was full of ash. I did see it. I was tired.' })] },
      { text: 'I am so sorry, Odo', after: [spoken('odo', { 'turn-funeral': 'He wept at my funeral. I was so sorry for him. I wanted to send soup.' })] },
    ],
  },
  { ...STORMED, ...spoken('odo', { 'storm-sure': 'I told you that it was Vex. I told you every day. You only believed a friend.', 'storm-innocent': 'We took the door off, and there was nobody bad behind it.' }) },

  // Marlow has been on the line the whole time.
  {
    ...spoken('marlow', { 'marlow-listening': 'Captain? It is only me. The line was open. I have been listening. One is not supposed to.', 'marlow-client': 'Our client\'s address is the harbour. I thought it was Odo.' }),
    replies: [{ text: 'Then who have I been working for?', after: [spoken('marlow', { 'marlow-wren': 'For Wren. Since the day you arrived. So have I.' })] }],
  },
  { only: { kept: [4, 4] }, ...spoken('marlow', { 'marlow-kept-all': 'All that old metal was your evidence, and I asked you to burn it. You never burned one.', 'marlow-kept-thanks': 'You never do as I ask. Thank goodness.' }) },
  { only: { kept: [1, 3] }, ...spoken('marlow', { 'marlow-kept-some': 'All that old metal was your evidence, and I asked you to burn it. Some of it you did.', 'marlow-kept-rest': 'Look after the rest, captain. Please do not ask me where to put it.' }) },
  { only: { kept: [0, 0] }, ...spoken('marlow', { 'marlow-kept-none': 'All that old metal was your evidence, and I asked you to burn it. You did. Every piece.', 'marlow-kept-sorry': 'You were very quick about it, too. I remember saying "lovely".' }) },
  {
    look: 'advisor', ...spoken('marlow', { 'marlow-resigned': 'There. I have resigned. I was not asked to. It was lovely.', 'marlow-books': 'I could do your books. I know where all the money is. I was the one hiding it from you.' }),
    replies: [{ text: 'Welcome aboard, Marlow' }],
  },
  { look: 'advisor', ...spoken('marlow', { 'marlow-fish': 'Is that Odo with you? ...That was never flour. Hello, Odo. Did you ever find the fish market?' }) },
  { ...spoken('odo', { 'odo-fish': 'It was you! You sounded so tired! ...No. I never found it. I had such a nice talk instead.' }), replies: [{ text: 'Let us go home' }] },
];


/** A few days later: what has become of the gunship, for whoever never met it, and for whoever did. */
export const GUNSHIP: readonly TaleTalk[] = [
  { who: 'vex', only: { path: '5b', vex: 'asked' }, lines: ['I flew out to the gunship myself, and showed the crew which of their orders were false. It was most of them.', 'It has come home. It is very embarrassed. It has filled in the form.'] },
  { who: 'crew', only: { path: '5b', vex: 'stormed' }, lines: ['Nobody went out to the gunship, captain. It has drifted off, past the ice, with its lamps on.', 'People say they have seen it. People say it waved.'] },
  { who: 'vex', only: { path: '5a', vex: 'asked' }, lines: ['The crew of the Contempt of Court have written to apologise to you. In alphabetical order.', 'I have written to them. I said that they had obeyed the seal, and that I would rather they had rung.'] },
  { who: 'crew', only: { path: '5a', vex: 'stormed' }, lines: ['The gunship\'s crew would like to go home, captain. We told them that the court is shut.', 'They have asked if they may stay. One of them can make bread.'] },
];
