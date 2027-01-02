/** Channels from 0 to 255; not necessarily whole. */
export type Rgb = readonly [number, number, number];

/** From `from` at 0 to `to` at 1. */
export const mixColors = (from: Rgb, to: Rgb, share: number): Rgb => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
  from[2] + (to[2] - from[2]) * share,
];

/** The two main colors of a world. */
export type Palette = readonly [Rgb, Rgb];

const PALETTES: readonly Palette[] = [
  [
    [59, 143, 201],
    [143, 185, 68],
  ],
  [
    [184, 80, 58],
    [232, 160, 74],
  ],
  [
    [220, 184, 99],
    [79, 159, 156],
  ],
  [
    [109, 95, 181],
    [185, 166, 223],
  ],
  [
    [47, 106, 128],
    [95, 181, 166],
  ],
  [
    [221, 148, 170],
    [114, 165, 107],
  ],
  [
    [193, 116, 77],
    [100, 173, 151],
  ],
  [
    [93, 140, 192],
    [166, 205, 230],
  ],
  [
    [117, 129, 143],
    [169, 184, 176],
  ],
  [
    [141, 95, 61],
    [223, 168, 56],
  ],
  [
    [75, 127, 90],
    [168, 196, 106],
  ],
  [
    [180, 90, 120],
    [232, 183, 160],
  ],
];

export const getPalette = (seed: number): Palette =>
  PALETTES[(seed >>> 0) % PALETTES.length] as Palette;

/** A number whose colors are grey: where there is no world of its own to show. */
export const PLAIN_WORLD_SEED = 8;

/** The color a world goes by, for CSS. */
export const getWorldColor = (seed: number): string =>
  `rgb(${getPalette(seed)[0].join(' ')})`;
