/** The three things that threaten everyone at once. In each, old enemies will sign a truce. */
import type { Talk } from './types';

export type CrisisId = 'caretakers' | 'tide' | 'recall';
export interface Crisis {
  readonly id: CrisisId;
  readonly name: string;
  readonly about: string;
  /** Days ahead, while there is still time to get ready. */
  readonly warning: readonly Talk[];
  readonly arrival: readonly Talk[];
  /** One from each rival, offering a truce for as long as it lasts. */
  readonly truce: readonly Talk[];
  readonly middle: readonly Talk[];
  /** The round goes on after either. */
  readonly end: { readonly held: readonly Talk[]; readonly lost: readonly Talk[] };
}

export const CRISES: Readonly<Record<CrisisId, Crisis>> = {
  caretakers: {
    id: 'caretakers', name: 'The caretakers',
    about: 'Concord\'s repair machines wake up and start putting the planet back together, with your rock in it.',
    warning: [
      { who: 'crew', lines: ['Something swept the landing pad last night. It was not us. It was very thorough.', 'It has put a small flag in the ground. The flag says "Piece 4,071".'] },
      { who: 'marlow', lines: ['Those will be Concord\'s old repair machines, captain. I thought they had been switched off.', 'So did the switch, apparently.'] },
    ],
    arrival: [
      { who: 'crew', lines: ['They are here. Hundreds of them. They are very polite, and they are carrying glue.', 'They want us to hold still.'] },
      { who: 'elder', lines: ['They are mending it. After all this time, they are mending it.', 'It will not hold. We would like it to. It will not.'] },
    ],
    truce: [
      { who: 'vex', lines: ['Tribunal has been tidied. My desk is now facing the wall. A truce, captain. At once.'] },
      { who: 'odo', lines: ['They sorted my warehouse! By who it belongs to! We must stand together, my friend.'] },
      { who: 'elder', lines: ['They do not know that people live here now. Nobody told them. Let us tell them together.'] },
    ],
    middle: [
      { who: 'crew', lines: ['They fixed the airlock. Then they fixed it shut. We have had words.', 'One of them has started following the cook about. The cook has named it Gerald.'] },
      { who: 'marlow', lines: ['They have a list, captain. They are putting everything back where it was at midnight.', 'You were not there at midnight. That is rather the problem.'] },
    ],
    end: {
      held: [
        { who: 'crew', lines: ['They have stopped. The last one swept its own footprints and switched itself off.', 'Gerald is still in the kitchen. Nobody has said anything.'] },
        { who: 'elder', lines: ['They left one street finished. The lamps work. Come and walk down it.'] },
      ],
      lost: [
        { who: 'crew', lines: ['They have gone, and we are extremely tidy. Half of what we own is in one box, in order of size.', 'The hauler could not find the door. We have put the mess back, so it knows it is us.'] },
      ],
    },
  },
  tide: {
    id: 'tide', name: 'The great tide',
    about: 'The belt begins to fall inward, and every rock must burn its engines or be lost.',
    warning: [
      { who: 'crew', lines: ['Dropped a spanner this morning. It fell sideways.', 'We have moved the stew to flatter ground.'] },
      { who: 'elder', lines: ['The stones are leaning. They leaned like this once before.', 'You will want engines. You will want ember. Begin now.'] },
    ],
    arrival: [
      { who: 'marlow', lines: ['Small update, captain. The belt appears to be falling into the middle.', 'Do burn your engines, if you have them. If you do not have them, do get some!'] },
      { who: 'crew', lines: ['Everything loose is rolling towards the sun side. The cook is nailed down.', 'By request.'] },
    ],
    truce: [
      { who: 'vex', lines: ['The court has ordered the belt to stop falling. It is in contempt. Until it obeys, we have a truce.'] },
      { who: 'odo', lines: ['I am selling ember at cost, my friend. At cost! Do you see how frightened I am?'] },
      { who: 'elder', lines: ['There is no side to be on. There is only down. Burn with us.'] },
    ],
    middle: [
      { who: 'crew', lines: ['We are holding. Just about. If the engines stop, so does everything else.', 'Somebody has painted "THIS WAY UP" on the canteen. It helps.'] },
      { who: 'odo', lines: ['I passed a rock today going the other way. It had a lamp on it. Nobody home, I think.', 'I waved, my friend. You have to wave.'] },
    ],
    end: {
      held: [
        { who: 'crew', lines: ['The spanner fell down. Straight down! We have dropped it nine times now. Everybody wants a go.'] },
        { who: 'vex', lines: ['The belt has complied. I shall not press charges. The truce may stay a while. I had got used to the quiet.'] },
      ],
      lost: [
        { who: 'crew', lines: ['We slid a long way down before it stopped. The hauler flew past, looking for us. We waved.', 'The floor is a wall now. We have moved the pictures.'] },
      ],
    },
  },
  recall: {
    id: 'recall', name: 'The recall',
    about: 'Helion decides the belt is no longer worth the paperwork and sends a fleet to close it.',
    warning: [
      { who: 'helion', lines: ['Helion thanks you for thirty-one years of custom. This belt is being discontinued.', 'Please stand clear of your homes.'] },
      { who: 'marlow', lines: ['That was a recorded message, captain. I recorded it. I thought it was for a toaster.', 'There is a fleet. I would build something, if I were you. Quite a lot of something.'] },
    ],
    arrival: [
      { who: 'helion', lines: ['The closing team has arrived. You may notice some closing.', 'Please rate your experience before the airlock is removed.'] },
      { who: 'crew', lines: ['Helion ships. Same logo as on our mugs.', 'We have turned the mugs round.'] },
    ],
    truce: [
      { who: 'vex', lines: ['Nobody may close this belt without a hearing. I have not finished with any of you. Truce.'] },
      { who: 'odo', lines: ['If they close the belt, who will I rob? Trade with! Who will I trade with? I am in, my friend.'] },
      { who: 'elder', lines: ['We have been moved once. We will not be moved again. Stand here, beside us.'] },
    ],
    middle: [
      { who: 'marlow', lines: ['They have asked me to talk you into leaving. Do leave, captain. There, job done.', 'I am off duty now. Shoot the big one.'] },
      { who: 'helion', lines: ['Your call is important to us. You are currently being shot at in the order in which you called.'] },
    ],
    end: {
      held: [
        { who: 'helion', lines: ['Helion is pleased to announce that the belt will stay open. This was always the plan.'] },
        { who: 'marlow', lines: ['They have gone, captain. They have left me the paperwork.', 'I find I have put it in the furnace. It is rather fun, is it not?'] },
      ],
      lost: [
        { who: 'helion', lines: ['The belt is now closed. The closing team has gone to lunch. Thank you for your patience.'] },
        { who: 'crew', lines: ['They tied a ribbon across the landing pad, sent the hauler away and went home.', 'We have cut the ribbon. We are open. The cook made a small speech.'] },
      ],
    },
  },
};
