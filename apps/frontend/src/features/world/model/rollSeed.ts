import { getPalette } from './color';

const drawSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

/**
 * A new number for a world. Its color is never the one of `previous`: where nothing is drawn,
 * the color is all that shows the change.
 */
export const rollSeed = (previous?: number): number => {
  let seed = drawSeed();

  while (previous !== undefined && getPalette(seed) === getPalette(previous)) {
    seed = drawSeed();
  }

  return seed;
};
