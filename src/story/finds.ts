/**
 * Strange things scouts turn up. The crew tell them.
 *
 * Every choice gives up something another choice has. `likely` names every cost before it is paid.
 * Finds with `startable: false` are later steps, reached only through `next`.
 */
import type { Effect } from './types';

export type FindArt =
  | 'find-ferry' | 'find-playground' | 'find-hum' | 'find-garden' | 'find-vault'
  | 'find-signal' | 'find-wreck' | 'find-cache' | 'find-stranger' | 'find-ruin';

export interface Choice {
  readonly text: string;
  readonly likely: string;
  readonly effects: readonly Effect[];
  /** The next step, and how many days later it turns up. */
  readonly next?: { readonly find: string; readonly days: number };
}
export interface Find {
  readonly id: string;
  readonly title: string;
  readonly art: FindArt;
  readonly lines: readonly string[];
  readonly choices: readonly Choice[];
  /** Whether it can turn up by itself. */
  readonly startable: boolean;
  /** Whether it can turn up in a quick game. */
  readonly quick: boolean;
}

export const FINDS: readonly Find[] = [
  // The ferry, in three steps.
  {
    id: 'ferry', title: 'A ferry with its lights on', art: 'find-ferry', startable: true, quick: false,
    lines: ['A Concord ferry, drifting, every window lit. Nobody has paid that bill in thirty-one years.', 'Somebody aboard is still selling tickets.'],
    choices: [
      { text: 'Buy a ticket', likely: 'Costs 20 credits. We go aboard.', effects: [{ credits: -20 }], next: { find: 'ferry-window', days: 4 } },
      { text: 'Tow it home for parts', likely: 'Brings 90 credits. The lights go out.', effects: [{ credits: 90 }] },
      { text: 'Leave it lit', likely: 'Costs nothing. The Elder will hear of it, and trust us more.', effects: [{ trust: { who: 'grund', n: 1 } }] },
    ],
  },
  {
    id: 'ferry-window', title: 'The ticket window', art: 'find-ferry', startable: false, quick: false,
    lines: ['It is a machine. It has sold one ticket since Concord broke, and that was ours.', 'It would like to know if we want a window seat.'],
    choices: [
      { text: 'Window, please', likely: 'The ferry starts its engines. We find out where it goes.', effects: [], next: { find: 'ferry-list', days: 8 } },
      { text: 'Ask for a refund', likely: 'Brings 20 credits, and 40 more by mistake.', effects: [{ credits: 60 }] },
    ],
  },
  {
    id: 'ferry-list', title: 'The last stop', art: 'find-ferry', startable: false, quick: false,
    lines: ['The ferry stops where its harbour used to be, opens its doors, waits ten minutes and goes round again.', 'There is a list of everyone it carried that night. It is longer than the ferry.'],
    choices: [
      { text: 'Send everyone the list', likely: 'Costs 40 credits in postage. Families come looking, and 3 people stay.', effects: [{ credits: -40 }, { people: 3 }] },
      { text: 'Read it for clues', likely: 'It may say something about that night.', effects: [{ plateHint: true }] },
      { text: 'Keep it running', likely: 'Costs 40 credits in lamps. 3 rocks on its route light up.', effects: [{ credits: -40 }, { scan: 3 }] },
    ],
  },

  // The playground.
  {
    id: 'playground', title: 'A playground', art: 'find-playground', startable: true, quick: false,
    lines: ['Swings, a roundabout, and a slide. Under the slide is the best seam on the rock.', 'Nobody has said anything. They have all just stopped working.'],
    choices: [
      { text: 'Mine under the slide', likely: 'Brings 8 nightglass, if there is room for it all. 2 people leave. Costs 1 trust with the Elder.', effects: [{ crates: { ore: 'nightglass', n: 8 } }, { people: -2 }, { trust: { who: 'grund', n: -1 } }] },
      { text: 'Fence it off', likely: 'Costs 30 credits, for the fence and some paint.', effects: [{ credits: -30 }], next: { find: 'playground-swings', days: 12 } },
      { text: 'Move the slide first', likely: 'Brings 3 nightglass. It takes all week and everybody helps.', effects: [{ crates: { ore: 'nightglass', n: 3 } }] },
    ],
  },
  {
    id: 'playground-swings', title: 'Somebody on the swings', art: 'find-playground', startable: false, quick: false,
    lines: ['There are footprints by the swings this morning. Small ones, and one very large pair.', 'The large pair has been on the slide. The slide is a different shape now.'],
    choices: [
      { text: 'Mend the slide', likely: 'Costs 30 credits. Word gets around, and 3 people arrive.', effects: [{ credits: -30 }, { people: 3 }] },
      { text: 'Leave out a bigger slide', likely: 'Costs 80 credits. The Elder will pretend not to know, and trust us more.', effects: [{ credits: -80 }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Say nothing, and wave', likely: 'Costs nothing. They leave a crate of ember by the gate.', effects: [{ crates: { ore: 'ember', n: 1 } }] },
    ],
  },

  // The hum, in three steps.
  {
    id: 'hum', title: 'A rock that hums', art: 'find-hum', startable: true, quick: true,
    lines: ['The rock hums. One low note. The ore here comes away twice as fast.', 'The canteen spoons have started to hum too.'],
    choices: [
      { text: 'Dig', likely: 'Costs 60 credits in earplugs. Our mines dig double for 40 days, if we can stand it that long.', effects: [{ credits: -60 }, { rich: true }], next: { find: 'hum-louder', days: 10 } },
      { text: 'Hum back', likely: 'Costs an evening. It might be somebody.', effects: [], next: { find: 'hum-answer', days: 6 } },
      { text: 'Sell recordings of it', likely: 'Brings 80 credits. It is oddly good to sleep to.', effects: [{ credits: 80 }] },
    ],
  },
  {
    id: 'hum-louder', title: 'It hums louder', art: 'find-hum', startable: false, quick: true,
    lines: ['It is two notes now. Cups walk off tables. A wall has cracked, in tune.', 'We could stuff something in the hole. We did look for a better plan.'],
    choices: [
      { text: 'Keep digging', likely: 'Our mines go on digging double until the 40 days are up. 2 buildings are damaged.', effects: [{ hurt: 2 }] },
      { text: 'Stuff it with bedding', likely: 'It settles down, and our mines stop digging double. We all sleep on the floor.', effects: [{ rich: false }] },
    ],
  },
  {
    id: 'hum-answer', title: 'It hums back', art: 'find-hum', startable: false, quick: true,
    lines: ['We hummed the first half of a song. This morning it hummed the second half.', 'It got a note wrong. We think it was being polite about ours.'],
    choices: [
      { text: 'Teach it another', likely: 'Costs nothing. 2 singers move in.', effects: [{ people: 2 }] },
      { text: 'Ask it where the ore is', likely: 'It hums louder in the right direction. 2 rocks light up.', effects: [{ scan: 2 }] },
    ],
  },

  // The garden.
  {
    id: 'garden', title: 'A garden, still growing', art: 'find-garden', startable: true, quick: true,
    lines: ['A cracked dome full of beans, roses and one furious marrow. Somebody planted this in rows.', 'There is a stone bench. It is sized for someone very heavy.'],
    choices: [
      { text: 'Move it home', likely: 'Brings a tank of air. The bench does not fit.', effects: [{ tank: 'air' }] },
      { text: 'Tell the Elder whose it was', likely: 'Costs nothing. The Elder will trust us more.', effects: [{ trust: { who: 'grund', n: 1 } }] },
      { text: 'Look for the gardener', likely: 'Costs 20 credits in fuel.', effects: [{ credits: -20 }], next: { find: 'garden-gardener', days: 8 } },
    ],
  },
  {
    id: 'garden-gardener', title: 'The gardener', art: 'find-garden', startable: false, quick: true,
    lines: ['She is ninety. She left the garden for an afternoon, and then there was no planet.', 'She has one question, and it is about the marrow.'],
    choices: [
      { text: 'Bring her to live with us', likely: 'Brings 1 person and a tank of air. She has notes on our life dome.', effects: [{ people: 1 }, { tank: 'air' }] },
      { text: 'Take her back to it', likely: 'Costs 40 credits. The Elder will trust us more, and she sends 4 crates of ember.', effects: [{ credits: -40 }, { trust: { who: 'grund', n: 1 } }, { crates: { ore: 'ember', n: 4 } }] },
    ],
  },

  // The vault, in four steps.
  {
    id: 'vault', title: 'A vault with four locks', art: 'find-vault', startable: true, quick: false,
    lines: ['A sealed vault. Four locks, one for each people. Our key was under the mat.', 'The other three will want a conversation.'],
    choices: [
      { text: 'Start with Vex', likely: 'Costs nothing yet. There will be a form.', effects: [], next: { find: 'vault-vex', days: 5 } },
      { text: 'Sell it as it is', likely: 'Brings 80 credits. Odo loves a mystery he can resell.', effects: [{ credits: 80 }] },
    ],
  },
  {
    id: 'vault-vex', title: 'The second key', art: 'find-vault', startable: false, quick: false,
    lines: ['Vex has the Kryll key in a drawer, in an envelope, in another envelope.', 'The deposit is 50 credits. Nobody has ever paid it. Nobody has ever got that far down the form.'],
    choices: [
      { text: 'Pay the deposit', likely: 'Costs 50 credits.', effects: [{ credits: -50 }], next: { find: 'vault-keys', days: 6 } },
      { text: 'Give Vex our key instead', likely: 'It ends here. Vex will trust us more.', effects: [{ trust: { who: 'kryll', n: 1 } }] },
    ],
  },
  {
    id: 'vault-keys', title: 'The third key, and the fourth', art: 'find-vault', startable: false, quick: false,
    lines: ['Odo is wearing his key as a necklace. The Elder is using theirs as a doorstop.', 'Both will come, if the other one is not told until they arrive.'],
    choices: [
      { text: 'Invite them both', likely: 'Costs 40 credits in snacks. Odo and the Elder will be in one room.', effects: [{ credits: -40 }], next: { find: 'vault-open', days: 6 } },
      { text: 'Let Odo buy us out', likely: 'Brings 130 credits. We never find out what is in it.', effects: [{ credits: 130 }] },
    ],
  },
  {
    id: 'vault-open', title: 'Four keys', art: 'find-vault', startable: false, quick: false,
    lines: ['Four keys, four turns. Inside is a dinner table laid for four, and a very old bottle.', 'There is a card. "For when we are speaking again."'],
    choices: [
      { text: 'Pour four glasses', likely: 'Costs nothing. Vex, Odo and the Elder will trust us more.', effects: [{ trust: { who: 'kryll', n: 1 } }, { trust: { who: 'hollum', n: 1 } }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Look under the tablecloth', likely: 'Brings papers from the last night, and the 5 nightglass holding them down. Costs 1 trust with Odo, who saw.', effects: [{ plateHint: true }, { unlock: 'archive' }, { crates: { ore: 'nightglass', n: 5 } }, { trust: { who: 'hollum', n: -1 } }] },
    ],
  },

  // The distress call, in three steps.
  {
    id: 'distress', title: 'Someone else\'s distress call', art: 'find-signal', startable: true, quick: false,
    lines: ['A call for help. It is thirty-one years old. It has only just reached us.', 'It is in our own ship\'s voice. Late Fee says it has never seen that message before.'],
    choices: [
      { text: 'Follow it back', likely: 'Costs 30 credits in fuel.', effects: [{ credits: -30 }], next: { find: 'distress-source', days: 7 } },
      { text: 'Answer it', likely: 'Costs nothing. Somebody else hears us, and 1 person joins.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'distress-source', title: 'Where the call began', art: 'find-wreck', startable: false, quick: false,
    lines: ['A dock, snapped in half. There is a painted outline on the floor where a ship was kept.', 'The outline is Late Fee, with a different name. Late Fee has gone very quiet.'],
    choices: [
      { text: 'Look for the logbook', likely: 'Costs 20 credits in torches.', effects: [{ credits: -20 }], next: { find: 'distress-logbook', days: 5 } },
      { text: 'Take the spare parts', likely: 'Brings 70 credits in parts. Late Fee would like to leave now.', effects: [{ credits: 70 }] },
    ],
  },
  {
    id: 'distress-logbook', title: 'The ship\'s old name', art: 'find-wreck', startable: false, quick: false,
    lines: ['It was a lifeboat. It flew eleven trips that night, and called for help on the twelfth.', 'Helion bought it at auction. Late Fee is what was owed on the dock.'],
    choices: [
      { text: 'Tell the crew', likely: 'Costs nothing. 2 people it carried come to see it, and stay.', effects: [{ people: 2 }, { unlock: 'archive' }] },
      { text: 'Read the twelfth trip', likely: 'It says something about that night.', effects: [{ plateHint: true }] },
    ],
  },

  // Letters, in two steps.
  {
    id: 'letters', title: 'The post', art: 'find-cache', startable: true, quick: false,
    lines: ['Nine sacks of letters, posted the day before Concord broke. All stamped. All late.', 'The top one just says "See you tomorrow, bring the good hat".'],
    choices: [
      { text: 'Deliver them', likely: 'Costs 50 credits in fuel. It is the right day for it.', effects: [{ credits: -50 }], next: { find: 'letters-reply', days: 12 } },
      { text: 'Read them for clues', likely: 'It feels wrong. It may say something about that night.', effects: [{ plateHint: true }] },
      { text: 'Hand them to Odo', likely: 'Odo will charge for delivery, and trust us more.', effects: [{ trust: { who: 'hollum', n: 1 } }] },
    ],
  },
  {
    id: 'letters-reply', title: 'A reply', art: 'find-cache', startable: false, quick: false,
    lines: ['Forty people have written back. One has sent a hat.', 'Several ask if we do parcels.'],
    choices: [
      { text: 'We do parcels now', likely: 'Brings 120 credits, and a great many parcels.', effects: [{ credits: 120 }] },
      { text: 'Ask them to visit', likely: 'Brings 4 people. They bring their own cups.', effects: [{ people: 4 }] },
    ],
  },

  // The child's map, in two steps.
  {
    id: 'map', title: 'A treasure map', art: 'find-cache', startable: true, quick: true,
    lines: ['A map in crayon. There is an X, a dragon, and a warning about somebody called Tobias.', 'The coastline is accurate. We checked it against the crater.'],
    choices: [
      { text: 'Follow it', likely: 'Costs 20 credits. We watch out for Tobias.', effects: [{ credits: -20 }], next: { find: 'map-treasure', days: 6 } },
      { text: 'Use it as a map', likely: 'It is better than ours. 2 rocks light up.', effects: [{ scan: 2 }] },
    ],
  },
  {
    id: 'map-treasure', title: 'X marks the spot', art: 'find-cache', startable: false, quick: true,
    lines: ['A biscuit tin. Inside: a marble, a tooth, a very good lump of nightglass and a note.', '"Tobias, if you are reading this, put it back."'],
    choices: [
      { text: 'Put it back', likely: 'Costs nothing. The crew talk about it for weeks. 2 people join.', effects: [{ people: 2 }] },
      { text: 'We are not Tobias', likely: 'Brings 3 nightglass. We leave the tooth.', effects: [{ crates: { ore: 'nightglass', n: 3 } }] },
    ],
  },

  // Odo's parcel, in two steps.
  {
    id: 'parcel', title: 'A parcel for Odo', art: 'find-cache', startable: true, quick: true,
    lines: ['A crate, addressed to Uncle Odo. It says "Fragile", "This Way Up" and "Not Mine".', 'It is ticking. Not fast.'],
    choices: [
      { text: 'Send it on', likely: 'Costs 10 credits in postage. Odo will trust us more.', effects: [{ credits: -10 }, { trust: { who: 'hollum', n: 1 } }] },
      { text: 'Open it', likely: 'Costs 1 trust with Odo. We find out.', effects: [{ trust: { who: 'hollum', n: -1 } }], next: { find: 'parcel-open', days: 1 } },
      { text: 'Report it to Vex', likely: 'Costs 1 trust with Odo. Vex will trust us more.', effects: [{ trust: { who: 'hollum', n: -1 } }, { trust: { who: 'kryll', n: 1 } }] },
    ],
  },
  {
    id: 'parcel-open', title: 'It was a clock', art: 'find-cache', startable: false, quick: true,
    lines: ['It is a clock. It is Odo\'s grandmother\'s clock. It has a photograph of her on it, looking at us.', 'There is also some verdite packed round it, which is certainly his.'],
    choices: [
      { text: 'Mend it and send it on', likely: 'Costs 30 credits. Odo forgives us, and trusts us more.', effects: [{ credits: -30 }, { trust: { who: 'hollum', n: 2 } }] },
      { text: 'Keep the packing', likely: 'Brings 5 verdite. The clock goes in the canteen. It is always right.', effects: [{ crates: { ore: 'verdite', n: 5 } }] },
    ],
  },

  // The telescope, in two steps.
  {
    id: 'telescope', title: 'A telescope', art: 'find-ruin', startable: true, quick: true,
    lines: ['An observatory with no roof, which it says is an improvement. The telescope still turns.', 'It has been pointing at one spot for thirty-one years.'],
    choices: [
      { text: 'Turn it to the belt', likely: 'Loses the old spot. 4 rocks light up.', effects: [{ scan: 4 }] },
      { text: 'Look where it points', likely: 'Costs 30 credits, to power the lens.', effects: [{ credits: -30 }], next: { find: 'telescope-spot', days: 4 } },
      { text: 'Sell the lens', likely: 'Brings 70 credits. It never sees again.', effects: [{ credits: 70 }] },
    ],
  },
  {
    id: 'telescope-spot', title: 'The spot', art: 'find-ruin', startable: false, quick: true,
    lines: ['It points at where Concord was going. The richer orbit. The good one.', 'It is empty and very pretty. A few rocks got there without us.'],
    choices: [
      { text: 'Send somebody to look', likely: 'Costs 40 credits. They bring back 5 nightglass.', effects: [{ credits: -40 }, { crates: { ore: 'nightglass', n: 5 } }] },
      { text: 'Let everyone have a look', likely: 'Costs nothing. People queue all night, and 2 people stay.', effects: [{ people: 2 }] },
    ],
  },

  // The stranger's claim, in two steps.
  {
    id: 'claim', title: 'Somebody already lives here', art: 'find-stranger', startable: true, quick: true,
    lines: ['A man in a deckchair says this is his rock. He has a deed. It is written on a deckchair.', 'He is prepared to be reasonable.'],
    choices: [
      { text: 'Pay him rent', likely: 'Costs 30 credits. He folds the deckchair, to think it over.', effects: [{ credits: -30 }], next: { find: 'claim-landlord', days: 10 } },
      { text: 'Offer him a job', likely: 'Brings 1 person. He brings the chair.', effects: [{ people: 1 }] },
      { text: 'Report him to Vex', likely: 'Vex will trust us more. He gets a very long letter.', effects: [{ trust: { who: 'kryll', n: 1 } }] },
    ],
  },
  {
    id: 'claim-landlord', title: 'A good landlord', art: 'find-stranger', startable: false, quick: true,
    lines: ['The man in the deckchair is back. He has mended our airlock and complained about the noise.', 'He says landlords have duties. He has brought a list of his other rocks.'],
    choices: [
      { text: 'Buy one from him', likely: 'Costs 60 credits. It turns out he does own it. Brings 8 verdite, if there is room for it all.', effects: [{ credits: -60 }, { crates: { ore: 'verdite', n: 8 } }] },
      { text: 'Just read the list', likely: 'Costs nothing. 3 rocks light up.', effects: [{ scan: 3 }] },
    ],
  },

  // The last captain, in two steps.
  {
    id: 'camp', title: 'The captain before you', art: 'find-stranger', startable: true, quick: false,
    lines: ['A neat little camp with a Helion flag, folded. Somebody had your job, and then did not.', 'There is a tin of notes, and a sign: "Not coming back. Help yourself."'],
    choices: [
      { text: 'Go and find them', likely: 'Costs 30 credits in fuel.', effects: [{ credits: -30 }], next: { find: 'camp-captain', days: 9 } },
      { text: 'Help ourselves', likely: 'Brings 6 ember and a decent kettle.', effects: [{ crates: { ore: 'ember', n: 6 } }] },
    ],
  },
  {
    id: 'camp-captain', title: 'A happy fisherman', art: 'find-stranger', startable: false, quick: false,
    lines: ['They fish now. There are no fish. They say that was never the point.', '"I found one with writing on it," they say. "So I gave them back their hat."'],
    choices: [
      { text: 'Ask about the writing', likely: 'They remember a line or two about that night.', effects: [{ plateHint: true }] },
      { text: 'Ask about the rocks', likely: 'They mapped 4 rocks before they quit. All 4 light up.', effects: [{ scan: 4 }] },
      { text: 'Offer them their job back', likely: 'They laugh, and sell us their old fighter instead. Costs 80 credits.', effects: [{ credits: -80 }, { ship: 'fighter' }] },
    ],
  },

  // The arguing stones, in two steps.
  {
    id: 'statue', title: 'The statue that blinked', art: 'find-stranger', startable: true, quick: false,
    lines: ['We took it for a statue. We hung coats on it. On the third day it asked us to stop.', 'He is a Grund mason. He sat down for a rest, thirty-one years ago.'],
    choices: [
      { text: 'Tell him what he missed', likely: 'Costs nothing. It will take all day.', effects: [], next: { find: 'statue-mason', days: 3 } },
      { text: 'Take him to the Elder', likely: 'Costs 20 credits in fuel. The Elder will trust us more.', effects: [{ credits: -20 }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Offer him a better chair', likely: 'Brings 1 person. He is very strong and rarely moves.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'statue-mason', title: 'The mason stands up', art: 'find-stranger', startable: false, quick: false,
    lines: ['He listened to the end. Then he said, "I left a wall half done", and stood up.', 'It is his wall that we have been digging through.'],
    choices: [
      { text: 'Help him finish it', likely: 'Costs 50 credits. The Elder will trust us more, and he finds us 6 greyline.', effects: [{ credits: -50 }, { trust: { who: 'grund', n: 1 } }, { crates: { ore: 'greyline', n: 6 } }] },
      { text: 'Buy the wall from him', likely: 'Costs 20 credits. It is mostly verdite. Brings 7.', effects: [{ credits: -20 }, { crates: { ore: 'verdite', n: 7 } }] },
    ],
  },

  // The wrong number, in two steps.
  {
    id: 'wrong-number', title: 'A wrong number', art: 'find-signal', startable: true, quick: true,
    lines: ['Somebody keeps calling to order dumplings. Sixty, with the hot sauce, to a rock we cannot see.', 'They are getting quite upset.'],
    choices: [
      { text: 'Make sixty dumplings', likely: 'Costs 30 credits. We have never made one before.', effects: [{ credits: -30 }], next: { find: 'dumplings', days: 4 } },
      { text: 'Trace the call', likely: 'Costs nothing. 2 rocks light up.', effects: [{ scan: 2 }] },
    ],
  },
  {
    id: 'dumplings', title: 'Sixty dumplings', art: 'find-signal', startable: false, quick: true,
    lines: ['It was a Kryll patrol, two weeks from anywhere. They ate all sixty and asked what was in them.', 'We said "love". They have asked for the exact amount.'],
    choices: [
      { text: 'Send a bill', likely: 'Brings 110 credits, paid in full, in triplicate.', effects: [{ credits: 110 }] },
      { text: 'Say it was a gift', likely: 'Vex will be confused, and trust us more.', effects: [{ trust: { who: 'kryll', n: 1 } }] },
    ],
  },

  // Finds that stand alone.
  {
    id: 'lamp', title: 'A street lamp, still lit', art: 'find-ruin', startable: true, quick: true,
    lines: ['One street lamp, in a crater, with a moth going round it.', 'We do not know what the moth eats. We do not know what either of them runs on.'],
    choices: [
      { text: 'Dig up the wire', likely: 'Brings 5 ember, from a very old battery. The lamp goes out.', effects: [{ crates: { ore: 'ember', n: 5 } }] },
      { text: 'Put a bench beside it', likely: 'Costs 20 credits. People come to sit. 2 of them stay.', effects: [{ credits: -20 }, { people: 2 }] },
    ],
  },
  {
    id: 'stairs', title: 'Half a stairway', art: 'find-ruin', startable: true, quick: true,
    lines: ['Eleven marble steps, going up to nothing at all.', 'The crew eat lunch on them, in order of rank. It was not planned.'],
    choices: [
      { text: 'Sell the marble', likely: 'Brings 80 credits. Lunch is worse. 1 person leaves.', effects: [{ credits: 80 }, { people: -1 }] },
      { text: 'Climb it and look', likely: 'Costs nothing. It is a good view. 1 rock lights up.', effects: [{ scan: 1 }] },
    ],
  },
  {
    id: 'library', title: 'Overdue', art: 'find-ruin', startable: true, quick: true,
    lines: ['A library, on its side. One book is out on loan. The desk has been working out the fine.', 'It is due from a Kryll called Vex, and it is a romance.'],
    choices: [
      { text: 'Pay the fine quietly', likely: 'Costs 40 credits. Vex will say nothing, and trust us more.', effects: [{ credits: -40 }, { trust: { who: 'kryll', n: 1 } }] },
      { text: 'Tell Odo', likely: 'Brings 90 credits, for the story. Costs 1 trust with Vex.', effects: [{ credits: 90 }, { trust: { who: 'kryll', n: -1 } }] },
      { text: 'Borrow a book', likely: 'We are given a card. 1 person joins, for the reading room.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'bell', title: 'The school bell', art: 'find-playground', startable: true, quick: true,
    lines: ['A school bell rings at nine, at noon and at three. There is no school. There is barely a bell.', 'The crew have started lining up for it.'],
    choices: [
      { text: 'Open a school', likely: 'Costs 60 credits. Brings 4 people, and most of them are short.', effects: [{ credits: -60 }, { people: 4 }] },
      { text: 'Melt it down', likely: 'Brings 7 greyline. Nobody knows when lunch is.', effects: [{ crates: { ore: 'greyline', n: 7 } }] },
    ],
  },
  {
    id: 'goose', title: 'A goose', art: 'find-stranger', startable: true, quick: true,
    lines: ['There is a goose. It is outside. It does not seem to mind.', 'It has looked at the crew one by one, and chosen.'],
    choices: [
      { text: 'Let it in', likely: 'Costs 30 credits, for what it does to the canteen. 3 people arrive to see it.', effects: [{ credits: -30 }, { people: 3 }] },
      { text: 'Keep the door shut', likely: 'It lays something hard and violet on the step. Brings 1 nightglass.', effects: [{ crates: { ore: 'nightglass', n: 1 } }] },
      { text: 'Give it to Odo', likely: 'Odo will be delighted, and trust us more. Odo has not met the goose.', effects: [{ trust: { who: 'hollum', n: 1 } }] },
    ],
  },
  {
    id: 'bailiff', title: 'A stuck bailiff', art: 'find-stranger', startable: true, quick: true,
    lines: ['A Kryll bailiff is wedged in a crack, holding a letter for us. It has been four days.', 'He would like it noted that he is not stuck. He is serving papers.'],
    choices: [
      { text: 'Pull him out', likely: 'Costs the 40 credits in the letter. Vex will trust us more.', effects: [{ credits: -40 }, { trust: { who: 'kryll', n: 1 } }] },
      { text: 'Pass him sandwiches', likely: 'He forgets the letter, and tells us where the patrols go. 2 rocks light up.', effects: [{ scan: 2 }] },
      { text: 'Offer him a job', likely: 'Brings 1 person, and 70 credits he had not handed in yet. Costs 1 trust with Vex.', effects: [{ people: 1 }, { credits: 70 }, { trust: { who: 'kryll', n: -1 } }] },
    ],
  },
  {
    id: 'wedding', title: 'Two people and a ring', art: 'find-stranger', startable: true, quick: true,
    lines: ['Two Hollum have flown nine days to find a captain. They want to be married by one.', 'You are a captain. They have checked. Their mothers do not know.'],
    choices: [
      { text: 'Marry them, with cake', likely: 'Costs 40 credits. The couple stay, and so do 2 guests. Brings 4 people.', effects: [{ credits: -40 }, { people: 4 }] },
      { text: 'Call their mothers', likely: 'Odo is related to both. He will trust us more.', effects: [{ trust: { who: 'hollum', n: 1 } }] },
      { text: 'Charge for it', likely: 'Brings 60 credits. They do not stay for long.', effects: [{ credits: 60 }] },
    ],
  },
  {
    id: 'pool', title: 'A swimming pool', art: 'find-ruin', startable: true, quick: true,
    lines: ['Full length, frozen solid. Somebody left a towel on the best chair.', 'That is a lot of water. It is also a lot of ice rink.'],
    choices: [
      { text: 'Melt it for the tanks', likely: 'Brings a tank of water. It tastes a little of feet.', effects: [{ tank: 'water' }] },
      { text: 'Rent out skates', likely: 'Brings 150 credits. 1 building is damaged, by a very keen beginner.', effects: [{ credits: 150 }, { hurt: 1 }] },
    ],
  },
  {
    id: 'signpainter', title: 'A sign painter', art: 'find-stranger', startable: true, quick: true,
    lines: ['She has painted DANGER on every mine in an old minefield. It took her twenty years.', 'She has run out of red.'],
    choices: [
      { text: 'Buy her more red', likely: 'Costs 30 credits. She paints us a safe way through. 3 rocks light up.', effects: [{ credits: -30 }, { scan: 3 }] },
      { text: 'Give her a rest', likely: 'Brings 1 person. Our signs get much clearer.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'casefile', title: 'A lost case file', art: 'find-cache', startable: true, quick: false,
    lines: ['A sealed court box, dropped by a Kryll ship. The label says "Do not lose".', 'It is about us. It is very thick, and some of it is nearly kind.'],
    choices: [
      { text: 'Hand it back unopened', likely: 'Costs nothing. Vex will trust us more.', effects: [{ trust: { who: 'kryll', n: 1 } }] },
      { text: 'Read it first', likely: 'It mentions the last night. Costs 20 credits in new sealing wax.', effects: [{ plateHint: true }, { credits: -20 }] },
      { text: 'Lose the fines page', likely: 'Brings back 80 credits we had already paid.', effects: [{ credits: 80 }] },
    ],
  },
  {
    id: 'band', title: 'The band', art: 'find-stranger', startable: true, quick: true,
    lines: ['Four musicians and a broken-down van. They were on their way to a party on Concord.', 'Nobody had told them. Somebody has now.'],
    choices: [
      { text: 'Throw the party', likely: 'Costs 50 credits. The band stays. Brings 4 people.', effects: [{ credits: -50 }, { people: 4 }] },
      { text: 'Mend the van', likely: 'Costs 20 credits. They play for the Elder, who will trust us more.', effects: [{ credits: -20 }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Buy the van', likely: 'Costs 60 credits. Under the paint, it is a scout.', effects: [{ credits: -60 }, { ship: 'scout' }] },
    ],
  },
  {
    id: 'barrel', title: 'A runaway barrel', art: 'find-wreck', startable: true, quick: true,
    lines: ['A fuel barrel is flying round the belt by itself. It leaks a bit, and that is how it steers.', 'It has overtaken Late Fee twice.'],
    choices: [
      { text: 'Catch it with a net', likely: 'Brings 14 ember, if there is room for it all. 1 building is damaged.', effects: [{ crates: { ore: 'ember', n: 14 } }, { hurt: 1 }] },
      { text: 'Take bets on it', likely: 'Brings 60 credits.', effects: [{ credits: 60 }] },
      { text: 'Follow it round', likely: 'Costs nothing. 2 rocks light up.', effects: [{ scan: 2 }] },
    ],
  },
  {
    id: 'clock', title: 'The town clock', art: 'find-ruin', startable: true, quick: false,
    lines: ['A clock tower, stopped at the minute Concord broke. Somebody has been winding it anyway.', 'There is a key in it, still warm.'],
    choices: [
      { text: 'Set it going', likely: 'Costs 30 credits. The Elder will trust us more.', effects: [{ credits: -30 }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Look inside', likely: 'There are notes from that night. Costs 20 credits, to put the cogs back.', effects: [{ plateHint: true }, { credits: -20 }] },
      { text: 'Take the bell', likely: 'Brings 6 greyline. Whoever was winding it stops coming.', effects: [{ crates: { ore: 'greyline', n: 6 } }] },
    ],
  },
  {
    id: 'giftshop', title: 'The gift shop', art: 'find-ruin', startable: true, quick: true,
    lines: ['The museum is gone. The gift shop is fine.', 'There are nine thousand snow globes of Concord. You shake them, and it all comes down.'],
    choices: [
      { text: 'Sell them', likely: 'Brings 140 credits. Costs 1 trust with the Elder.', effects: [{ credits: 140 }, { trust: { who: 'grund', n: -1 } }] },
      { text: 'Give one to everybody', likely: 'Costs nothing. It is a quiet evening. 2 people join.', effects: [{ people: 2 }] },
    ],
  },
  {
    id: 'bakery', title: 'The bakery', art: 'find-cache', startable: true, quick: true,
    lines: ['A jar of bread dough, alive, in a locked bakery. It has been growing for thirty-one years.', 'It has opened the oven from the inside.'],
    choices: [
      { text: 'Bake with it', likely: 'Costs 20 credits in flour. Brings 3 people, who can smell it from here.', effects: [{ credits: -20 }, { people: 3 }] },
      { text: 'Sell slices of it', likely: 'Brings 80 credits. It does not seem any smaller.', effects: [{ credits: 80 }] },
    ],
  },
  {
    id: 'sentry', title: 'A turret, still on guard', art: 'find-wreck', startable: true, quick: true,
    lines: ['An old turret is guarding an empty field. It salutes when we go by, which is hard for a turret.', 'It wants a password. It gives hints.'],
    choices: [
      { text: 'Guess the password', likely: 'It is "password". There is a fighter in the shed. Costs 80 credits to make it fly.', effects: [{ credits: -80 }, { ship: 'fighter' }] },
      { text: 'Tell it to stand down', likely: 'Brings 90 credits in parts. It thanks us.', effects: [{ credits: 90 }] },
      { text: 'Ask what it is guarding', likely: 'It had not thought about it. We dig, and find 5 verdite.', effects: [{ crates: { ore: 'verdite', n: 5 } }] },
    ],
  },
  {
    id: 'raider', title: 'A raider with no fuel', art: 'find-wreck', startable: true, quick: true,
    lines: ['A hired raider, out of fuel. The pilot says Odo did not send him. We had not asked.', 'He is very cold and nineteen.'],
    choices: [
      { text: 'Tow him home', likely: 'Costs 30 credits. Odo, who did not send him, will trust us more.', effects: [{ credits: -30 }, { trust: { who: 'hollum', n: 1 } }] },
      { text: 'Keep the ship', likely: 'Costs 20 credits in fuel, and 1 trust with Odo. Brings a fighter.', effects: [{ credits: -20 }, { ship: 'fighter' }, { trust: { who: 'hollum', n: -1 } }] },
      { text: 'Offer him supper and a bunk', likely: 'Brings 1 person. The ship drifts off.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'cat', title: 'A cat with a rank', art: 'find-wreck', startable: true, quick: true,
    lines: ['There is a cat on a wrecked warship. Its collar says "Commander".', 'It has kept the bridge very clean, and there are no mice at all.'],
    choices: [
      { text: 'Bring the Commander home', likely: 'Costs 30 credits in fish. 3 people join, to serve under it.', effects: [{ credits: -30 }, { people: 3 }] },
      { text: 'Ask to borrow the ship', likely: 'Costs 100 credits in repairs. Brings a fighter. The cat keeps command.', effects: [{ credits: -100 }, { ship: 'fighter' }] },
      { text: 'Salute, and take the ember', likely: 'Brings 5 ember. The cat watches you do it.', effects: [{ crates: { ore: 'ember', n: 5 } }] },
    ],
  },
  {
    id: 'tram', title: 'Half a tram', art: 'find-ferry', startable: true, quick: true,
    lines: ['The front half of a tram. The driver left a note. "Back half was full. Gone to look for it."', 'The bell works. We have been asked to stop ringing the bell.'],
    choices: [
      { text: 'Look for the back half', likely: 'Costs 30 credits in fuel. 3 rocks light up on the way.', effects: [{ credits: -30 }, { scan: 3 }] },
      { text: 'Run it between the domes', likely: 'Costs 50 credits. 3 people join, and nobody needs it.', effects: [{ credits: -50 }, { people: 3 }] },
      { text: 'Break it for parts', likely: 'Brings 60 credits. We keep the bell.', effects: [{ credits: 60 }] },
    ],
  },
  {
    id: 'seeds', title: 'A seed bank', art: 'find-garden', startable: true, quick: true,
    lines: ['A cold room with one of every plant on Concord. The labels are by somebody who loved them.', 'The freezer has about a week left.'],
    choices: [
      { text: 'Plant what we can', likely: 'Brings a tank of air, and beans until the end of time.', effects: [{ tank: 'air' }] },
      { text: 'Pay for a new freezer', likely: 'Costs 70 credits. The Elder and Odo will trust us more.', effects: [{ credits: -70 }, { trust: { who: 'grund', n: 1 } }, { trust: { who: 'hollum', n: 1 } }] },
      { text: 'Sell the rare ones', likely: 'Brings 120 credits. Costs 1 trust with the Elder.', effects: [{ credits: 120 }, { trust: { who: 'grund', n: -1 } }] },
    ],
  },
  {
    id: 'lighthouse', title: 'A lighthouse keeper', art: 'find-signal', startable: true, quick: true,
    lines: ['A lighthouse, on a rock with no sea. The keeper has not missed a night.', 'She says a ship is a ship. She says it to everyone, because everyone asks.'],
    choices: [
      { text: 'Send her lamp oil', likely: 'Costs 40 credits. Her light finds 4 rocks for us.', effects: [{ credits: -40 }, { scan: 4 }] },
      { text: 'Offer her company', likely: 'Brings 1 person: her brother, who has had enough lighthouse.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'cashmachine', title: 'A cash machine', art: 'find-vault', startable: true, quick: true,
    lines: ['A bank machine, alone on the plain. It has not heard about the end of the bank.', 'It will let us take out 100. It asks us to consider a savings account.'],
    choices: [
      { text: 'Take the 100', likely: 'Brings 100 credits. An alarm goes off somewhere: a raid of 2 hired ships.', effects: [{ credits: 100 }, { raid: { who: 'hollum', ships: 2 } }] },
      { text: 'Open an account', likely: 'Brings a free pen, and 30 credits for joining.', effects: [{ credits: 30 }] },
      { text: 'Mine underneath it', likely: 'Brings 4 greyline. It asks how we would rate today.', effects: [{ crates: { ore: 'greyline', n: 4 } }] },
    ],
  },
  {
    id: 'choir', title: 'The radio choir', art: 'find-signal', startable: true, quick: false,
    lines: ['Six people on six rocks sing together every night by radio. They have never met.', 'The one who sang the low part has stopped answering.'],
    choices: [
      { text: 'Go and check', likely: 'Costs 30 credits. He has a cold. He and his neighbour move in. Brings 2 people.', effects: [{ credits: -30 }, { people: 2 }] },
      { text: 'Sing the low part', likely: 'Costs nothing. Vex sings the high part. Neither of us mentions it. Vex will trust us more.', effects: [{ trust: { who: 'kryll', n: 1 } }] },
      { text: 'Map where they are', likely: 'Costs nothing. 3 rocks light up.', effects: [{ scan: 3 }] },
    ],
  },
  {
    id: 'founder', title: 'The founder', art: 'find-ruin', startable: true, quick: true,
    lines: ['A solid greyline statue of the man who started Helion, pointing at the stars.', 'Somebody has turned him round. He is pointing at the bins.'],
    choices: [
      { text: 'Melt him down', likely: 'Brings 12 greyline, if there is room for it all.', effects: [{ crates: { ore: 'greyline', n: 12 } }] },
      { text: 'Send him to head office', likely: 'Brings 70 credits, and a certificate.', effects: [{ credits: 70 }] },
      { text: 'Leave him with the bins', likely: 'Costs nothing. People come a long way to see it. 1 person stays.', effects: [{ people: 1 }] },
    ],
  },
  {
    id: 'hauler', title: 'A lost hauler', art: 'find-wreck', startable: true, quick: true,
    lines: ['A Helion hauler from nine years ago, still full. The clipboard says "On time".', 'Helion will want it back. Helion does not know we have it.'],
    choices: [
      { text: 'Give it back', likely: 'Brings a 90 credit reward, less paperwork.', effects: [{ credits: 90 }] },
      { text: 'Empty it first', likely: 'Brings 16 ember, if there is room for it all. Pirates have been watching: a raid of 2 hired ships.', effects: [{ crates: { ore: 'ember', n: 16 } }, { raid: { who: 'hollum', ships: 2 } }] },
    ],
  },
  {
    id: 'tunnel', title: 'A smugglers\' tunnel', art: 'find-hum', startable: true, quick: true,
    lines: ['A tunnel, nicely lit, with arrows. The arrows say "Not This Way" and point the right way.', 'There is a guest book. Odo has signed it nine times.'],
    choices: [
      { text: 'Sign the guest book', likely: 'Costs nothing. Odo will trust us more.', effects: [{ trust: { who: 'hollum', n: 1 } }] },
      { text: 'See what they left', likely: 'Brings 6 nightglass. The owners return: a raid of 3 hired ships.', effects: [{ crates: { ore: 'nightglass', n: 6 } }, { raid: { who: 'hollum', ships: 3 } }] },
      { text: 'Show it to Vex', likely: 'Brings a 120 credit reward. Costs 1 trust with Odo.', effects: [{ credits: 120 }, { trust: { who: 'hollum', n: -1 } }] },
    ],
  },
  {
    id: 'deepseam', title: 'A seam that goes down', art: 'find-hum', startable: true, quick: true,
    lines: ['There is a crack behind the canteen. We dropped a spoon down it an hour ago.', 'We can still hear the spoon. There is a great deal of ore on the way.'],
    choices: [
      { text: 'Widen it', likely: 'Costs 100 credits, and 2 buildings are damaged. Our mines dig double for 40 days, then the seam rests.', effects: [{ credits: -100 }, { rich: true }, { hurt: 2 }] },
      { text: 'Lower a bucket', likely: 'Brings 7 verdite, and the spoon.', effects: [{ crates: { ore: 'verdite', n: 7 } }] },
    ],
  },
  {
    id: 'frozen-wave', title: 'A frozen wave', art: 'find-ruin', startable: true, quick: false,
    lines: ['A wave from Concord\'s sea, frozen as it was about to land. There is a small boat on top.', 'The boat is empty. The oars have been put away tidily.'],
    choices: [
      { text: 'Cut it for water', likely: 'Brings a tank of water, and 70 credits for the rest. Costs 1 trust with the Elder.', effects: [{ tank: 'water' }, { credits: 70 }, { trust: { who: 'grund', n: -1 } }] },
      { text: 'Fetch the boat down', likely: 'Costs 20 credits in rope. The logbook mentions that night.', effects: [{ credits: -20 }, { plateHint: true }] },
      { text: 'Leave it as it is', likely: 'Costs nothing. The Elder will trust us more.', effects: [{ trust: { who: 'grund', n: 1 } }] },
    ],
  },
  {
    id: 'warship', title: 'A warship with a FOR SALE sign', art: 'find-wreck', startable: true, quick: true,
    lines: ['A bastion, one careless owner. The owner is Odo\'s cousin, who is standing very close to it.', 'He would like us not to look behind the left engine.'],
    choices: [
      { text: 'Buy it', likely: 'Costs 250 credits. Brings a bastion, and most of a left engine.', effects: [{ credits: -250 }, { ship: 'bastion' }] },
      { text: 'Look behind the engine', likely: 'It was stolen from Vex, who will trust us more. Costs 1 trust with Odo.', effects: [{ trust: { who: 'kryll', n: 1 } }, { trust: { who: 'hollum', n: -1 } }] },
      { text: 'Accept the free pen', likely: 'Costs nothing. The pen says where he lives. 1 rock lights up.', effects: [{ scan: 1 }] },
    ],
  },
  {
    id: 'pilgrims', title: 'A very small pilgrimage', art: 'find-stranger', startable: true, quick: true,
    lines: ['Five Grund are walking to where their street used to be. It is under our solar panels.', 'They are happy to wait. They have brought a hundred years of sandwiches.'],
    choices: [
      { text: 'Move the panels', likely: 'Costs 30 credits in cable. The Elder will trust us more.', effects: [{ credits: -30 }, { trust: { who: 'grund', n: 1 } }] },
      { text: 'Offer them rooms on it', likely: 'Costs 50 credits in beds. Brings 3 people. They pick the corner where the bakery was.', effects: [{ credits: -50 }, { people: 3 }] },
      { text: 'Accept a sandwich', likely: 'Brings 1 nightglass. That is what the Grund put in sandwiches.', effects: [{ crates: { ore: 'nightglass', n: 1 } }] },
    ],
  },
];
