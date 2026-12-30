import { useColorMode } from '@kobalte/core/color-mode';
import { createElementSize } from '@solid-primitives/resize-observer';
import { createEffect, createSignal, onCleanup, type Accessor } from 'solid-js';

import { logError } from '@/shared/log';

import { getCubeKey, type CubeRequest } from '../model/cubePicture';
import { createVisibility } from './createVisibility';
import { useCubeRenderer } from './useCubeRenderer';
import { usePixelRatio } from './usePixelRatio';

export type CubeLook = Pick<
  CubeRequest,
  'seed' | 'state' | 'secondsPlayed' | 'progress'
>;

// How often a box that is being resized draws its cube anew; meanwhile the old one stretches.
const RESIZE_PAUSE_MS = 150;
// An install is drawn in steps: a picture for every percent would be too many.
const PROGRESS_STEPS = 50;

/**
 * Draws the cube on the canvas that fills the box, and draws it again when it would look
 * different. Nothing is drawn while the box is away from the screen.
 */
export const useCubePicture = (
  look: Accessor<CubeLook>,
  onError: () => void,
) => {
  const [box, setBox] = createSignal<HTMLElement>();
  const [canvas, setCanvas] = createSignal<HTMLCanvasElement>();

  const renderer = useCubeRenderer();
  const boxSize = createElementSize(box);
  const isVisible = createVisibility(box);
  const pixelRatio = usePixelRatio();
  const { colorMode } = useColorMode();

  let drawnKey: string | undefined;
  let drawnSize: number | undefined;
  let drawnAt = 0;

  createEffect(
    () => {
      const current = look();
      const size = Math.min(boxSize.width ?? 0, boxSize.height ?? 0);

      // A box hidden by a filter has no size: it keeps its picture.
      if (!isVisible() || !size) {
        return undefined;
      }

      return {
        target: canvas(),
        request: {
          ...current,
          progress:
            Math.round(current.progress * PROGRESS_STEPS) / PROGRESS_STEPS,
          size,
          pixelRatio: pixelRatio(),
          isNight: colorMode() === 'dark',
        },
      };
    },
    (next) => {
      if (!next?.target) {
        return;
      }

      const { target, request } = next;

      const draw = () => {
        const key = getCubeKey(request);

        if (key === drawnKey) {
          return;
        }

        drawnKey = key;
        drawnSize = request.size;
        drawnAt = performance.now();
        renderer.paint(target, request, (err) => {
          logError('Could not draw a cube', err);
          onError();
        });
      };

      const isResizing =
        drawnSize !== undefined &&
        drawnSize !== request.size &&
        performance.now() - drawnAt < RESIZE_PAUSE_MS;

      if (!isResizing) {
        draw();

        return;
      }

      const timer = setTimeout(draw, RESIZE_PAUSE_MS);

      return () => {
        clearTimeout(timer);
      };
    },
  );

  onCleanup(() => {
    const target = canvas();

    if (target) {
      renderer.cancel(target);
    }
  });

  return { setBox, setCanvas };
};
