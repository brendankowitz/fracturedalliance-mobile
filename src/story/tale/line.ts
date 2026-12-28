/** While the call is held open. What the others say meanwhile is `during` in endings.ts. */
export const LINE = {
  begin: 'Draw the line from our ship up to their homes, from lamp to lamp. Your thumb can stay low.',
  /** Said once, with the first plug, until the line goes round that lamp. */
  lesson: 'Odo: “He will put that lamp out, my friend. So go round him! I always did.”',
  dead: 'It is quiet on the line. Take it up again from the last lamp.',
  low: 'Those who hear us believe us already. The next deck is still waiting.',
  heard: ['', 'The first deck is listening.', 'Two decks are listening now.', 'Three decks are listening.', 'All the way to the top. They all hear us.'],
  plug: 'He has his hand on a plug. Go round that lamp.',
  /** When there is no way round it, with a ferry at its pier and without one. */
  plugFerry: 'He has his hand on a plug. Have a ferry ready: there is no way round that one.',
  plugWait: 'He has his hand on a plug, and there is no way round that one.',
  /** The same of one that is out already. */
  dark: 'That lamp is out. Go round it.',
  darkOrFerry: 'That lamp is out. Go round it, or send a ferry there.',
  darkFerry: 'That lamp is out. Send a ferry there.',
  darkWait: 'That lamp is out. It will shine again soon.',
  ships: 'His ships are after one of our lamps.',
  met: { kryll: 'Vex’s ships were there first.', grund: 'The Elder’s ships were there first.' },
  sent: 'A ferry is on its way up there.',
  ferry: 'A ferry holds the line up there.',
  hit: 'That ferry has to go home and mend.',
  /** At the gate again, after nobody could hear us for three days: with no deck open, one, or more. */
  cutOff: ['He cut the call. Ring him again.', 'He cut the call. The deck that opened stays open. Ring him again.', 'He cut the call. The decks that opened stay open. Ring him again.'],
} as const;
