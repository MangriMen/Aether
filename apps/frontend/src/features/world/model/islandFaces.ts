import type { IslandScene } from './islandScene';

import {
  FLYING_FLAG,
  getColumnPlace,
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  type Point3,
} from './islandGrid';

/** The sides of a block that can be seen: the top, then the four walls. */
export const FACE_NORMALS: readonly Point3[] = [
  [0, 0, 1],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
];

// The column each wall looks at.
const NEIGHBOR = [0, 1, -1, ISLAND_WIDTH, -ISLAND_WIDTH];

export interface IslandFaces {
  /** x, y, z and side of every face, side by side. */
  data: Uint8Array;
  /** Where the faces of each side start in `data`, in faces, and how many there are. */
  sides: readonly { start: number; count: number }[];
}

const getLift = ({ columns }: IslandScene, column: number) =>
  columns[column * 4] as number;
const getCut = ({ columns }: IslandScene, column: number) =>
  columns[column * 4 + 1] as number;
const getBlock = ({ voxels }: IslandScene, column: number, z: number) =>
  z < ISLAND_HEIGHT ? (voxels[z * ISLAND_COLUMNS + column] as number) : 0;

// A block in the air is drawn whole and hides nothing.
const isFlying = (block: number) => (block & FLYING_FLAG) !== 0;

const hasBlock = (scene: IslandScene, column: number, z: number) => {
  const block = getBlock(scene, column, z);

  return block !== 0 && !isFlying(block);
};

/** Adds the faces of one column to the list of their side. */
const pickColumn = (
  scene: IslandScene,
  column: number,
  lists: number[][],
): void => {
  const cut = getCut(scene, column);
  const [x, y] = getColumnPlace(column);
  const isEdge = [
    false,
    x === ISLAND_WIDTH - 1,
    x === 0,
    y === ISLAND_DEPTH - 1,
    y === 0,
  ];

  const isOpen = (side: number, z: number) => {
    // A block above covers the top; a neighbor covers a wall if it stands as high and level.
    if (side === 0) {
      return !(cut > z + 1 && hasBlock(scene, column, z + 1));
    }

    const next = column + (NEIGHBOR[side] as number);

    return (
      isEdge[side] ||
      getLift(scene, next) !== getLift(scene, column) ||
      getCut(scene, next) < Math.min(z + 1, cut) ||
      !hasBlock(scene, next, z)
    );
  };

  for (let z = 0; z < ISLAND_HEIGHT && z < cut; z++) {
    const block = getBlock(scene, column, z);

    if (!block) {
      continue;
    }

    lists.forEach((list, side) => {
      if (isFlying(block) || isOpen(side, z)) {
        list.push(x, y, z, side);
      }
    });
  }
};

/**
 * The faces that no neighbor covers: more than three quarters are covered, and drawing them
 * would be wasted.
 */
export const pickFaces = (scene: IslandScene): IslandFaces => {
  const lists: number[][] = FACE_NORMALS.map(() => []);

  for (let column = 0; column < ISLAND_COLUMNS; column++) {
    pickColumn(scene, column, lists);
  }

  let start = 0;
  const sides = lists.map((list) => {
    const side = { start, count: list.length / 4 };
    start += side.count;

    return side;
  });

  return { data: Uint8Array.from(lists.flat()), sides };
};
