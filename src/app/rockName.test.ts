import { afterEach, expect, it } from 'vitest';
import { ANVIL, called, rockName } from './rockName';

afterEach(() => { rockName.is = ANVIL; });

it.each(['Teapot', 'Anvil', 'Anvil II', 'New Anvil', 'n', '$&', '$1 $$ $`'])('gives the rock its name wherever Anvil was written: %s', (name) => {
  rockName.is = name;
  expect(called('Fly Anvil there. So is Anvil.')).toBe(`Fly ${name} there. So is ${name}.`);
});
it.each(['Anvil II', 'New Anvil'])('leaves alone a name that is there already: %s', (name) => {
  rockName.is = name;
  expect(called(`Raiders at ${name}! Pull a line from Anvil.`)).toBe(`Raiders at ${name}! Pull a line from ${name}.`);
  expect(called(called('Fly Anvil there.'))).toBe(`Fly ${name} there.`);
});
