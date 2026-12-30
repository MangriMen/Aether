import { useColorMode } from '@kobalte/core/color-mode';
import { createElementSize } from '@solid-primitives/resize-observer';
import { createEffect, createSignal, onCleanup } from 'solid-js';

import { logError } from '@/shared/log';

import type { PaintNote } from './createPictureRenderer';

import { createVisibility } from './createVisibility';
import { usePixelRatio } from './usePixelRatio';

/** What the box and the window say about a picture. */
type PictureRoom = {
  /** The size of the box in CSS pixels, never 0. */
  width: number;
  height: number;
  pixelRatio: number;
  isNight: boolean;
};

export type PictureOptions<Request> = {
  renderer: {
    getKey: (request: Request) => string;
    paint: (
      target: HTMLCanvasElement,
      request: Request,
      onError: (err: unknown) => void,
      note?: PaintNote,
    ) => void;
    cancel: (target: HTMLCanvasElement) => void;
    /** The canvas is out of sight; true when it has to be painted anew. */
    rest?: (target: HTMLCanvasElement) => boolean;
  };
  /** `false` while the window is not to be seen; followed. */
  isSeen?: () => boolean;
  /** Reads what is to be shown, so it is followed. */
  getRequest: (room: PictureRoom) => Request;
  onError: () => void;
};

// How often a box that is being resized draws its picture anew; meanwhile the old one stretches.
const RESIZE_PAUSE_MS = 150;

/**
 * Draws the picture on the canvas that fills the box, and draws it again when it would look
 * different. Nothing is drawn while the box is away from the screen.
 */
export const usePicture = <Request>(options: PictureOptions<Request>) => {
  const [box, setBox] = createSignal<HTMLElement>();
  const [canvas, setCanvas] = createSignal<HTMLCanvasElement>();

  const boxSize = createElementSize(box);
  const isVisible = createVisibility(box);
  const pixelRatio = usePixelRatio();
  const { colorMode } = useColorMode();

  let drawnKey: string | undefined;
  let drawnSize: string | undefined;
  let drawnAt = 0;
  let isAway = false;

  createEffect(
    () => {
      const width = boxSize.width ?? 0;
      const height = boxSize.height ?? 0;

      // A box hidden by a filter has no size: it keeps its picture.
      if (!isVisible() || !width || !height || options.isSeen?.() === false) {
        isAway = isAway || drawnKey !== undefined;

        return { target: canvas(), isHidden: true as const };
      }

      return {
        target: canvas(),
        size: `${width}x${height}`,
        request: options.getRequest({
          width,
          height,
          pixelRatio: pixelRatio(),
          isNight: colorMode() === 'dark',
        }),
      };
    },
    (next) => {
      if (!next.target) {
        return;
      }

      if (next.isHidden) {
        // An install seen on the canvas is not drawn where nobody looks.
        if (options.renderer.rest?.(next.target)) {
          drawnKey = undefined;
        }

        return;
      }

      const { target, size, request } = next;

      const draw = () => {
        const key = options.renderer.getKey(request);
        const isAfresh = isAway;
        isAway = false;

        if (key === drawnKey) {
          return;
        }

        drawnKey = key;
        drawnSize = size;
        drawnAt = performance.now();
        options.renderer.paint(
          target,
          request,
          (err) => {
            logError('Could not draw a picture of a world', err);
            options.onError();
          },
          { isAfresh },
        );
      };

      const isResizing =
        drawnSize !== undefined &&
        drawnSize !== size &&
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
      options.renderer.cancel(target);
    }
  });

  return { setBox, setCanvas };
};
