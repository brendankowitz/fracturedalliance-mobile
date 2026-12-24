import { render, screen } from '@testing-library/react';
import { it } from 'vitest';
import { BUILD_TICKS, DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { newBuilding } from '@game/state';
import { step } from '@game/step';
import { Session } from '../Session';
import { rockView } from './RockView';

it('says for how many days a deep vein still lasts', () => {
  const state = newGame('2', 4, { ...PLAIN, blueprints: ['veins'] }), [anvil] = state.rocks, cell = anvil.site.seams.findIndex((ore) => ore !== null);
  anvil.buildings.push(newBuilding(99, 'mine', cell, BUILD_TICKS));
  for (let n = 0; n < 3 * DAY; n += 1) step(state);
  const session = new Session(state, [], false);
  session.looks.board = { kind: null, cell };
  render(<rockView.Panel session={session} />);
  screen.getByText(/for 3[78] days more/);
});
