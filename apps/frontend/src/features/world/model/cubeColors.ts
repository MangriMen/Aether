import type { Patch } from './noise';

import { getPalette, mixColors, type Rgb } from './color';
import { createPatch } from './noise';

/** A place of a block in the cube, each coordinate from 0 to 7. */
export type CubeCell = readonly [number, number, number];

export interface CubeColors {
  /** The color of a built block: a patch, soil below, a slight grain. */
  block: (cell: CubeCell) => Rgb;
  /** The light blocks on top of the faces. */
  highlight: Rgb;
  /** The grey of what is not built. */
  bare: Rgb;
  /** The thin outline of the cube being installed. */
  outline: Rgb;
}

const soilDepth = (x: number, y: number): number =>
  2 + Number((x * 7 + y * 11 + ((x * y) % 3)) % 3 === 0);

const paintBlock = (
  patch: Patch,
  [first, second]: readonly [Rgb, Rgb],
  soil: Rgb,
  [x, y, z]: CubeCell,
): Rgb => {
  let color = patch(x * 0.33 + 2, y * 0.33 + 5, z * 0.33 + 3) ? second : first;

  if (z < soilDepth(x, y)) {
    color = mixColors(color, soil, 0.78);
  }

  const grain = (((x * 13 + y * 29 + z * 47) % 11) / 11 - 0.5) * 0.05;

  return grain > 0
    ? mixColors(color, [255, 255, 255], grain)
    : mixColors(color, [0, 0, 0], -grain);
};

export const createCubeColors = (
  seed: number,
  isNight: boolean,
): CubeColors => {
  const patch = createPatch(seed);
  const [first, second] = getPalette(seed);
  const dimmed = (color: Rgb) =>
    isNight ? mixColors(color, [30, 38, 54], 0.02) : color;
  const palette = [dimmed(first), dimmed(second)] as const;
  const soil: Rgb = isNight ? [153, 102, 69] : [128, 92, 66];
  const bare: Rgb = isNight ? [128, 134, 142] : [150, 158, 167];

  return {
    block: (cell) => paintBlock(patch, palette, soil, cell),
    highlight: isNight ? [214, 220, 230] : [246, 248, 251],
    bare,
    outline: isNight ? [172, 179, 190] : bare,
  };
};
