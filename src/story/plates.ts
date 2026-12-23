/** The flight recorder of Concord, in seven pieces. Read truths.ts first: it explains what plates 5 and 6 must do. */
import type { TruthId } from './types';

export interface Plate {
  readonly title: string;
  readonly lines: readonly string[];
  readonly after: string;
}
export interface Cleared {
  readonly suspect: TruthId;
  /** Shown beside the crossed-out name. */
  readonly because: string;
}
export interface Evidence extends Plate {
  readonly clears: readonly [Cleared, Cleared];
}

/** The same in every charter. So in every truth, whoever is on the engine desk rings, and nobody ever answers. */
export const PLATES: Readonly<Record<1 | 2 | 3 | 4, Plate>> = {
  1: { title: 'Plate one', lines: ['"...eight. Seven. Six."', '"Is everybody holding on to something?"', '"Five. Four."'], after: 'A scorched piece of a flight recorder, thirty-one years old. The rest is burned away.' },
  2: { title: 'Plate two', lines: ['"Two. One."', '[Engines. Very large ones. Under the ground.]', '"Oh, that is lovely. Look at that. The whole sky is moving."'], after: 'Concord was a planet. Planets do not have engines.' },
  3: { title: 'Plate three', lines: ['"The Kryll vote yes." "The Hollum vote yes, and there are sandwiches."', '"The Grund say yes." "And so do we. That makes four."', '[Applause. Somebody drops a sandwich.]'], after: 'Helion built the engines, to carry Concord to a richer orbit. Four leaders said everyone had agreed.' },
  4: { title: 'Plate four', lines: ['"This is the engine desk. Engine four is pulling wide. I would like to stop, please."', '"Hello? I would like to stop, please."', '[Nobody answers. Somebody takes a kettle off the heat.]'], after: 'So somebody was in the room. The engines kept burning.' },
};

/**
 * Plates 5 and 6. Between them they leave two names: the right one, and the false trail.
 *
 * Neither plate confesses. The right one's habit is heard from a voice nobody names, and the false trail is seen
 * doing something that looks bad and was not. Plate 7 says what both of them were really about.
 */
export const EVIDENCE: Readonly<Record<TruthId, Readonly<Record<5 | 6, Evidence>>>> = {
  engineer: {
    5: {
      title: 'Plate five',
      lines: ['"Can the pilot not turn us round?" "The pilot has tried four times. Nothing happens."', '"Did Odo get off?" "Odo? He is having a nap. He bought himself a return ticket."', '"Did the court send the order back?" "Vex had it before supper. I have not looked at what it says."'],
      after: 'The pilot was trying to go back, and Odo thought he was coming home. Nobody had looked at what Vex wrote.',
      clears: [
        { suspect: 'family', because: 'The pilot tried four times to turn back.' },
        { suspect: 'seller', because: 'Odo bought a return ticket. He did not know.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"The Grund vote was real. Nine to one for yes. I watched the stones go in."', '"And the core? Is it worth something to Helion?" "No. The book says people live there."', '"Could nobody have stopped it?" "There is a handle on the desk. The desk kept ringing up to ask if it might."', '"This envelope is for what you heard in engine four. You did not hear it." "...Lovely. Thank you."'],
      after: 'The Grund meant their yes, and Helion saw no money in the core. There was a handle, and nobody pulled it.',
      clears: [
        { suspect: 'vote', because: 'The Grund really did vote yes, nine to one.' },
        { suspect: 'prospectus', because: 'Helion\'s book had no price for the core.' },
      ],
    },
  },
  clerk: {
    5: {
      title: 'Plate five',
      lines: ['"Who is on the engine desk?" "Engineer Pell. Marlow is downstairs with the loudspeaker, counting."', '"And the Grund?" "They said yes. I held the bowl. My arms still hurt."', '"The order to carry on has gone to the court." "They are very busy tonight."', '"Is there a seat left on the last ship?" "Ask Odo. He has the list. He has gone very quiet."'],
      after: 'Marlow only did the counting, and the Grund did vote yes. It was a long night, with a lot of paper in it.',
      clears: [
        { suspect: 'engineer', because: 'The engineer was called Pell. Marlow had the loudspeaker.' },
        { suspect: 'vote', because: 'The Grund really did vote yes. Somebody held the bowl.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"Everything Helion owns is on Concord. If it breaks, we are ruined too."', '"The pilot is begging to turn back." "Not without a new order."', '"There is a warning in with that." "How long is it?" "Two pages." "I have no time for a page two. Leave it there."', '"Odo! Why are you still on the dock?" "Me? No reason. Go, go."'],
      after: 'Helion had everything to lose, and the pilot begged to stop. There had been a warning.',
      clears: [
        { suspect: 'prospectus', because: 'Helion stood to lose everything it owned.' },
        { suspect: 'family', because: 'The pilot begged to turn back.' },
      ],
    },
  },
  seller: {
    5: {
      title: 'Plate five',
      lines: ['"Has Vex stamped the order?" "Vex has not seen it. It is still in my bag."', '"What is in the core, anyway?" "No idea. Helion has never looked. It is booked for spring."', '"And the Grund?" "The Elder said yes for them. It took a long time to come out."', '[Somewhere noisy.] "Where do I put my case?" "On your knee. And sit near the door."'],
      after: 'Vex never saw the order, and Helion never looked at the core. Somebody was giving good advice.',
      clears: [
        { suspect: 'clerk', because: 'The order never reached Vex.' },
        { suspect: 'prospectus', because: 'Helion had never looked at the core.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"The engine desk is asking for somebody. Anybody." "We are shut. Are you coming? Sit near the door."', '"Marlow, stop counting and fetch Engineer Pell!" "Pell is on the roof. Pell is waving both arms."', '"The pilot is turning back!" "Good!" "The pilot says the wheel has come off."', '"The Grund have gone home and shut the doors. I knocked. Nobody would look at me."'],
      after: 'Marlow was counting, and the pilot was turning. The engine desk asked for help, and somebody would not open up.',
      clears: [
        { suspect: 'engineer', because: 'The engineer was called Pell. Marlow was counting.' },
        { suspect: 'family', because: 'The pilot did turn back. The wheel came off.' },
      ],
    },
  },
  vote: {
    5: {
      title: 'Plate five',
      lines: ['"Engineer Pell wants to know who keeps shouting." "That is only Marlow. Marlow has the loudspeaker."', '"Odo, get on the ship!" "My ticket is for Thursday. What is the hurry?"', '"Is that the right number?" "I counted." "Only, you do not look very well."'],
      after: 'Marlow only had the loudspeaker, and Odo had no idea. Somebody was asked about a number.',
      clears: [
        { suspect: 'engineer', because: 'The engineer was called Pell. Marlow had the loudspeaker.' },
        { suspect: 'seller', because: 'Odo was booked for Thursday. He did not know.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"Vex has read every line, and sent it back with a question." "Has anybody answered it?"', '"Helion has just built nine hundred houses here. Of course we want it in one piece."', '"Where is the pilot?" "Not in the cabin. The wheel is going round by itself."', '"You could still say something." "I counted. It is done. Go and get your coat."'],
      after: 'Vex read it all and asked a question, and Helion had just built houses. Nobody was at the wheel.',
      clears: [
        { suspect: 'clerk', because: 'Vex read every line, and asked a good question.' },
        { suspect: 'prospectus', because: 'Helion had just built nine hundred houses there.' },
      ],
    },
  },
  prospectus: {
    5: {
      title: 'Plate five',
      lines: ['"Odo is off the ship again. He gave his seat to a woman with a goose."', '"Did the Grund really say yes?" "I have the stones here. My pockets are full of yes."', '"Who was that by the engines?" "Somebody with a clipboard. They had gone very pale."', '"Have you seen my book?" "It is open at page forty." "Then shut it, please."'],
      after: 'Odo gave his seat away, and the Grund meant what they said. Somebody walked away from the engines.',
      clears: [
        { suspect: 'seller', because: 'Odo gave his own seat away.' },
        { suspect: 'vote', because: 'The Grund really did vote yes. The stones are there.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"Vex says stop. Vex has written it four times and underlined it."', '"The pilot is trying to turn back." "And?" "The wheel is locked. I did not know it had a lock."', '"The engine desk will not stop ringing." "Let it ring. Where is page forty? ...Yes. We carry on."'],
      after: 'Vex ordered a stop, and the pilot tried to turn. Somebody looked something up first.',
      clears: [
        { suspect: 'clerk', because: 'Vex ordered them to stop, four times.' },
        { suspect: 'family', because: 'The pilot tried to turn back. The wheel was locked.' },
      ],
    },
  },
  family: {
    5: {
      title: 'Plate five',
      lines: ['"Vex has read all of it and stamped an order to stop. Yes, to stop!"', '"The Grund are shouting at the hall. They did vote yes. They would like to vote again."', '"Has anybody told Helion?" "Helion asked what it would cost to stop. I had no number."', '"Is it meant to shake like this?" "Steady as soup. Sit down, you are making it worse."'],
      after: 'Vex said stop, and the Grund had voted in good faith. Helion was asking about money.',
      clears: [
        { suspect: 'clerk', because: 'Vex read it all, and ordered them to stop.' },
        { suspect: 'vote', because: 'The Grund really did vote yes.' },
      ],
    },
    6: {
      title: 'Plate six',
      lines: ['"This is Engineer Pell. I have Marlow here with the loudspeaker. Can anybody hear us? Stop!"', '"Odo has opened all the gates. No tickets. He is lifting people on by the collar."', '"Helion is on the other line." "What do they want?" "They want to know who is paying for the fuel."', '"If I stop her now, she stops hard, and people are asleep down there. Ten more minutes, and I can do it gently."'],
      after: 'Pell shouted, Marlow held the loudspeaker, and Odo gave every seat away. Somebody wanted ten more minutes.',
      clears: [
        { suspect: 'engineer', because: 'The engineer was called Pell. Marlow held the loudspeaker.' },
        { suspect: 'seller', because: 'Odo let everybody on for nothing.' },
      ],
    },
  },
};

/** Plate 7, the whole night. It answers the kettle on plate 4, and explains the false trail. In `family`, Marlow explains that in the reveal. */
export const WHOLE_NIGHT: Readonly<Record<TruthId, Plate>> = {
  engineer: {
    title: 'The whole night',
    lines: [
      'Before supper, the order comes back from Vex. "I am not halfway through this. Give me one more hour." Nobody reads the note.',
      '"Is everybody holding on to something? Three. Two. One. Oh, that is lovely." That is Marlow, counting.',
      '"Engine four is pulling wide. I would like to stop, please." That is Marlow too.',
      'Marlow puts the kettle on, for something to do. There is nobody else in the room.',
      'Nobody answers. There is a red handle on the desk. Marlow looks at it, and rings again.',
      '[Everything, all at once.]',
      'Afterwards, a man from Helion brings an envelope. "You did ask. Nobody can say you did not ask."',
    ],
    after: 'Marlow asked if they might stop, and nobody answered. Their hand was beside the handle the whole time.',
  },
  clerk: {
    title: 'The whole night',
    lines: [
      '"Three. Two. One. Oh, that is lovely." A temp called Marlow, on the loudspeaker.',
      '"Engine four is pulling wide," says Engineer Pell. "I would like to stop, please."',
      '"Nobody answers," says Pell. "I have written it down. It is in with the order for the court, on page two."',
      'Vex takes the kettle off the heat. Something is ringing. It is past midnight. The queue is out of the door.',
      '[A stamp. It takes less than a second.]',
      '"The order says carry on." "Then they must have read it. They are very thorough."',
      'Odo gives a stranger his place on the last ship. "Go, go. I missed it. It happens."',
    ],
    after: 'Vex stamped it unread. Every form since then has been read, and read again.',
  },
  seller: {
    title: 'The whole night',
    lines: [
      'It is noon. "There is a crack in engine four, Odo. Tell somebody." "Of course, my friend. Of course."',
      'It is three. The Grund put their white stones in the bowl. We said yes, they sing. We said yes.',
      'It is six. The price of a seat goes up. The six o\'clock waits for more people.',
      '"Three. Two. One. Oh, that is lovely," says a temp called Marlow. The Grund feel the floor move, and shut their doors.',
      '"I would like to stop, please," says Engineer Pell, on every line there is. Nobody answers. The last one is a ticket window.',
      'Odo takes his kettle off the heat. He lets it ring.',
      'A boy comes running. "The engine desk wants to stop! Nobody else will answer!"',
      '"Not yet," says Odo. "The six o\'clock is not full. Tell them we are shut."',
      '[Everything, all at once.] "Sit near the door," Odo is saying. "Near the door, near the door."',
    ],
    after: 'Odo knew by noon. He saved everybody who could pay.',
  },
  vote: {
    title: 'The whole night',
    lines: [
      'In a stone hall, the Grund drop pebbles in a bowl. White for yes. Black for no. The bowl is nearly all black.',
      'Everyone goes home. The Elder stays to count.',
      '"The Grund say yes," says the Elder, to a room full of sandwiches.',
      '"I would like to stop, please," says Engineer Pell. Engine four has no crew. They had voted no.',
      'The call comes to the hall. The Elder takes a kettle off the heat, and does not answer.',
      'In the cabin, the wheel has stopped working. The pilot leaves it, and goes to carry people out.',
      '[Everything, all at once.]',
      'The pilot brings forty people out of the smoke, and goes back in. That name is yours. They all owe it.',
    ],
    after: 'The Elder was afraid the Grund would be left behind. So they told one lie, once.',
  },
  prospectus: {
    title: 'The whole night',
    lines: [
      'It is a year before. "What is it worth as it is?" "Rent, mostly." "And in pieces?" "Turn to page forty, sir."',
      '"Three. Two. One. Oh, that is lovely." A temp called Marlow, with a microphone. They never forget that sound.',
      '"Engine four is pulling wide. I would like to stop, please," says Engineer Pell.',
      'A man from Helion takes his kettle off the heat. "Did you hear something?" he says. "No, sir."',
      '"The court says stop!" "Noted." "The pilot is turning back!" "Lock the wheel."',
      '[Everything, all at once.]',
      '"Well," says the man from Helion. He turns to page forty-one.',
    ],
    after: 'Helion did not set out to break a world. It only noticed what one would fetch, and stopped trying not to.',
  },
  family: {
    title: 'The whole night',
    lines: [
      '"Three. Two. One. Oh, that is lovely," says a temp called Marlow.',
      '"Engine four is pulling wide," says Engineer Pell. "I would like to stop, please."',
      'In the cabin, the pilot takes a kettle off the heat, and lets it ring. "Stop hard, and the sea comes loose. Gently, now."',
      '"The court says stop! Pell says stop!" "Then who holds her? I have her. Steady as soup."',
      '"You have a child down there." "I know. That is why I am not letting go."',
      '[Everything, all at once.]',
      'A ferry comes in low over the smoke. It has room for one more, and it is a small one.',
    ],
    after: 'The pilot was your parent. They were wrong, and they were holding on for you.',
  },
};
