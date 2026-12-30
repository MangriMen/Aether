import type { Island } from './island';
import type { InstallStyle } from './world';

import { grow } from './growth';
import {
  getColumn,
  getVoxelIndex,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  isOnIsland,
  SIDES,
  WATER_LEVEL,
} from './islandGrid';
import { createValueNoise, type Noise } from './noise';
import { createShapeRandom } from './seed';
import { randomDelay } from './stableMath';

/** At what share of the install, from 0 to 1, each thing appears. */
export interface IslandInstallOrder {
  /** Per cell of the island, see getVoxelIndex; meaningless for air. */
  blocks: Float32Array;
  /** Per lamp of the island: when its light goes on. */
  lamps: number[];
}

// A stream of its own for the edge of the growth.
const GROWTH_SALT = 0x6a09e667;

const clamp = (value: number, max: number): number =>
  Math.max(0, Math.min(max, value));

const getTop = (voxels: Uint8Array, column: number): number => {
  let top = -1;

  for (let z = 0; z < ISLAND_HEIGHT; z++) {
    if (voxels[getVoxelIndex(column, 0, z)]) {
      top = z;
    }
  }

  return top;
};

/** A column after a column from left to right, each from the bottom up. */
const getFallTimes = (noise: Noise) => (column: number, z: number) => {
  const x = column % ISLAND_WIDTH;
  const y = Math.floor(column / ISLAND_WIDTH);
  const sweep = ((x & 1 ? y : ISLAND_DEPTH - y) / ISLAND_DEPTH) * 1.6;
  const start = clamp(
    (x + sweep + noise(x * 0.5, y * 0.5) * 3 - 1.5) / (ISLAND_WIDTH + 1),
    1,
  );

  return 0.002 + start * 0.8 + (z / ISLAND_HEIGHT) * 0.19;
};

/** The land is reached from the whole left shore, unevenly: bays and capes. */
const growFromLeft = (seed: number, heights: Int8Array): Float32Array => {
  const random = createShapeRandom(seed ^ GROWTH_SALT);
  const slow = Array.from(
    { length: ISLAND_COLUMNS },
    () => 0.25 + randomDelay(random(), 1.4),
  );
  const land = [...heights.keys()].filter((column) => heights[column]);
  const shore = Math.min(...land.map((column) => column % ISLAND_WIDTH));
  const starts = land
    .filter((column) => column % ISLAND_WIDTH < shore + 3)
    .map((column) => [column, slow[column] as number] as const);
  const getNeighbors = (column: number) =>
    SIDES.flatMap(([a, b]) => {
      const x = (column % ISLAND_WIDTH) + a;
      const y = Math.floor(column / ISLAND_WIDTH) + b;

      return isOnIsland(x, y) && heights[getColumn(x, y)]
        ? [getColumn(x, y)]
        : [];
    });

  const { order, time } = grow({ slow, starts, getNeighbors });
  const last = time[order.at(-1) as number] || 1;

  return time.map((when) => (when > 1e8 ? 0.9 : when / last));
};

/** Evens out single columns that run ahead of the edge. */
const smooth = (times: Float32Array, heights: Int8Array): Float32Array =>
  times.map((time, column) => {
    let sum = 0;
    let count = 0;

    for (let dy = -1; dy < 2; dy++) {
      for (let dx = -1; dx < 2; dx++) {
        const x = (column % ISLAND_WIDTH) + dx;
        const y = Math.floor(column / ISLAND_WIDTH) + dy;

        if (isOnIsland(x, y) && heights[getColumn(x, y)]) {
          sum += times[getColumn(x, y)] as number;
          count++;
        }
      }
    }

    return count ? sum / count : time;
  });

/**
 * The ground spreads from left to right, so what is left can be seen; houses and
 * trees rise a little behind it.
 */
const getSetTimes = (island: Island, noise: Noise) => {
  const { seed, heights, voxels } = island;
  const times = smooth(growFromLeft(seed, heights), heights);

  const reached = (column: number, z: number): number => {
    const x = column % ISLAND_WIDTH;
    const y = Math.floor(column / ISLAND_WIDTH);
    const share = x / ISLAND_WIDTH;
    const grown = times[column] as number;

    if (z >= Math.max(heights[column] as number, WATER_LEVEL)) {
      return (
        0.06 + (grown * 0.12 + share * 0.88) * 0.8 + (z / ISLAND_HEIGHT) * 0.16
      );
    }

    const bays = (noise(x * 0.3 + 5, y * 0.3 + 5) - 0.5) * 0.24;

    return (
      Math.max(0, grown * 0.45 + share * 0.55 + bays) * 0.88 +
      (z / ISLAND_HEIGHT) * 0.06
    );
  };

  // The last block arrives right at the end of the install.
  let most = 0;

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    const top = getTop(voxels, column);

    if (top >= 0) {
      most = Math.max(most, reached(column, top));
    }
  }

  // A block below the top of its column can come out a little past the end.
  return (column: number, z: number) =>
    Math.min(1, 0.002 + (reached(column, z) / most) * 0.98);
};

/** For an island that is installing: the one of a ready state. */
export const getIslandInstallOrder = (
  island: Island,
  style: InstallStyle,
): IslandInstallOrder => {
  // The same noise the island was shaped with.
  const noise = createValueNoise(createShapeRandom(island.seed));
  const getTime =
    style === 'set' ? getSetTimes(island, noise) : getFallTimes(noise);
  const blocks = new Float32Array(island.voxels.length);

  island.voxels.forEach((block, index) => {
    if (block) {
      blocks[index] = getTime(
        index % ISLAND_COLUMNS,
        Math.floor(index / ISLAND_COLUMNS),
      );
    }
  });

  const lamps = island.lamps.map(({ position: [x, y, z] }) => {
    if (style === 'fall') {
      return Math.min(1, (x + 3) / ISLAND_WIDTH);
    }

    const column = getColumn(
      clamp(Math.floor(x), ISLAND_WIDTH - 1),
      clamp(Math.floor(y), ISLAND_DEPTH - 1),
    );

    return Math.min(1, getTime(column, z) + 0.04);
  });

  return { blocks, lamps };
};
