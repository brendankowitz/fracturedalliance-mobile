import type { Tells } from './tells';

export const burnTells: Tells = {
  cues: {
    ramBegan: { name: 'dock', pitch: -7 }, roar: { name: 'roar' }, overRoar: { name: 'roar', pitch: 6, strength: 1.7 }, engineBroke: { name: 'cough' }, veered: { name: 'dock', pitch: 4 },
    ramShot: { name: 'gun', strength: 0.6 }, ramDown: { name: 'boom', pitch: 5, strength: 0.7 }, ramMissed: { name: 'whoosh' }, rammed: { name: 'impact' },
  },
};
