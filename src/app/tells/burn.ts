import { canDodge, enginesOn, flightLeft } from '@game/move';
import { DAY } from '@game/content';
import { nameOf } from './belt';
import type { Tells } from './tells';
import { days } from './words';

export const burnTells: Tells = {
  notes: {
    underWay: () => 'Engines burning. Hold on to your cups.',
    'arrived there': ({ beside }, state) => (beside === null ? 'Here we are. It is very quiet.' : `Here we are, beside ${nameOf(state, beside)}.`),
    halted: () => 'Engines off. We lie still again.',
    ranDry: () => 'The ember has run out. We stay where we are.',
    stalled: () => 'No engine runs. If none starts within a day, we stop here.',
    wentCold: () => 'The engines have gone cold. We lie still, and the hauler can land again.',
    missedUs: ({ what }) => ({ raid: 'The raiders found nobody, and went home cross.', gunship: 'The gunship found nobody, and has gone home to think.', missiles: 'The missiles came down where we used to be. Nobody was in.' })[what],
    crushed: () => 'We flew into some old mines. The rock did not notice.',
  },
  cues: {
    ramBegan: { name: 'dock', pitch: -7 }, roar: { name: 'roar' }, overRoar: { name: 'roar', pitch: 6, strength: 1.7 }, engineBroke: { name: 'cough' }, veered: { name: 'dock', pitch: 4 },
    ramShot: { name: 'gun', strength: 0.6 }, ramDown: { name: 'boom', pitch: 5, strength: 0.7 }, ramMissed: { name: 'whoosh' }, collided: { name: 'impact' },
    underWay: { name: 'roar', strength: 1.3 }, 'arrived there': { name: 'built', pitch: -5 }, halted: { name: 'dock', pitch: -5 }, ranDry: { name: 'cough', strength: 0.6 }, stalled: { name: 'cough', pitch: 4 }, wentCold: { name: 'cough', pitch: -5 }, missedUs: { name: 'whoosh', strength: 1.4 }, crushed: { name: 'boom', pitch: 3 },
  },
  urgent(state) {
    if (state.burn.flight !== null && enginesOn(state) === 0) return `No engine runs. Start one within ${days(flightLeft(state))}, or we stop here.`;
    const attack = canDodge(state);
    return attack === null ? null : `${{ raid: 'Raid', gunship: 'Gunship', missiles: 'Missiles' }[attack.what]} in ${days(attack.ticks)}. Move the rock before then, and ${attack.what === 'gunship' ? 'it' : 'they'} will miss.`;
  },
  calm: (state) => (state.burn.flight === null ? null : `Under way. ${days(Math.max(DAY, flightLeft(state)))} to go.`),
};
