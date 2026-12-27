import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** This file is loaded in the live game too, so a bare `.rings` in it would change the key that rings there. */
it('the style of the glass changes nothing outside the glass', () => {
  const css = readFileSync('src/app/components/glass/glass.css', 'utf8').replace(/\/\*.*?\*\//gs, '');
  const moves = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name);
  expect(moves.filter((name) => name?.startsWith('glass-') !== true)).toEqual([]);
  const rules = css.replace(/@keyframes [\w-]+ \{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]*\{/g, ''), selectors = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(([, all = '']) => all.split(/,(?![^()]*\))/)).map((one) => one.trim());
  expect(selectors.length).toBeGreaterThan(100);
  expect(selectors.filter((one) => !/\.glassy(?![\w-])/.test(one))).toEqual([]);
});
