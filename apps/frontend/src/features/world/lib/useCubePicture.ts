import type { Accessor } from 'solid-js';

import type { CubeRequest } from '../model/cubePicture';

import { toProgressStep, type WorldLook } from '../model/world';
import { useCubeRenderer } from './useCubeRenderer';
import { usePicture } from './usePicture';

/** Draws the cube on the canvas that fills the box, see usePicture. */
export const useCubePicture = (
  look: Accessor<WorldLook>,
  onError: () => void,
) =>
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
    onError,
  });
