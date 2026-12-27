/** What is said while the Elder's rock is brought together with ours, and after it. */

/** What is said of each of their ferries while it comes over, and once it has turned round. */
export const BOATS: readonly (readonly [string, string])[] = [
  ['The Elder: “That is the school ferry. It never hurries.”', 'The school ferry turned back. They will come by the bridge.'],
  ['The Elder: “The soup is coming over. Mind the soup.”', 'The soup turned back. It will be cold.'],
  ['The Elder: “And there go my aunts. All eleven of them.”', 'The aunts turned back. They will mention it.'],
];
export const JOINING = {
  asked: {
    way: ['The Elder: “You read it to the end. We will come and stand by you.”', 'Their lamps go on for us, street by street.', 'The Elder: “Gently now. My teapot is still on its shelf.”'],
    touch: 'The Elder: “Was that it? I have sat down harder.”', broke: 'The Elder: “That was the shelf. I have another.”',
    bridge: 'They build from their side, and we from ours.', rest: 'The Elder: “Come over. There is soup left.”',
  },
  pushed: {
    way: ['The Elder: “You did not ask us. We would have remembered.”', 'Their lamps go out, street by street. They take the children first, and then the chairs.', 'The last of their ships is clear. We counted them twice, and then Hobb counted them.'],
    touch: 'They touch, and it holds. It will not move by itself.', push: 'Stone on stone. Their rock gives way, a little at a time.', rests: 'It rests, and cools. It does not slide back.', hot: 'Too hot! What stands beside the seam gives way.',
    bridge: 'It has stopped. We lay a steel bridge over the seam.', rest: 'One half is lit, and the other is dark.',
  },
} as const;
/** While the harbour is pushed in. What everybody else says meanwhile is `during` in endings.ts. */
export const PUSHING = {
  closing: 'He throws all he has at us. Swing the gun to where it comes down.',
  siren: 'Nobody is pushed out of bed. Sound the siren first, and wait for the ferries.',
  clearing: 'They walk to the ferries, with coats over their nightclothes.',
  hurried: ['Odo: “There are people in there, captain. Wait for the ferries.”', 'Odo: “Not yet. I can still see lanterns.”', 'Odo: “They heard you push. Now they are afraid to come out. Wait.”'],
  empty: 'That deck is dark and empty. Now we can push.',
  hot: 'Too hot! What stands beside the seam gives way.',
  rests: 'It rests, and cools. It does not slide back.',
  quiet: 'It has stopped. We lay a steel bridge over the seam.',
  done: 'Every deck is dark. Every ferry got away.',
} as const;
