import type { Accessor } from 'solid-js';

import { getCubeKey, type CubeRequest } from '../model/cubePicture';
import { toProgressStep } from '../model/world';
import { useCubeRenderer } from './useCubeRenderer';
import { usePicture } from './usePicture';

export type CubeLook = Pick<
  CubeRequest,
  'seed' | 'state' | 'secondsPlayed' | 'progress'
>;

/** Draws the cube on the canvas that fills the box, see usePicture. */
export const useCubePicture = (look: Accessor<CubeLook>, onError: () => void) =>
  usePicture<CubeRequest>({
    renderer: useCubeRenderer(),
    getRequest: ({ width, height, pixelRatio, isNight }) => {
      const current = look();

      return {
        ...current,
        progress: toProgressStep(current.progress),
        size: Math.min(width, height),
        pixelRatio,
        isNight,
      };
    },
    getKey: getCubeKey,
    onError,
  });
