import type { WorldState } from './world';

import { createCube, type Cube, type CubeInput } from './cube';
import { getBuildLevel } from './world';

/** Everything a picture of a cube depends on. */
export interface CubeRequest {
  seed: number;
  state: WorldState;
  secondsPlayed: number;
  /** From 0 to 1, of a cube being installed. */
  progress: number;
  isNight: boolean;
  /** The width of the picture in CSS pixels. */
  size: number;
  pixelRatio: number;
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

export const buildCube = (request: CubeRequest): Cube => {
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
          style: 'fall',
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
    request.state === 'installing' ? request.progress : 0,
    request.isNight,
    request.size,
    getCubePixels(request),
  ].join('|');
