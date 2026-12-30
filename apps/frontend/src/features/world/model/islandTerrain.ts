import type { Noise, Patch } from './noise';

import {
  BLOCK,
  getColumn,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  isOnIsland,
  SIDES,
  WATER_LEVEL,
  type IslandGrid,
} from './islandGrid';
import { randomIndex, type Random } from './seed';
import { stableExp, stableSin } from './stableMath';

const LANDSCAPES = ['lake', 'river', 'mesa'] as const;

type Landscape = (typeof LANDSCAPES)[number];

const getLandscape = (seed: number): Landscape =>
  LANDSCAPES[(seed >>> 5) % LANDSCAPES.length] as Landscape;

export interface Terrain {
  grid: IslandGrid;
  /** The height of the ground of every column; 0 outside the island. */
  heights: Int8Array;
  patch: Patch;
  landscape: Landscape;
  /** Where the mountain and the water are, across the island. */
  peakX: number;
  waterX: number;
}

// Above this layer there are only buildings, trees and clouds.
const GROUND_LAYERS = ISLAND_HEIGHT - 6;

const isLand = (terrain: Terrain, x: number, y: number): boolean =>
  isOnIsland(x, y) && (terrain.heights[getColumn(x, y)] as number) > 0;

export const isWet = (terrain: Terrain, x: number, y: number): boolean =>
  isLand(terrain, x, y) &&
  (terrain.heights[getColumn(x, y)] as number) <= WATER_LEVEL;

export const isDry = (terrain: Terrain, x: number, y: number): boolean =>
  isLand(terrain, x, y) &&
  (terrain.heights[getColumn(x, y)] as number) > WATER_LEVEL;

const getSurface = (terrain: Terrain, x: number, y: number, h: number) => {
  if (h <= WATER_LEVEL) {
    return BLOCK.sand;
  }

  if (h >= 11) {
    return BLOCK.snow;
  }

  const isShore =
    h === WATER_LEVEL + 1 &&
    SIDES.some(([a, b]) => isWet(terrain, x + a, y + b));

  if (isShore) {
    return BLOCK.sand;
  }

  return terrain.patch((x + 40) * 0.17, (y + 40) * 0.2)
    ? BLOCK.meadow
    : BLOCK.grass;
};

/** Writes the ground of a column from its height: again after it is levelled. */
export const fillColumn = (terrain: Terrain, x: number, y: number): void => {
  const height = terrain.heights[getColumn(x, y)] as number;

  for (let z = 0; z < GROUND_LAYERS; z++) {
    const depth = height - 1 - z;
    let block: number = depth < 3 ? BLOCK.dirt : BLOCK.stone;

    if (depth < 0) {
      block = z < WATER_LEVEL ? BLOCK.water : BLOCK.air;
    } else if (depth === 0) {
      block = getSurface(terrain, x, y, height);
    }

    terrain.grid.put(x, y, z, block);
  }
};

// The edge is cut in large steps and the corners are round.
const isInOutline = (noise: Noise, x: number, y: number): boolean => {
  const fromSideX = Math.min(x, ISLAND_WIDTH - 1 - x);
  const fromSideY = Math.min(y, ISLAND_DEPTH - 1 - y);
  const cornerX = Math.max(0, 6 - fromSideX);
  const cornerY = Math.max(0, 6 - fromSideY);
  const room = 6.5 - Math.sqrt(cornerX * cornerX + cornerY * cornerY);

  return room > noise((x >> 1) * 0.6 + 3, (y >> 1) * 0.6 + 5) * 4.2 - 0.9;
};

/** The one piece of land around the middle. */
const findLand = (noise: Noise): Set<number> => {
  const start = [ISLAND_WIDTH >> 1, ISLAND_DEPTH >> 1] as const;
  const land = new Set([getColumn(...start)]);
  const queue: (readonly [number, number])[] = [start];

  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const [a, b] of SIDES) {
      const x = next[0] + a;
      const y = next[1] + b;
      const column = getColumn(x, y);

      if (isOnIsland(x, y) && !land.has(column) && isInOutline(noise, x, y)) {
        land.add(column);
        queue.push([x, y]);
      }
    }
  }

  return land;
};

interface Relief {
  landscape: Landscape;
  peakX: number;
  peakHeight: number;
  waterX: number;
  riverPhase: number;
}

const PEAK_Y = ISLAND_DEPTH * 0.8;
const WATER_Y = ISLAND_DEPTH * 0.24;

const drawRelief = (random: Random, landscape: Landscape): Relief => {
  const peakX = ISLAND_WIDTH * (0.18 + 0.64 * random());
  const peakHeight = 5.5 + random() * 3.5;
  const waterSide = peakX > ISLAND_WIDTH / 2 ? 0.3 : 0.68;
  const waterX = ISLAND_WIDTH * waterSide + random() * 3;

  return {
    landscape,
    peakX,
    peakHeight,
    waterX,
    riverPhase: random() * 6,
  };
};

const fractal = (noise: Noise, x: number, y: number): number =>
  noise(x, y) * 0.62 +
  noise(x * 2.1 + 7, y * 2.1 + 3) * 0.26 +
  noise(x * 4.3 + 1, y * 4.3 + 9) * 0.12;

/** A mountain at the back, a lake or a river at the front, ledges on a mesa. */
const getHeight = (
  noise: Noise,
  relief: Relief,
  x: number,
  y: number,
): number => {
  const { peakX, peakHeight, waterX } = relief;
  const mountain = stableExp(
    -(((x - peakX) * (x - peakX)) / 30 + ((y - PEAK_Y) * (y - PEAK_Y)) / 16),
  );
  let height =
    4.6 +
    (fractal(noise, x * 0.12, y * 0.14) - 0.5) * 6 +
    (y / ISLAND_DEPTH) * 2.6 +
    peakHeight * mountain;

  if (relief.landscape === 'river') {
    const bed =
      waterX +
      stableSin(y * 0.33 + relief.riverPhase) * 3.2 +
      (y - WATER_Y) * 0.25;
    height = Math.min(
      height,
      WATER_LEVEL - 1 + Math.max(0, Math.abs(x - bed) - 1.7) * 1.7,
    );
  } else {
    const lake = stableExp(
      -(
        ((x - waterX) * (x - waterX)) / 34 +
        ((y - WATER_Y) * (y - WATER_Y)) / 15
      ),
    );
    height -= 6 * lake;
  }

  if (relief.landscape === 'mesa' && height >= 5) {
    height = 4 + Math.round((height - 4) / 3) * 3;
  }

  const whole = Math.max(1, Math.min(14, Math.round(height)));

  return whole <= WATER_LEVEL ? Math.min(whole, WATER_LEVEL - 1) : whole;
};

export const createTerrain = (
  grid: IslandGrid,
  seed: number,
  random: Random,
  noise: Noise,
  patch: Patch,
): Terrain => {
  const land = findLand(noise);
  const relief = drawRelief(random, getLandscape(seed));
  const heights = new Int8Array(ISLAND_COLUMNS);

  for (const column of land) {
    const x = column % ISLAND_WIDTH;
    heights[column] = getHeight(
      noise,
      relief,
      x,
      Math.floor(column / ISLAND_WIDTH),
    );
  }

  const terrain: Terrain = {
    grid,
    heights,
    patch,
    landscape: relief.landscape,
    peakX: relief.peakX,
    waterX: relief.waterX,
  };

  for (const column of land) {
    fillColumn(
      terrain,
      column % ISLAND_WIDTH,
      Math.floor(column / ISLAND_WIDTH),
    );
  }

  return terrain;
};

/** A random column a tree or a pit can be at, the edge left out by `margin`. */
export const randomColumn = (
  random: Random,
  margin: number,
): [number, number] => [
  margin + randomIndex(random, ISLAND_WIDTH - 2 * margin),
  margin + randomIndex(random, ISLAND_DEPTH - 2 * margin),
];
