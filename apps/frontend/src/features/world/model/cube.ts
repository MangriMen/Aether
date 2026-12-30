import type { Rgb } from './color';
import type { InstallStyle } from './world';

import { createCubeColors, type CubeCell, type CubeColors } from './cubeColors';
import { crackCube } from './cubeDamage';
import {
  createCubeVoxels,
  CUBE_BLOCKS,
  putCubeBlock,
  type CubeVoxels,
} from './cubeGrid';
import { getCubeHighlights } from './cubeHighlights';
import {
  CUBE_BLOCK_COUNT,
  getCubeInstallOrder,
  toCubeCell,
  toCubeIndex,
} from './cubeInstallOrder';
import { createShapeRandom } from './seed';
import { getBuildLevel } from './world';

export type CubeInput = {
  seed: number;
  secondsPlayed: number;
  isNight: boolean;
  /** A picture under 60 px: fewer light blocks. */
  isSmall?: boolean;
} & (
  | { state: 'ready' | 'absent' | 'broken' }
  | {
      state: 'installing';
      /** From 0 to 1. */
      progress: number;
      style: InstallStyle;
      /** Blocks standing, when an animation lags behind the progress. */
      placedBlocks?: number;
      /** From 1 to 0: how much of the grey frame is not yet taken apart. */
      frameLeft?: number;
    }
);

export interface Cube {
  voxels: CubeVoxels;
  /** Set while installing: the outline that shows the size of the cube to be. */
  outline?: Rgb;
}

// What marks a light block for the drawing: its face stays smooth.
const HIGHLIGHT_ALPHA = 220;

/** Which blocks of the cube are built. */
const getBuilt = (input: CubeInput): ((index: number) => boolean) => {
  if (input.state === 'installing') {
    const count =
      input.placedBlocks ?? Math.round(input.progress * CUBE_BLOCK_COUNT);
    const placed = new Set(
      getCubeInstallOrder(input.seed, input.style).slice(0, count),
    );

    return (index) => placed.has(index);
  }

  return () => input.state !== 'absent';
};

/** Whether an unbuilt block shows as a part of the grey frame along the edges. */
const isFramed = (input: CubeInput, [x, y, z]: CubeCell): boolean => {
  const isOnSide = (value: number) => value % (CUBE_BLOCKS - 1) === 0;

  if (Number(isOnSide(x)) + Number(isOnSide(y)) + Number(isOnSide(z)) < 2) {
    return false;
  }

  if (input.state !== 'installing') {
    return true;
  }

  // Taken apart from the top down, unevenly.
  const turn =
    (z / (CUBE_BLOCKS - 1)) * 0.7 + ((x * 37 + y * 17 + z * 29) % 23) / 78;

  return turn < (input.frameLeft ?? 0);
};

const fillBlocks = (
  voxels: CubeVoxels,
  input: CubeInput,
  colors: CubeColors,
): void => {
  const isBuilt = getBuilt(input);

  for (let index = 0; index < CUBE_BLOCK_COUNT; index++) {
    const cell = toCubeCell(index);
    const place = [cell[0] + 1, cell[1] + 1, cell[2] + 1] as const;

    if (isBuilt(toCubeIndex(cell))) {
      putCubeBlock(voxels, place, colors.block(cell));
    } else if (isFramed(input, cell)) {
      putCubeBlock(voxels, place, colors.bare);
    }
  }
};

export const createCube = (input: CubeInput): Cube => {
  const colors = createCubeColors(input.seed, input.isNight);
  const voxels = createCubeVoxels();
  fillBlocks(voxels, input, colors);

  // The light blocks belong to a whole cube: an install ends before they show.
  if (input.state === 'ready' || input.state === 'broken') {
    const highlights = getCubeHighlights(
      createShapeRandom(input.seed),
      getBuildLevel(input.secondsPlayed),
      input.isSmall ?? false,
    );

    for (const cell of highlights) {
      putCubeBlock(voxels, cell, colors.highlight, HIGHLIGHT_ALPHA);
    }
  }

  if (input.state === 'broken') {
    return { voxels: crackCube(voxels, colors.bare) };
  }

  return input.state === 'installing'
    ? { voxels, outline: colors.outline }
    : { voxels };
};
