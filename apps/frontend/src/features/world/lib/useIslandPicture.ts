import type { Accessor } from 'solid-js';

import { getIslandKey, type IslandRequest } from '../model/islandPicture';
import { toProgressStep } from '../model/world';
import { useIslandRenderer } from './useIslandRenderer';
import { usePicture } from './usePicture';

export type IslandLook = Pick<
  IslandRequest,
  'seed' | 'state' | 'secondsPlayed' | 'progress'
>;

/** Draws the island on the canvas that fills the box, see usePicture. */
export const useIslandPicture = (
  look: Accessor<IslandLook>,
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
    getKey: getIslandKey,
    onError,
  });
