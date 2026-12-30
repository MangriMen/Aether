import type { Rgb } from './color';
import type { CubeCell } from './cubeGrid';
import type { InstallStyle, WorldState } from './world';

import { createCube, type Cube, type CubeInput } from './cube';
import { createCubeColors } from './cubeColors';
import { getCubeInstallOrder, toCubeCell } from './cubeInstallOrder';
import { getBuildLevel } from './world';

/** Everything a picture of a cube depends on. */
export interface CubeRequest {
  seed: number;
  state: WorldState;
  secondsPlayed: number;
  /** From 0 to 1, of a cube being installed. */
  progress: number;
  /** `false` when nothing has counted the install yet. */
  isKnown: boolean;
  isNight: boolean;
  /** The width of the picture in CSS pixels. */
  size: number;
  pixelRatio: number;
  /** The order the blocks of an install come in. */
  style: InstallStyle;
  /** An install is seen being built rather than drawn now and then. */
  isAnimated: boolean;
}

/** A moment of an install in motion, where it differs from the still picture. */
export interface CubeMoment {
  placedBlocks: number;
  /** Heights of the blocks that follow the placed ones, see getCubeHeights. */
  air: readonly number[];
  frameLeft: number;
}

/** A block on its way: its cell of the volume, its height above it and its color. */
export interface FlyingBlock {
  cell: CubeCell;
  height: number;
  color: Rgb;
}

// Under these widths many blocks and fine grain merge into noise.
const SMALL_SIZE = 60;
const MEDIUM_SIZE = 100;

export const getCubePixels = ({ size, pixelRatio }: CubeRequest): number =>
  Math.round(size * Math.max(1, pixelRatio));

/** How the picture of this width is drawn. */
export const getCubeDetail = (size: number) => {
  if (size < SMALL_SIZE) {
    return { isSmall: true, texture: 0, outlineWidth: 0.5 };
  }

  return {
    isSmall: false,
    texture: size < MEDIUM_SIZE ? 1 : 2,
    outlineWidth: 0.65,
  };
};

/** Whether the picture is wide enough for single blocks to be seen arriving. */
export const isCubeAnimatable = (size: number): boolean => size >= SMALL_SIZE;

export const getFlyingBlocks = (
  { seed, isNight, style }: CubeRequest,
  { placedBlocks, air }: CubeMoment,
): FlyingBlock[] => {
  const order = getCubeInstallOrder(seed, style);
  const colors = createCubeColors(seed, isNight);

  return air.flatMap((height, index) => {
    const block = order[placedBlocks + index];

    if (block === undefined) {
      return [];
    }

    const [x, y, z] = toCubeCell(block);

    return [
      { cell: [x + 1, y + 1, z + 1], height, color: colors.block([x, y, z]) },
    ];
  });
};

export const buildCube = (request: CubeRequest, moment?: CubeMoment): Cube => {
  const base = {
    seed: request.seed,
    secondsPlayed: request.secondsPlayed,
    isNight: request.isNight,
    isSmall: getCubeDetail(request.size).isSmall,
  };
  const input: CubeInput =
    request.state === 'installing'
      ? {
          ...base,
          state: request.state,
          progress: request.progress,
          style: request.style,
          ...(moment && {
            placedBlocks: moment.placedBlocks,
            frameLeft: moment.frameLeft,
          }),
        }
      : { ...base, state: request.state };

  return createCube(input);
};

/** Tells pictures apart: two requests with one key look the same. */
export const getCubeKey = (request: CubeRequest): string =>
  [
    request.seed,
    request.state,
    getBuildLevel(request.secondsPlayed),
    request.state === 'installing'
      ? `${request.progress}|${request.isKnown}|${request.style}`
      : 0,
    request.isAnimated,
    request.isNight,
    request.size,
    getCubePixels(request),
  ].join('|');
