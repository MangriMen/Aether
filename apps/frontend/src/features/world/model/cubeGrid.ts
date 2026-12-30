import type { Rgb } from './color';

/** Blocks along an edge of the cube. */
export const CUBE_BLOCKS = 8;
/** The volume has one more layer on every side: the highlight blocks stick out. */
export const CUBE_VOLUME = CUBE_BLOCKS + 2;

/** A cell of the cube or of its volume. */
export type CubeCell = readonly [number, number, number];

/**
 * RGBA per cell, x fastest and z slowest; alpha 0 is an empty cell. It is uploaded
 * to the video card as it is.
 */
export type CubeVoxels = Uint8Array;

export const createCubeVoxels = (): CubeVoxels =>
  new Uint8Array(CUBE_VOLUME ** 3 * 4);

export const getCubeOffset = (x: number, y: number, z: number): number =>
  (z * CUBE_VOLUME * CUBE_VOLUME + y * CUBE_VOLUME + x) * 4;

const isInVolume = (value: number): boolean =>
  value >= 0 && value < CUBE_VOLUME;

/** A cell outside the volume is ignored. */
export const putCubeBlock = (
  voxels: CubeVoxels,
  [x, y, z]: CubeCell,
  [red, green, blue]: Rgb,
  alpha = 255,
): void => {
  if (isInVolume(x) && isInVolume(y) && isInVolume(z)) {
    voxels.set([red, green, blue, alpha], getCubeOffset(x, y, z));
  }
};
