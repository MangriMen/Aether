import type { Accessor } from 'solid-js';

import type { IslandRequest } from '../model/islandPicture';

import { toProgressStep, type WorldLook } from '../model/world';
import { useIslandRenderer } from './useIslandRenderer';
import { usePicture } from './usePicture';

/** Draws the island on the canvas that fills the box, see usePicture. */
export const useIslandPicture = (
  look: Accessor<WorldLook>,
  onError: () => void,
) =>
  usePicture<IslandRequest>({
    renderer: useIslandRenderer(),
    getRequest: ({ width, height, pixelRatio, isNight }) => {
      const current = look();

      return {
        ...current,
        progress: toProgressStep(current.progress),
        width: Math.round(width),
        height: Math.round(height),
        pixelRatio,
        isNight,
      };
    },
    onError,
  });
