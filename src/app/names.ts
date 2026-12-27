/** What blueprints, local conditions, belt shapes and gifts are called, and what each of them changes. The rules themselves are in src/game/rules.ts. */
import type { Kind } from '@game/content';
import { ruleOf } from '@game/colony';
import { BUILDINGS, DRILL } from '@game/content';
import type { NavView } from '@game/contracts';
import type { Gift } from '@game/quick';
import type { BlueprintId, ConditionId } from '@game/rules';
import type { ShapeId } from '@game/shapes';
import type { GameState } from '@game/state';
import type { Tale } from '@game/tale';
import { CAPTAINS, type CaptainId } from '../story/captains';
import { CRISES, type CrisisId } from '../story/crises';

export interface Card {
  readonly name: string;
  readonly art: string;
  readonly gain: string;
  /** What it costs you. A few cost nothing. */
  readonly price?: string;
}

export const BLUEPRINTS: Readonly<Record<BlueprintId, Card>> = {
  split: { name: 'Split warheads', art: 'icon-scatter', gain: 'Scatter missiles split again.', price: 'Silos hold 4, not 6.' },
  hungry: { name: 'Hungry guns', art: 'icon-turret', gain: 'Turrets need no power.', price: 'They fire only on red alert.' },
  cold: { name: 'Cold start', art: 'icon-engine', gain: 'One free engine in every contract. It needs no ember.' },
  veins: { name: 'Deep veins', art: 'icon-mine', gain: 'Mines dig twice as much for 40 days.', price: 'Then the seam runs dry. Only the last of each ore goes on, at the usual pace.' },
  paper: { name: 'Paper walls', art: 'scaffold', gain: 'Buildings cost half.', price: 'Any hit destroys them.' },
  loud: { name: 'Loud neighbours', art: 'icon-habitat', gain: 'Noise never spoils a habitat.', price: 'Raids are seen half as far ahead.' },
  hold: { name: 'Open hold', art: 'icon-hauler', gain: 'The hauler stays 10 days, not 5.', price: 'It comes every 18, not 12.' },
  wells: { name: 'Deep wells', art: 'icon-water', gain: 'Waterworks run on any ground.', price: 'Each supplies 8 people, not 12.' },
  friends: { name: 'Old friends', art: 'icon-comms', gain: 'Begin each contract at trust 3 with Odo, or with the Elder.' },
  salvage: { name: 'Salvage rights', art: 'icon-raider', gain: 'Every ship shot down leaves 3 crates.' },
  glass: { name: 'Glass cannon', art: 'icon-fighter', gain: 'Racks fire twice a battle.', price: 'Your ships have half the hull.' },
  buried: { name: 'Buried vaults', art: 'icon-vault', gain: 'Raiders cannot find vaults.', price: 'They look for habitats.' },
  insured: { name: 'Well insured', art: 'icon-shield', gain: 'What is destroyed pays back its price, and half again.' },
};

/** As it reads in the story that is being played. In the new one the harbour has changed hands by the time anybody there can trust us. */
export const blueprintOf = (id: BlueprintId, tale: Tale | null): Card =>
  (id === 'friends' && tale !== null ? { ...BLUEPRINTS.friends, gain: 'Begin each contract at trust 3 with the harbour, or with the Elder.' } : BLUEPRINTS[id]);

/** What a captain is good for, as it reads in the story that is being played. By the time anybody can sell to it, the harbour is not Odo's any more. */
export const giftOf = (id: CaptainId, tale: Tale | null): string => (tale === null ? CAPTAINS[id].gift : CAPTAINS[id].gift.replace('Odo', 'the harbour'));

export interface Told { readonly name: string; readonly line: string }
export const CONDITIONS: Readonly<Record<ConditionId, Told>> = {
  dust: { name: 'Dust', line: 'Solar gives 3 power, not 4. You see raids half as far ahead.' },
  frost: { name: 'Deep frost', line: 'Ice is everywhere. Habitats use double power.' },
  rush: { name: 'Ore rush', line: 'Prices are high for 60 days, and then they fall.' },
  minefield: { name: 'Old minefield', line: 'Old mines on some routes take people or cargo until you clear them.' },
  festival: { name: 'Festival', line: 'Twice as many people arrive. Each pays 3 a day when comfortable, and ½ when crowded.' },
};
export const QUIET: Told = { name: 'Quiet sky', line: 'Nothing unusual. Enjoy it.' };

export const SHAPES: Readonly<Record<ShapeId, Told>> = {
  ring: { name: 'The ring', line: 'Neighbours on both sides. Raids are small, and come often.' },
  clusters: { name: 'Two clusters', line: 'Quiet, until somebody crosses the gap after hauler 6.' },
  drift: { name: 'The long drift', line: 'Haulers come every 12 days, and want more each time.' },
  core: { name: 'The core', line: 'Three more rich seams. Everybody wants them, in bigger raids.' },
  wrecks: { name: 'The wreck field', line: 'Raiders everywhere, and 2 more crates in each of them.' },
  orbit: { name: 'The slow orbit', line: 'Prices swing up and down, and back again every 48 days.' },
};
/** Where the rocks lie in the small picture of each shape, across and down from 0 to 100. The first is ours. */
export const LAYOUTS: Readonly<Record<ShapeId, readonly (readonly [x: number, y: number, size: number])[]>> = {
  ring: [[50, 88, 9], [22, 74, 6], [12, 44, 7], [28, 18, 6], [58, 12, 7], [84, 30, 6], [86, 62, 7]],
  clusters: [[22, 74, 9], [40, 88, 6], [14, 50, 6], [36, 58, 5], [78, 14, 7], [64, 30, 6], [88, 38, 6]],
  drift: [[12, 86, 9], [28, 72, 6], [40, 56, 7], [54, 46, 6], [66, 34, 6], [80, 24, 7], [92, 10, 5]],
  core: [[50, 92, 8], [50, 46, 19], [14, 70, 6], [12, 26, 6], [86, 22, 6], [88, 68, 6]],
  wrecks: [[50, 86, 8], [20, 80, 4], [34, 62, 4], [12, 48, 5], [30, 26, 4], [50, 40, 4], [56, 12, 5], [72, 30, 4], [88, 46, 5], [72, 62, 4], [86, 80, 4]],
  orbit: [[50, 80, 9], [18, 62, 6], [26, 26, 6], [62, 16, 7], [88, 42, 6], [78, 72, 5]],
};

/** Blueprints that come on top of what the belt already gives. */
const HERE: Readonly<Partial<Record<BlueprintId, Partial<Card>>>> = { salvage: { gain: 'Every ship shot down leaves 3 more crates.' } };
const HULLS = { fighter: { name: 'A fighter', art: 'icon-fighter' }, bastion: { name: 'A bastion', art: 'icon-bastion' } } as const;
export function giftCard(state: GameState, gift: Gift): Card {
  switch (gift.type) {
    case 'blueprint': return { ...BLUEPRINTS[gift.id], ...HERE[gift.id] };
    case 'building': return { name: `A free ${BUILDINGS[gift.kind].name.toLowerCase()}`, art: `icon-${gift.kind}`, gain: ruleOf(state, gift.kind), price: 'It still needs its power and workers.' };
    case 'drills': return { name: gift.n === 1 ? 'A deep drill' : `${gift.n} deep drills`, art: 'icon-mine', gain: `Each makes a mine dig ${DRILL.crates} more crate a day. Tap a mine to put one in.` };
    case 'people': return { name: `${gift.n} more people`, art: 'habitat', gain: 'They move in now, whether or not there is room.', price: 'Mind the air and water.' };
    case 'hull': return { ...HULLS[gift.hull], gain: `Late Fee gets a ${gift.hull}'s hull and guns, and joins every fight in it.` };
  }
}

/** What a contract can bring that was not there before. */
export const NEW_THINGS: Readonly<Partial<Record<NavView | Kind, { readonly name: string; readonly art: string }>>> = {
  scan: { name: 'The map', art: 'icon-scan' }, fleet: { name: 'A fleet', art: 'icon-fleet' }, comms: { name: 'Deals', art: 'icon-comms' }, silo: { name: 'Silos', art: 'icon-silo' }, catcher: { name: 'Catchers', art: 'icon-catcher' }, engine: { name: 'Engines', art: 'icon-engine' },
};

/** Flaws that change nothing in the first contracts: nobody hears from Vex before contract 3, and there are no missiles before contract 5. */
export const MATTERS_FROM: Readonly<Partial<Record<CaptainId, number>>> = { smuggler: 3, botanist: 5 };
export const HARMLESS = 'Their flaw does not matter here.';
/** Flaws that mean something else in the open belt, where there is no trust to lose and no missile to fire. */
export const FLAWS_HERE: Readonly<Partial<Record<CaptainId, string>>> = {
  smuggler: 'Known to everyone, so robbers bring more ships.', botanist: HARMLESS,
};
/** On the score of a round, when what came for everyone was held off. */
export const stoodUpTo = (crisis: CrisisId): string => `Held out against ${CRISES[crisis].name.toLowerCase()}`;
