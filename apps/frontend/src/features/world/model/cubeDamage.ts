import { mixColors, type Rgb } from './color';
import {
  createCubeVoxels,
  CUBE_VOLUME,
  getCubeOffset,
  putCubeBlock,
  type CubeVoxels,
} from './cubeGrid';

// Where the crack runs in each layer.
const CRACK = [0, 1, 1, 0, -1, -1, 0, 1, 2, 1] as const;

const moveBlock = (
  target: CubeVoxels,
  source: CubeVoxels,
  [x, y, z]: readonly [number, number, number],
  bare: Rgb,
): void => {
  const offset = getCubeOffset(x, y, z);
  const [red = 0, green = 0, blue = 0, alpha = 0] = source.subarray(
    offset,
    offset + 4,
  );
  const side = (x - y + (CRACK[z] ?? 0)) / 1.5;

  if (!alpha || Math.abs(side) < 0.8) {
    return;
  }

  putCubeBlock(
    target,
    [x, y, side > 0 ? z - 1 : z],
    mixColors([red, green, blue], bare, 0.45),
  );
};

/** A broken line right through the cube; the part beyond it has sunk by a block. */
export const crackCube = (voxels: CubeVoxels, bare: Rgb): CubeVoxels => {
  const cracked = createCubeVoxels();

  for (let z = 0; z < CUBE_VOLUME; z++) {
    for (let y = 0; y < CUBE_VOLUME; y++) {
      for (let x = 0; x < CUBE_VOLUME; x++) {
        moveBlock(cracked, voxels, [x, y, z], bare);
      }
    }
  }

  return cracked;
};
