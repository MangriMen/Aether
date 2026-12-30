import type { IslandScene } from '../model/islandScene';
import type { createPictureRenderer, PaintNote } from './createPictureRenderer';

import { createFrameLoop, type FrameTime } from '../model/frameLoop';
import {
  getIslandKey,
  getIslandOutput,
  getIslandView,
  type IslandRequest,
} from '../model/islandPicture';
import {
  createIslandBuffers,
  deleteIslandBuffers,
  paintIsland,
  type IslandBuffers,
  type IslandResources,
} from '../model/islandProgram';
import { composeIsland } from '../model/islandScene';
import { findFreeLook, mixIslands, SWAP_MS } from '../model/islandSwap';
import { createMotionPace } from '../model/motionPace';
import { replacePicture } from './createPictureRenderer';

/** A request for a picture, and whether the island may move to it. */
export type IslandPaintRequest = IslandRequest & { isMoving: boolean };

type Pictures = ReturnType<
  typeof createPictureRenderer<IslandRequest, IslandResources>
>;

// A motion that drags is cut short, however far it has come.
const MAX_AGE_MS = 1200;

interface Motion {
  target: HTMLCanvasElement;
  /** What the island moves to; replaced while it moves. */
  request: IslandRequest;
  onError: (err: unknown) => void;
  /** What was on the canvas; the island is put together from it at the first frame. */
  previous: IslandRequest;
  /** The island it moves from, or the frame it was at when redirected. */
  from?: IslandScene;
  /** The number the colors of the coming island have in the frames. */
  look: number;
  to?: { key: string; scene: IslandScene };
  frame?: IslandScene;
  frames: number;
  intervals: number[];
  buffers?: IslandBuffers;
  loop: ReturnType<typeof createFrameLoop>;
}

/**
 * Puts islands on canvases. When a canvas that shows the island of one world is asked for
 * that of another, the island swaps in a short motion; otherwise the picture just changes.
 */
export const createIslandMotion = (pictures: Pictures) => {
  const pace = createMotionPace();
  // What each canvas shows, told apart by the world.
  const shown = new WeakMap<HTMLCanvasElement, IslandRequest>();
  // One island moves at a time.
  let motion: Motion | undefined;

  const showStill = (
    target: HTMLCanvasElement,
    request: IslandRequest,
    onError: (err: unknown) => void,
  ) => {
    pictures.paint(target, request, onError, {
      onShown: () => shown.set(target, request),
    });
  };

  /** Stops the frames and gives the buffers back. */
  const stop = (): Motion | undefined => {
    const stopped = motion;
    motion = undefined;

    if (stopped) {
      stopped.loop.stop();
      pictures.draw((gl, canvas) => {
        if (stopped.buffers) {
          deleteIslandBuffers(gl, stopped.buffers);
        }

        canvas.width = 1;
        canvas.height = 1;
      });
    }

    return stopped;
  };

  /** Ends the motion with the still picture it was on the way to. */
  const finish = (): void => {
    const finished = stop();

    if (!finished) {
      return;
    }

    pace.addMotion(finished.intervals);
    // The last frame is all but that picture: a swap asked for meanwhile starts from it.
    shown.set(finished.target, finished.request);
    showStill(finished.target, finished.request, finished.onError);
  };

  const getScene = (moving: Motion): IslandScene => {
    const key = getIslandKey(moving.request);

    if (moving.to?.key !== key) {
      moving.to = { key, scene: composeIsland(moving.request) };
    }

    return moving.to.scene;
  };

  /** Draws one frame; `false` when there is nothing left to move. */
  const drawFrame = ({ elapsed, interval, age }: FrameTime): boolean => {
    const moving = motion;
    const quality = pace.getQuality();

    if (!moving || !quality) {
      finish();

      return false;
    }

    if (interval !== undefined) {
      moving.intervals.push(interval);
    }

    try {
      const goesOn = pictures.draw((gl, canvas, resources) => {
        if (resources.isSoftware) {
          pace.giveUp();

          return false;
        }

        const view = getIslandView(moving.request, quality.scale);

        if (
          moving.buffers?.width !== view.width ||
          moving.buffers.height !== view.height
        ) {
          if (moving.buffers) {
            deleteIslandBuffers(gl, moving.buffers);
          }

          moving.buffers = createIslandBuffers(gl, view, quality);
        }

        moving.from ??= composeIsland(moving.previous);
        moving.frame = mixIslands(
          moving.from,
          getScene(moving),
          moving.look,
          elapsed,
        );
        paintIsland(
          gl,
          canvas,
          resources,
          moving.buffers,
          moving.frame,
          view,
          moving.frames % quality.floorEvery === 0,
        );
        moving.frames += 1;

        const output = getIslandOutput(moving.request);
        replacePicture(moving.target, canvas, output.width, output.height);

        return elapsed < SWAP_MS && age < MAX_AGE_MS;
      });

      if (goesOn === undefined) {
        // The context is gone: nothing to end with, and the motion is not taken up again.
        stop();

        return false;
      }

      if (!goesOn) {
        finish();
      }

      return goesOn;
    } catch (err: unknown) {
      stop();
      moving.onError(err);

      return false;
    }
  };

  const start = (
    target: HTMLCanvasElement,
    previous: IslandRequest,
    request: IslandRequest,
    onError: (err: unknown) => void,
  ) => {
    finish();
    // A still picture that waits for its frame would come over the motion.
    pictures.cancel(target);
    motion = {
      target,
      request,
      onError,
      previous,
      look: 1,
      frames: 0,
      intervals: [],
      loop: createFrameLoop(drawFrame),
    };
  };

  /** Another world is asked for while the island moves: it moves on from where it is. */
  const redirect = (moving: Motion, request: IslandRequest): void => {
    const { frame } = moving;

    // Nothing drawn yet: the island that goes stays the same.
    if (!frame) {
      moving.request = request;

      // Back to the island that is still on the canvas: there is nothing to swap.
      if (request.seed === moving.previous.seed) {
        finish();
      }

      return;
    }

    const look = findFreeLook(frame);
    moving.request = request;

    if (look === undefined) {
      finish();

      return;
    }

    moving.from = frame;
    moving.look = look;
    moving.to = undefined;
    moving.loop.restart();
  };

  const paint = (
    target: HTMLCanvasElement,
    { isMoving, ...request }: IslandPaintRequest,
    onError: (err: unknown) => void,
    { isAfresh }: PaintNote = {},
  ): void => {
    const canMove = isMoving && !document.hidden && pace.getQuality();

    if (motion?.target === target) {
      const { width, height, seed } = motion.request;

      if (canMove && width === request.width && height === request.height) {
        if (seed === request.seed) {
          motion.request = request;
        } else {
          redirect(motion, request);
        }

        return;
      }

      motion.request = request;
      finish();

      return;
    }

    const previous = isAfresh ? undefined : shown.get(target);

    if (canMove && previous && previous.seed !== request.seed) {
      start(target, previous, request, onError);
    } else {
      showStill(target, request, onError);
    }
  };

  // Frames are not drawn to a page nobody sees, nor buffers held for it.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finish();
    }
  });

  return {
    paint,
    cancel: (target: HTMLCanvasElement): void => {
      pictures.cancel(target);

      if (motion?.target === target) {
        stop();
      }
    },
    /** Ends the motion on this canvas, when it may not move any more. */
    hold: (target: HTMLCanvasElement): void => {
      if (motion?.target === target) {
        finish();
      }
    },
  };
};
