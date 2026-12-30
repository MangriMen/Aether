import type { Site } from './islandSite';
import type { Noise } from './noise';

import {
  BLOCK,
  getColumn,
  ISLAND_DEPTH,
  ISLAND_WIDTH,
  isOnIsland,
  WATER_LEVEL,
} from './islandGrid';
import { isDry, randomColumn } from './islandTerrain';
import { randomIndex, type Random } from './seed';

// The more is built, the fewer trees are left.
const TREES = [15, 12, 11, 10, 9] as const;

const forAround = (visit: (a: number, b: number) => void): void => {
  for (let a = -1; a < 2; a++) {
    for (let b = -1; b < 2; b++) {
      visit(a, b);
    }
  }
};

const canGrow = (site: Site, x: number, y: number): boolean => {
  const height = site.heights[getColumn(x, y)] as number;

  if (!isDry(site, x, y) || site.used[getColumn(x, y)] || height > 10) {
    return false;
  }

  const isBeach =
    height === WATER_LEVEL + 1 &&
    site.grid.get(x, y, height - 1) === BLOCK.sand;

  if (isBeach) {
    return false;
  }

  let isFree = true;
  forAround((a, b) => {
    const column = getColumn(x + a, y + b);

    if (
      isOnIsland(x + a, y + b) &&
      (site.used[column] || (site.heights[column] as number) > height + 2)
    ) {
      isFree = false;
    }
  });

  return isFree;
};

/** One flat layer of leaves: a whole square or a cross. */
const growLeaves = (
  site: Site,
  [x, y, z]: readonly [number, number, number],
  leaves: number,
  isWhole: boolean,
): void => {
  forAround((a, b) => {
    if ((isWhole || !a || !b) && !site.grid.get(x + a, y + b, z)) {
      site.grid.put(x + a, y + b, z, leaves);
    }
  });
};

const growTree = (site: Site, noise: Noise, x: number, y: number): void => {
  const z = site.heights[getColumn(x, y)] as number;
  const leaves =
    site.grid.get(x, y, z - 1) === BLOCK.grass
      ? BLOCK.meadowLeaves
      : BLOCK.leaves;
  const isFir = noise(x * 0.2 + 5, y * 0.2 + 8) > 0.5;

  forAround((a, b) => {
    if (isOnIsland(x + a, y + b)) {
      site.used[getColumn(x + a, y + b)] = 1;
    }
  });
  site.grid.put(x, y, z, BLOCK.log);

  if (isFir) {
    growLeaves(site, [x, y, z + 1], leaves, true);
    growLeaves(site, [x, y, z + 2], leaves, false);
    growLeaves(site, [x, y, z + 3], leaves, false);
    site.grid.put(x, y, z + 4, leaves);
    site.grid.put(x, y, z + 5, leaves);
  } else {
    site.grid.put(x, y, z + 1, BLOCK.log);
    growLeaves(site, [x, y, z + 2], leaves, true);
    growLeaves(site, [x, y, z + 3], leaves, true);
    growLeaves(site, [x, y, z + 4], leaves, false);
  }
};

export const growTrees = (
  site: Site,
  random: Random,
  noise: Noise,
  level: number,
): void => {
  const wanted = TREES[level] ?? 0;

  for (let grown = 0, tries = 0; grown < wanted && tries < 400; tries++) {
    const [x, y] = randomColumn(random, 1);

    if (canGrow(site, x, y)) {
      growTree(site, noise, x, y);
      grown++;
    }
  }
};

type Shape = readonly (readonly [number, number])[];

const CLOUDS: readonly Shape[] = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
];
const CLOUD_LAYER = 19;

/** Every square of the shape is two blocks wide and deep. */
const putCloud = (
  site: Site,
  shape: Shape,
  [x, y, z]: readonly [number, number, number],
): void => {
  for (const [a, b] of shape) {
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ] as const) {
      site.grid.put(x + a * 2 + i, y + b * 2 + j, z, BLOCK.cloud);
    }
  }
};

/** Two low clouds: one over the mountain, one on the other side. */
export const addClouds = (site: Site, random: Random): void => {
  const first = CLOUDS[randomIndex(random, CLOUDS.length)] as Shape;
  const second = CLOUDS[randomIndex(random, CLOUDS.length)] as Shape;
  const isPeakRight = site.peakX > ISLAND_WIDTH / 2;
  const farX = isPeakRight ? 2 : ISLAND_WIDTH - 9;

  putCloud(site, first, [
    farX,
    ISLAND_DEPTH - 9 + randomIndex(random, 3),
    CLOUD_LAYER - 3,
  ]);
  putCloud(site, second, [
    Math.round(site.peakX) + (isPeakRight ? -9 : 3),
    ISLAND_DEPTH - 6,
    CLOUD_LAYER + 1,
  ]);
};
