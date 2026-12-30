import { getPalette, mixColors, type Rgb } from './color';
import { BLOCK } from './islandGrid';

const ROOFS: readonly Rgb[] = [
  [158, 74, 56],
  [88, 102, 126],
  [204, 164, 92],
];
const SHADE: Rgb = [26, 58, 56];

/** The color of every kind of block, at the index of the block; air is black. */
export const getIslandColors = (seed: number): Rgb[] => {
  const [first, second] = getPalette(seed);
  const roof = ROOFS[(seed >>> 12) % ROOFS.length] as Rgb;
  const byName: Record<keyof typeof BLOCK, Rgb> = {
    air: [0, 0, 0],
    grass: first,
    meadow: second,
    dirt: [140, 104, 78],
    stone: [132, 135, 141],
    sand: mixColors(second, [224, 206, 168], 0.72),
    snow: [246, 248, 251],
    water: mixColors([58, 128, 170], first, 0.22),
    leaves: mixColors(first, SHADE, 0.42),
    meadowLeaves: mixColors(second, SHADE, 0.42),
    log: [98, 74, 56],
    plank: [220, 202, 170],
    roof: mixColors(roof, first, 0.18),
    lamp: [255, 206, 120],
    crop: [222, 186, 92],
    path: [196, 176, 142],
    cloud: [250, 251, 253],
    cobble: [160, 164, 170],
    flag: [206, 78, 66],
    dark: [66, 52, 44],
  };
  const colors: Rgb[] = [];

  for (const [name, color] of Object.entries(byName)) {
    colors[BLOCK[name as keyof typeof BLOCK]] = color;
  }

  return colors;
};
