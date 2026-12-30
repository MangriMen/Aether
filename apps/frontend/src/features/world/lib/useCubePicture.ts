import { useContext, type Accessor } from 'solid-js';

import { isCubeAnimatable, type CubeRequest } from '../model/cubePicture';
import { toProgressStep, type WorldLook } from '../model/world';
import { WorldInstallContext } from '../model/worldInstall';
import { useCubeRenderer } from './useCubeRenderer';
import { usePicture } from './usePicture';

/** Draws the cube on the canvas that fills the box, see usePicture. */
export const useCubePicture = (
  look: Accessor<WorldLook>,
  onError: () => void,
) => {
  const install = useContext(WorldInstallContext);

  return usePicture<CubeRequest>({
    renderer: useCubeRenderer(),
    isSeen: () => install().isSeen,
    getRequest: ({ width, height, pixelRatio, isNight }) => {
      const { progress, ...current } = look();
      const { style, isAnimated: isAllowed } = install();
      const size = Math.min(width, height);
      const isAnimated = isAllowed && isCubeAnimatable(size);

      return {
        ...current,
        progress: isAnimated ? (progress ?? 0) : toProgressStep(progress ?? 0),
        isKnown: progress !== null,
        style,
        isAnimated,
        size,
        pixelRatio,
        isNight,
      };
    },
    onError,
  });
};
