/** What the miners dig up in the new story: pieces of Concord's recorder. The first four can be burned, for Helion's money. */
import { PLATES, type Plate } from '../plates';

type Recording = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** The last three belong to contracts that have no words of their own yet. */
export const RECORDINGS: Readonly<Partial<Record<Recording, Plate>>> = {
  1: { ...PLATES[1], title: 'Recording one' },
  2: { ...PLATES[2], title: 'Recording two' },
  3: { ...PLATES[3], title: 'Recording three' },
  4: {
    title: 'Recording four',
    lines: ['"Engine desk here. Can we stop, please? I can stop mine. I cannot stop seven."', '"Hello? Is anybody there?"', '[Nobody answers. Somebody takes a kettle off the heat.]'],
    after: 'Somebody asked them to stop, and nobody said a word. The engines kept burning.',
  },
};
/** What Marlow says of each of the first four, because head office has told them to. */
export const FURNACE: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1: 'Old scrap! Do pop it in the furnace, captain. Head office has a client who pays for every one that is burned.',
  2: 'Another one? The furnace again, please. I asked who the client was. They said "a client".',
  3: 'It is only people clapping, captain. I do not know why anybody would pay to be rid of that.',
  4: 'I would rather not hear that one twice. The furnace, please. That is from head office. Not from me.',
};
