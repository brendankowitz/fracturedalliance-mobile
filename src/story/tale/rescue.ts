/**
 * What Odo says while we fetch him. Each line keeps its id for good, because one day it will have a recording of that name.
 * Stand-ins, in his voice.
 */
export const RESCUE_LINES = {
  'rescue-start': 'My friend! You came yourself. I will leave a light on.',
  'rescue-warship': 'That is a big ship with a big lamp. Hide behind something bigger.',
  'rescue-waiting': 'I have counted the rivets. There are fewer than I paid for.',
  'rescue-low': 'It is getting close in here. I am not complaining. I am mentioning.',
  'rescue-near': 'That knocking is me. Please do not leave.',
  'rescue-hard': 'Gently, my friend. It is only half a ship.',
  'rescue-aboard': 'You opened. I had nearly stopped knocking.',
  'rescue-away': 'Go, go! They may keep the ship. I have taken the spoon.',
  'rescue-burst': 'Poor Wren. He will think that I was in it.',
  'rescue-seen-1': 'They saw you. Go round again. I will hold my breath.',
  'rescue-seen-2': 'Again? Good. I was afraid that you had things to do.',
  'rescue-out-1': 'My light has gone out. I am taking small breaths. Once more, please.',
  'rescue-kinder': 'I found another bottle of air! It says paint, but I am hopeful.',
} as const;
export type RescueLine = keyof typeof RESCUE_LINES;
