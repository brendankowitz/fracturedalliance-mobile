/** Flying the rock: overburn, veer off, and brace. Not built yet: no contract that opens it can be played. */
import type { ReactElement } from 'react';
import type { View } from './view';

function BurnPanel(): ReactElement { return <div className="slot" />; }

export const burnView: View<'burn'> = {
  id: 'burn',
  scene: 'burn',
  Panel: BurnPanel,
};
