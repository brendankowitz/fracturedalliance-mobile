/** The six captains. The player is always one of them, and people talk to each a little differently. */

export type CaptainId = 'racer' | 'union' | 'smuggler' | 'botanist' | 'cartographer' | 'debtor';

export interface Captain {
  readonly id: CaptainId;
  readonly name: string;
  /** What they say when they are looked at. It is heard as well, under the name `pick-` and their id. */
  readonly says: string;
  readonly gift: string;
  readonly flaw: string;
  /** Shown on the card where a captain is chosen. */
  readonly about: readonly string[];
  /** The first time each of them speaks to this captain. */
  readonly hello: Readonly<Record<'marlow' | 'vex' | 'odo' | 'elder', readonly string[]>>;
}

export const CAPTAINS: Readonly<Record<CaptainId, Captain>> = {
  racer: {
    id: 'racer', name: 'The racer',
    says: 'Fast is easy. Stopping is the hard part.',
    gift: 'Ships and engines are a quarter faster.', flaw: 'Repairs cost half as much again.',
    about: ['Won the Belt Cup twice. Crashed it once.', 'The cup, that is. They were holding it at the time.'],
    hello: {
      marlow: ['A racing captain! How thrilling. Head office asks that you do not race the rock.', 'They asked twice, so I expect you will.'],
      vex: ['I have eleven speeding fines in your name. One is for overtaking the ship that was bringing you the other ten.'],
      odo: ['It is you! I had money on you in the final! Then you hit the wall. Luckily, I also had money on the wall.'],
      elder: ['You go very fast. What is it that you are late for?'],
    },
  },
  union: {
    id: 'union', name: 'The union rep',
    says: 'Nobody digs until everybody has had their tea.',
    gift: 'Up to 9 people arrive at a time.', flaw: 'Red alert halves rent for 10 days.',
    about: ['Got a tea break written into the law of three moons.', 'Has never once raised their voice. Has never once needed to.'],
    hello: {
      marlow: ['A union rep, how refreshing! Head office has gone a bit pale, but it does that.', 'Do let me know if I am due a tea break. I have not liked to ask.'],
      vex: ['You organised my guards last year. They now have weekends. I have no idea what to do with a weekend.'],
      odo: ['Workers\' rights! I love them. I have several workers. Please do not speak to any of them.'],
      elder: ['You count people before crates. Good. Keep doing it in that order.'],
    },
  },
  smuggler: {
    id: 'smuggler', name: 'The smuggler',
    says: 'I was never here. Lovely to meet you.',
    gift: 'Can sell to Odo at any time, without a hauler.', flaw: 'Vex starts at trust 0.',
    about: ['Wanted on nine rocks, and quite liked on seven of them.', 'Says the coat came with the pockets.'],
    hello: {
      marlow: ['Your file has some gaps in it, captain. And a scorch mark. And somebody else\'s photograph.', 'I am sure it is all fine. Lovely coat.'],
      vex: ['You. I have a room for you. I have had it repainted twice while I waited.'],
      odo: ['We have never met! Hello, stranger! The usual place, the usual price. Pleased to meet you!'],
      elder: ['You once hid under our market for six days. You left money for the bread. We knew. We made more bread.'],
    },
  },
  botanist: {
    id: 'botanist', name: 'The botanist',
    says: 'I was told there would be moss.',
    gift: 'Life domes supply 18 people.', flaw: 'Will not fire burner missiles.',
    about: ['Talks to plants. Reports that they are mostly complaints.', 'Signed on because someone said there might be moss.'],
    hello: {
      marlow: ['It says here you put "moss" as your reason for joining. Just "moss".', 'I do hope there is some. I will look into moss.'],
      vex: ['You have been bringing in soil without a licence. Soil is just dirt with ambitions. So are you.'],
      odo: ['A plant person! Good, honest work. I also sell plants. Do not water them. Do not ask why. They are painted.'],
      elder: ['You carry a seedling in your pocket. Come in. Bring it where it is warm.'],
    },
  },
  cartographer: {
    id: 'cartographer', name: 'The cartographer',
    says: 'I know exactly where we are. Roughly.',
    gift: 'Begins each contract with three rocks scanned.', flaw: 'Starts with 200 fewer credits.',
    about: ['Has mapped the whole belt, except for the bits that moved.', 'All of it moved. They are being very brave about it.'],
    hello: {
      marlow: ['I am told you spent your signing fee on a pen. It must be a very good pen.', 'Do draw me something! Not the dark bits. Head office is funny about the dark bits.'],
      vex: ['Your map shows a courthouse where I would rather it did not. Please rub it out.'],
      odo: ['You sell maps? I sell maps! Yours are correct? Ah. That is a different market.'],
      elder: ['You drew our streets, where they used to be. We found the page. We have it on the wall.'],
    },
  },
  debtor: {
    id: 'debtor', name: 'The debtor',
    says: 'I owe everyone. It\'s nice to be wanted.',
    gift: 'Starts with 600 more credits.', flaw: 'Every tenth crate goes to Helion unpaid.',
    about: ['Owes Helion more than the rock is worth.', 'Considers this to be Helion\'s problem, and is very relaxed about it.'],
    hello: {
      marlow: ['Good news! At this rate you will be free and clear in a hundred and forty years.', 'I have put a little star on the calendar.'],
      vex: ['You owe Helion, Odo, two banks and a dentist. This court would like to join the queue.'],
      odo: ['My friend! We both know what you owe me. Let us not say it out loud. It might hear, and grow.'],
      elder: ['Debt is only a promise with somebody else\'s hand on it. Eat first.'],
    },
  },
};
