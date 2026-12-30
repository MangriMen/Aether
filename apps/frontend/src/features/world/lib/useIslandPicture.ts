import {
  createEffect,
  createSignal,
  useContext,
  type Accessor,
} from 'solid-js';

import type { IslandPaintRequest } from './createIslandMotion';

import { toProgressStep, type WorldLook } from '../model/world';
import { WorldInstallContext } from '../model/worldInstall';
import { WorldMotionContext } from '../model/worldMotion';
import { useIslandRenderer } from './useIslandRenderer';
import { usePicture } from './usePicture';

/**
 * Draws the island on the canvas that fills the box, see usePicture. Another world in the
 * same box comes in a motion, where the app allows one.
 */
export const useIslandPicture = (
  look: Accessor<WorldLook>,
  onError: () => void,
) => {
  const renderer = useIslandRenderer();
  const isMoving = useContext(WorldMotionContext);
  const [canvas, setCanvas] = createSignal<HTMLCanvasElement>();

  // Forbidding the motion stops one at once, with nothing else to draw.
  createEffect(
    () => (isMoving() ? undefined : canvas()),
    (still) => {
      if (still) {
        renderer.hold(still);
      }
    },
  );

  const install = useContext(WorldInstallContext);

  const picture = usePicture<IslandPaintRequest>({
    renderer,
    isSeen: () => install().isSeen,
    getRequest: ({ width, height, pixelRatio, isNight }) => {
      const { progress, ...current } = look();
      const { style, isIslandAnimated } = install();

      return {
        ...current,
        progress: isIslandAnimated
          ? (progress ?? 0)
          : toProgressStep(progress ?? 0),
        isKnown: progress !== null,
        style,
        isAnimated: isIslandAnimated,
        width: Math.round(width),
        height: Math.round(height),
        pixelRatio,
        isNight,
        isMoving: isMoving(),
      };
    },
    onError,
  });

  return {
    canvas,
    setBox: picture.setBox,
    setCanvas: (element: HTMLCanvasElement) => {
      setCanvas(element);
      picture.setCanvas(element);
    },
  };
};
