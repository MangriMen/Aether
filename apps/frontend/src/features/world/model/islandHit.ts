import type { IslandView } from './islandProgram';
import type { IslandScene } from './islandScene';

import { getCamera } from './islandCamera';
import {
  ISLAND_COLUMNS,
  ISLAND_DEPTH,
  ISLAND_HEIGHT,
  ISLAND_WIDTH,
  type Point3,
} from './islandGrid';

// Far enough in front of the island and behind it, in blocks, and short enough a step not to
// pass a corner of a block by.
const REACH = 90;
const STEP = 0.25;

const isFilled = (
  { voxels, columns }: IslandScene,
  [x, y, z]: Point3,
): boolean => {
  if (x < 0 || y < 0 || x >= ISLAND_WIDTH || y >= ISLAND_DEPTH) {
    return false;
  }

  const column = Math.floor(y) * ISLAND_WIDTH + Math.floor(x);
  // A column stands lifted and may be cut short, as the drawing takes it.
  const height = z - (columns[column * 4] as number);

  if (z < 0 || height < 0 || height >= (columns[column * 4 + 1] as number)) {
    return false;
  }

  const level = Math.floor(height);

  return (
    level < ISLAND_HEIGHT &&
    (voxels[level * ISLAND_COLUMNS + column] as number) > 0
  );
};

/**
 * Whether a block of the island is seen at this pixel of its picture, counted from the top
 * left, with the island turned by `yaw`.
 */
export const isOnIsland = (
  scene: IslandScene,
  { width, height, pad }: IslandView,
  yaw: number,
  x: number,
  y: number,
): boolean => {
  const { right, up, toViewer, scale, middle } = getCamera(
    width,
    height,
    pad,
    yaw,
  );
  const across = (x - middle[0]) / scale;
  const above = (height - y - middle[1]) / scale;
  const center: Point3 = [ISLAND_WIDTH / 2, ISLAND_DEPTH / 2, 0];
  const at = (depth: number, i: 0 | 1 | 2) =>
    center[i] + right[i] * across + up[i] * above + toViewer[i] * depth;

  for (let depth = REACH; depth > -REACH; depth -= STEP) {
    if (isFilled(scene, [at(depth, 0), at(depth, 1), at(depth, 2)])) {
      return true;
    }
  }

  return false;
};
