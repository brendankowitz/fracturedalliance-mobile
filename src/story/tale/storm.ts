/** What stands on the cards and sheets about the court, from the day that the orders are found until its door is open. */
export const STORM = {
  card: {
    shut: 'The court of the belt. Vex works upstairs. Everything that was ever written down is downstairs.',
    choice: 'Their orders had the seal of this court on them. We can ask about that, or we can take the door off.',
    asked: 'Vex has drawn a form for us. Bring the orders, and wipe your feet.',
    ships: 'The guard comes up in two halves of 4. They are clerks, mostly. Whoever is beaten can mend and go again.',
    missiles: 'Four posts stand round it, and all of them have to go. The courthouse must not be touched: the record is under it.',
    open: 'The door is open. Nobody is at the desk.',
    asked_open: 'The court is ready to see us.',
  },
  ways: {
    title: 'What do we do about the court?',
    lead: 'Nobody has asked Vex about these orders yet.',
    ask: { name: 'Ask Vex', line: '10 days of waiting. A truce holds, and nothing is closed to us.' },
    storm: { name: 'Storm the court', ships: 'Our fleet against their guard. Ends any truce with Vex.', missiles: 'Our missiles against their posts. Ends any truce with Vex.' },
    later: { name: 'Not yet', line: 'No day is too late for this' },
  },
  sure: {
    title: 'Before we take the door off',
    lines: [
      'Vex will not be our friend again, whatever we find in there.',
      'There may come a night when we need everybody to pick up. Vex will not.',
      'If we push the Elder as well, nobody will, and one ending is closed to us for good.',
      'Asking is still the other way. It takes 10 days, and closes nothing.',
    ],
    kind: 'Nobody will be hurt. They have a drill for this, with a whistle.',
    yes: 'Take the door off',
    no: 'No, wait',
  },
  notes: {
    choice: 'Both had orders with the seal of the court. It is ours to decide what we do about that.',
    courtAsked: 'The form is filled in. It asks for our favourite colour.',
    courtStormed: 'They have blown the whistle. Everybody in there is leaving, in rows.',
    courtOpen: 'The door is open.',
    packedUp: 'One of their posts has had enough. It has packed up and gone home.',
  },
  advice: {
    choice: 'Ask the court, or storm it. Tap the button when we are ready.',
    ships: 'Open Scan, and send the fleet to Tribunal. Mend it first.',
    missiles: 'Fill the silos, aim at Tribunal, and draw round the courthouse.',
    underWay: 'The fleet is on its way to Tribunal.',
    open: 'The door is open. Go in when we are ready.',
  },
  buttons: { decide: 'About the court', decide_small: 'Ask, or storm it', enter: 'Go in', enter_small: 'The record is downstairs' },
} as const;
