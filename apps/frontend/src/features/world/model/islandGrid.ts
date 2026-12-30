/** Blocks across the island, away from the viewer and up. */
export const ISLAND_WIDTH = 34;
export const ISLAND_DEPTH = 22;
export const ISLAND_HEIGHT = 24;
/** Ground this low is under water. */
export const WATER_LEVEL = 3;

export const ISLAND_COLUMNS = ISLAND_WIDTH * ISLAND_DEPTH;

/** What a block is made of; 0 is air. The numbers index the colors of the island. */
export const BLOCK = {
  air: 0,
  grass: 1,
  meadow: 2,
  dirt: 3,
  stone: 4,
  sand: 5,
  snow: 6,
  water: 7,
  leaves: 8,
  meadowLeaves: 9,
  log: 10,
  plank: 11,
  roof: 12,
  lamp: 13,
  crop: 14,
  path: 15,
  cloud: 16,
  cobble: 17,
  flag: 18,
  dark: 19,
} as const;

/** The grey block of an island that is not built yet: a flag the drawing reads. */
export const RAW_BLOCK = 32 + BLOCK.grass;
/** Added to a block that stands as grey ground before the install starts. */
export const BASE_FLAG = 64;
/**
 * Added in a scene to a block that is still falling to its place: it hides nothing, and its
 * height above the place is in the data of its column.
 */
export const FLYING_FLAG = 128;

export type Point3 = readonly [number, number, number];

export const getColumn = (x: number, y: number): number => y * ISLAND_WIDTH + x;

export const isOnIsland = (x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < ISLAND_WIDTH && y < ISLAND_DEPTH;

/** The x and y of a column: the reverse of getColumn. */
export const getColumnPlace = (column: number): [number, number] => [
  column % ISLAND_WIDTH,
  Math.floor(column / ISLAND_WIDTH),
];

/** Layer by layer: x fastest, z slowest. */
export const getVoxelIndex = (x: number, y: number, z: number): number =>
  z * ISLAND_COLUMNS + getColumn(x, y);

const isInGrid = (x: number, y: number, z: number): boolean =>
  isOnIsland(x, y) && z >= 0 && z < ISLAND_HEIGHT;

export interface IslandGrid {
  voxels: Uint8Array;
  /** Air outside the grid. */
  get: (x: number, y: number, z: number) => number;
  /** A block outside the grid is ignored. */
  put: (x: number, y: number, z: number, block: number) => void;
}

export const createIslandGrid = (): IslandGrid => {
  const voxels = new Uint8Array(ISLAND_COLUMNS * ISLAND_HEIGHT);

  return {
    voxels,
    get: (x, y, z) =>
      isInGrid(x, y, z) ? (voxels[getVoxelIndex(x, y, z)] as number) : 0,
    put: (x, y, z, block) => {
      if (isInGrid(x, y, z)) {
        voxels[getVoxelIndex(x, y, z)] = block;
      }
    },
  };
};

/** Calls `visit` for a square of columns from `from` to `to`, both included. */
export const forSquare = (
  from: number,
  to: number,
  visit: (a: number, b: number) => void,
): void => {
  for (let b = from; b <= to; b++) {
    for (let a = from; a <= to; a++) {
      visit(a, b);
    }
  }
};

/** A light the island casts at night. */
export interface Lamp {
  position: Point3;
  strength: number;
}

export type BuildingKind =
  | 'tower'
  | 'windmill'
  | 'lighthouse'
  | 'house'
  | 'bridge'
  | 'boat'
  | 'field'
  | 'lampPost';

export interface Building {
  kind: BuildingKind;
  position: Point3;
}
