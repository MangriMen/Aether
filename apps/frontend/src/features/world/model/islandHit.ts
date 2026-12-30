import type { IslandScene } from './islandScene';

import { getCamera, ISLAND_CENTER } from './islandCamera';
import {
  FLYING_FLAG,
  getColumn,
  getVoxelIndex,
  ISLAND_HEIGHT,
  isOnIsland,
  type Point3,
} from './islandGrid';
import { getIslandView, type IslandRequest } from './islandPicture';

// Far enough in front of the island and behind it, in blocks, and short enough a step not to
// pass a corner of a block by.
const REACH = 90;
const STEP = 0.25;

const isFilled = (
  { voxels, columns }: IslandScene,
  [x, y, z]: Point3,
): boolean => {
  if (!isOnIsland(x, y) || z < 0) {
    return false;
  }

  const [left, near] = [Math.floor(x), Math.floor(y)];
  const column = getColumn(left, near);
  // A column stands lifted and may be cut short, as the drawing takes it.
  const height = z - (columns[column * 4] as number);

  if (height < 0 || height >= (columns[column * 4 + 1] as number)) {
    return false;
  }

  const level = Math.floor(height);

  if (level >= ISLAND_HEIGHT) {
    return false;
  }

  const block = voxels[getVoxelIndex(left, near, level)] as number;

  // A block in the air is not in its place yet.
  return block > 0 && (block & FLYING_FLAG) === 0;
};

/**
 * Whether a block of the island is seen at this point of the box the picture fills, in CSS
 * pixels from its top left, with the island turned by `yaw`.
 */
export const isBlockSeenAt = (
  scene: IslandScene,
  request: IslandRequest,
  yaw: number,
  x: number,
  y: number,
): boolean => {
  const { width, height, pad } = getIslandView(request);
  const ratio = width / request.width;
  const { right, up, toViewer, scale, middle } = getCamera(
    width,
    height,
    pad,
    yaw,
  );
  const across = (x * ratio - middle[0]) / scale;
  const above = (height - y * ratio - middle[1]) / scale;
  const at = (depth: number, i: 0 | 1 | 2) =>
    ISLAND_CENTER[i] + right[i] * across + up[i] * above + toViewer[i] * depth;

  for (let depth = REACH; depth > -REACH; depth -= STEP) {
    if (isFilled(scene, [at(depth, 0), at(depth, 1), at(depth, 2)])) {
      return true;
    }
  }

  return false;
};
