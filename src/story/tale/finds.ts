/**
 * What the crew's finds say in the new story, where the words in ../finds.ts promise something that it does not keep: the
 * old clue about the last night, which is only worth something to a collector here, and Odo, whom everybody but us takes
 * for dead. Trust with the harbour is trust with Wren. What a choice does is the same in both, so only its words are here.
 */
export interface Reworded {
  readonly lines?: readonly string[];
  /** The choices that read differently, by their place among them. */
  readonly choices?: Readonly<Partial<Record<number, { readonly text: string; readonly likely: string }>>>;
}

export const TALE_FINDS: Readonly<Partial<Record<string, Reworded>>> = {
  'ferry-list': { choices: { 1: { text: 'Sell the timetable', likely: 'Brings 40 credits from a collector. We keep the list, and nobody else sees it.' } } },
  vault: { choices: { 1: { text: 'Sell it as it is', likely: 'Brings 80 credits, from somebody who loves a mystery they can resell.' } } },
  'vault-keys': {
    lines: ['Odo\'s key hangs on a nail in Wren\'s office. The Elder is using theirs as a doorstop.', 'Both will come, if the other one is not told until they arrive.'],
    choices: { 0: { text: 'Invite them both', likely: 'Costs 40 credits in snacks. Wren and the Elder will be in one room.' }, 1: { text: 'Let Wren buy us out', likely: 'Brings 130 credits. We never find out what is in it.' } },
  },
  'vault-open': {
    choices: {
      0: { text: 'Pour four glasses', likely: 'Costs nothing. Vex, Wren and the Elder will trust us more.' },
      1: { text: 'Look under the tablecloth', likely: 'Brings an old menu, worth 40 credits, and the 5 nightglass holding it down. Costs 1 trust with Wren, who saw.' },
    },
  },
  'distress-logbook': { choices: { 1: { text: 'Sell the logbook', likely: 'Brings 40 credits from a collector. Late Fee says that it does not mind. Twice.' } } },
  letters: {
    choices: {
      1: { text: 'Keep the stamps', likely: 'Brings 40 credits from a collector. The letters stay with us, and it feels wrong.' },
      2: { text: 'Hand them to Wren', likely: 'Wren will see to them personally, and trust us more. He did not ask who they were for.' },
    },
  },
  parcel: {
    choices: {
      0: { text: 'Send it on', likely: 'Costs 10 credits in postage. Wren signs for it, and will trust us more.' },
      1: { text: 'Open it', likely: 'Costs 1 trust with Wren, who was expecting it. We find out.' },
      2: { text: 'Report it to Vex', likely: 'Costs 1 trust with Wren. Vex will trust us more.' },
    },
  },
  'parcel-open': { choices: { 0: { text: 'Mend it and send it on', likely: 'Costs 30 credits. Wren forgives us, and trusts us more.' } } },
  'camp-captain': { choices: { 0: { text: 'Ask about the hat', likely: 'It was a Helion hat. They have kept the badge. Brings 40 credits from a collector.' } } },
  library: { choices: { 1: { text: 'Tell Belt News', likely: 'Brings 90 credits, for the story. Costs 1 trust with Vex.' } } },
  goose: { choices: { 2: { text: 'Give it to Wren', likely: 'Wren will find it a form, and trust us more. Wren has not met the goose.' } } },
  wedding: { choices: { 1: { text: 'Call their mothers', likely: 'Both of them ring the harbour. Wren will trust us more, once they have stopped.' } } },
  casefile: { choices: { 1: { text: 'Keep the old seal', likely: 'Brings 40 credits from a collector. Costs 20 credits in new sealing wax.' } } },
  clock: { choices: { 1: { text: 'Look inside', likely: 'There is a spare set of hands. Brings 40 credits from a collector. Costs 20 credits, to put the cogs back.' } } },
  raider: {
    lines: ['A hired raider, out of fuel. The pilot says that the harbour did not send him. We had not asked.', 'He is very cold and nineteen.'],
    choices: { 0: { text: 'Tow him home', likely: 'Costs 30 credits. Wren, who did not send him, will trust us more.' }, 1: { text: 'Keep the ship', likely: 'Costs 20 credits in fuel, and 1 trust with Wren. Brings a fighter.' } },
  },
  seeds: { choices: { 1: { text: 'Pay for a new freezer', likely: 'Costs 70 credits. The Elder and Wren will trust us more.' } } },
  tunnel: { choices: { 0: { text: 'Sign the guest book', likely: 'Costs nothing. The harbour reads it. Wren will trust us more.' }, 2: { text: 'Show it to Vex', likely: 'Brings a 120 credit reward. Costs 1 trust with Wren.' } } },
  'frozen-wave': { choices: { 1: { text: 'Fetch the boat down', likely: 'Costs 20 credits in rope. Brings 40 credits, for the oars.' } } },
  warship: { choices: { 1: { text: 'Look behind the engine', likely: 'It was stolen from Vex, who will trust us more. Costs 1 trust with Wren.' } } },
};
