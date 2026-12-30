import type { Rgb } from './color';
import type { WorldState } from './world';

import { getIslandColors } from './islandColors';
import { createColumns, damageIsland, type Columns } from './islandDamage';
import {
  BASE_FLAG,
  createIslandGrid,
  getVoxelIndex,
  ISLAND_COLUMNS,
  ISLAND_HEIGHT,
  RAW_BLOCK,
  type Building,
  type IslandGrid,
  type Lamp,
} from './islandGrid';
import { addClouds, growTrees } from './islandNature';
import { createSite } from './islandSite';
import { createTerrain } from './islandTerrain';
import { buildVillage } from './islandVillage';
import { createPatch, createValueNoise } from './noise';
import { createShapeRandom } from './seed';
import { getBuildLevel } from './world';

export interface IslandInput {
  seed: number;
  secondsPlayed: number;
  /** An install shows the finished island part by part, see islandInstallOrder. */
  state: WorldState;
}

export interface Island extends Columns {
  seed: number;
  /** A block per cell, see getVoxelIndex; BASE_FLAG marks the ground of an install. */
  voxels: Uint8Array;
  /** The height of the ground of every column; 0 outside the island. */
  heights: Int8Array;
  /** How many blocks of every column stand as grey ground before an install. */
  baseHeights: Uint8Array;
  lamps: Lamp[];
  buildings: Building[];
  /** The color of every kind of block, at the index of the block. */
  colors: Rgb[];
}

const getBaseHeights = (heights: Int8Array): Uint8Array =>
  Uint8Array.from(heights, (height) =>
    height ? Math.max(2, Math.round(height * 0.6)) : 0,
  );

/** Calls `visit` for every block of the base. */
const forBase = (
  grid: IslandGrid,
  baseHeights: Uint8Array,
  visit: (index: number) => void,
): void => {
  baseHeights.forEach((height, column) => {
    for (let z = 0; z < height; z++) {
      const index = getVoxelIndex(column, 0, z);

      if (grid.voxels[index]) {
        visit(index);
      }
    }
  });
};

export const createIsland = ({
  seed,
  secondsPlayed,
  state,
}: IslandInput): Island => {
  const random = createShapeRandom(seed);
  const noise = createValueNoise(random);
  const grid = createIslandGrid();
  const site = createSite(
    createTerrain(grid, seed, random, noise, createPatch(seed)),
  );
  const level = getBuildLevel(secondsPlayed);
  buildVillage(site, seed, level);
  growTrees(site, random, noise, level);
  addClouds(site, random);

  const { heights, lamps, buildings } = site;
  let columns = createColumns();
  let baseHeights: Uint8Array = new Uint8Array(ISLAND_COLUMNS);

  if (state === 'broken') {
    columns = damageIsland(site, seed, noise);
  } else {
    baseHeights = getBaseHeights(heights);
    forBase(grid, baseHeights, (index) => {
      grid.voxels[index] = (grid.voxels[index] as number) | BASE_FLAG;
    });
  }

  const island = {
    seed,
    colors: getIslandColors(seed),
    voxels: grid.voxels,
    heights,
    baseHeights,
    lamps,
    buildings,
    ...columns,
  };

  if (state !== 'absent') {
    return island;
  }

  // Nothing is installed: only the grey ground.
  const voxels = new Uint8Array(ISLAND_COLUMNS * ISLAND_HEIGHT);
  forBase(grid, baseHeights, (index) => {
    voxels[index] = RAW_BLOCK | BASE_FLAG;
  });

  return { ...island, voxels, lamps: [], buildings: [] };
};
