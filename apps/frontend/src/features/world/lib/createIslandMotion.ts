import type { MotionQuality } from '../model/motionPace';
import type { createPictureRenderer, PaintNote } from './createPictureRenderer';

import { createFrameLoop, type FrameTime } from '../model/frameLoop';
import { isOnIsland } from '../model/islandHit';
import {
  createSceneCache,
  getMovingScene,
  redirectSwap,
  type MovingIsland,
} from '../model/islandMoving';
import {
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
  type IslandView,
} from '../model/islandProgram';
import { SWAP_MS } from '../model/islandSwap';
import {
  isTurnSettled,
  STANDING,
  stepTurn,
  type Turn,
} from '../model/islandTurn';
import { createMotionPace } from '../model/motionPace';
import { replacePicture } from './createPictureRenderer';

/** A request for a picture, and whether the island may move to it. */
export type IslandPaintRequest = IslandRequest & { isMoving: boolean };

type Pictures = ReturnType<
  typeof createPictureRenderer<IslandRequest, IslandResources>
>;

// A swap that drags is cut short, however far it has come.
const MAX_AGE_MS = 1200;
// What the first frame of a turn moves by: no time has passed yet.
const FIRST_STEP_MS = 16;

type OnError = (err: unknown) => void;

interface Motion extends MovingIsland {
  target: HTMLCanvasElement;
  onError: OnError;
  turn: Turn;
  /** The pointer is on the island: it stays where it is turned. */
  isHeld: boolean;
  /** Told when the motion is over while the pointer still holds the island. */
  onHalt?: () => void;
  frames: number;
  intervals: number[];
  /** Whether the pace has counted a part of this motion already. */
  isSampled: boolean;
  buffers?: { quality: MotionQuality; held: IslandBuffers };
  /** None while nothing changes, as when a turned island is held still. */
  loop?: ReturnType<typeof createFrameLoop>;
}

/** Buffers of the size of the view and of the quality the pace allows now. */
const fitBuffers = (
  gl: WebGL2RenderingContext,
  motion: Motion,
  view: IslandView,
  quality: MotionQuality,
): IslandBuffers => {
  const { buffers } = motion;

  if (
    buffers?.quality === quality &&
    buffers.held.width === view.width &&
    buffers.held.height === view.height
  ) {
    return buffers.held;
  }

  if (buffers) {
    deleteIslandBuffers(gl, buffers.held);

    // The frames of another quality say nothing about this one.
    if (buffers.quality !== quality) {
      motion.intervals = [];
    }
  }

  const held = createIslandBuffers(gl, view, quality);
  motion.buffers = { quality, held };

  return held;
};

/**
 * Puts islands on canvases. When a canvas that shows the island of one world is asked for
 * that of another, the island swaps in a short motion; the pointer can turn it; otherwise
 * the picture just changes.
 */
export const createIslandMotion = (pictures: Pictures) => {
  const pace = createMotionPace();
  const compose = createSceneCache();
  // What each canvas was asked for last, and what it shows, told apart by the world.
  const asked = new WeakMap<
    HTMLCanvasElement,
    { request: IslandRequest; onError: OnError }
  >();
  const shown = new WeakMap<HTMLCanvasElement, IslandRequest>();
  // One island moves at a time.
  let motion: Motion | undefined;

  const showStill = (
    target: HTMLCanvasElement,
    request: IslandRequest,
    onError: OnError,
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
      stopped.loop?.stop();
      pictures.draw((gl, canvas) => {
        if (stopped.buffers) {
          deleteIslandBuffers(gl, stopped.buffers.held);
        }

        canvas.width = 1;
        canvas.height = 1;
      });

      if (stopped.isHeld) {
        stopped.onHalt?.();
      }
    }

    return stopped;
  };

  /** Ends the motion with the still picture it was on the way to. */
  const finish = (): void => {
    const finished = stop();

    if (!finished) {
      return;
    }

    if (!finished.isSampled) {
      pace.addMotion(finished.intervals);
    }

    // The last frame is all but that picture: a swap asked for meanwhile starts from it.
    shown.set(finished.target, finished.request);
    showStill(finished.target, finished.request, finished.onError);
  };

  /** Draws one frame; `false` when nothing is left to move for now. */
  const drawFrame = ({ elapsed, interval, age }: FrameTime): boolean => {
    const moving = motion;

    if (moving && interval !== undefined) {
      moving.intervals.push(interval);

      if (pace.addFrames(moving.intervals)) {
        moving.intervals = [];
        moving.isSampled = true;
      }
    }

    const quality = pace.getQuality();

    if (!moving || !quality) {
      finish();

      return false;
    }

    moving.turn = stepTurn(moving.turn, interval ?? FIRST_STEP_MS);

    try {
      const isDrawn = pictures.draw((gl, canvas, resources) => {
        if (resources.isSoftware) {
          pace.giveUp();

          return false;
        }

        const view = getIslandView(moving.request, quality.scale);
        const buffers = fitBuffers(gl, moving, view, quality);
        moving.frame = getMovingScene(moving, compose, elapsed);
        paintIsland(
          gl,
          canvas,
          resources,
          buffers,
          moving.frame,
          { ...view, yaw: moving.turn.angle },
          !moving.swap || moving.frames % quality.floorEvery === 0,
        );
        moving.frames += 1;

        const output = getIslandOutput(moving.request);
        replacePicture(moving.target, canvas, output.width, output.height);

        return true;
      });

      if (isDrawn === undefined) {
        // The context is gone: nothing to end with, and the motion is not taken up again.
        stop();

        return false;
      }

      if (!isDrawn) {
        finish();

        return false;
      }
    } catch (err: unknown) {
      stop();
      moving.onError(err);

      return false;
    }

    if (moving.swap && (elapsed >= SWAP_MS || age >= MAX_AGE_MS)) {
      moving.swap = undefined;
    }

    if (moving.swap || !isTurnSettled(moving.turn)) {
      return true;
    }

    if (moving.isHeld) {
      moving.loop = undefined;
    } else {
      finish();
    }

    return false;
  };

  const wake = (moving: Motion): void => {
    moving.loop ??= createFrameLoop(drawFrame);
  };

  const start = (
    target: HTMLCanvasElement,
    request: IslandRequest,
    onError: OnError,
    swap?: Motion['swap'],
  ): Motion => {
    finish();
    // A still picture that waits for its frame would come over the motion.
    pictures.cancel(target);
    motion = {
      target,
      request,
      onError,
      swap,
      turn: STANDING,
      isHeld: false,
      frames: 0,
      intervals: [],
      isSampled: false,
    };

    return motion;
  };

  /** Ends a motion with nothing left to swap, turn back or hold; else draws on. */
  const goOn = (moving: Motion): void => {
    const isStanding =
      isTurnSettled(moving.turn) && moving.turn.angle === 0 && !moving.isHeld;

    if (isStanding && !moving.swap) {
      finish();
    } else {
      wake(moving);
    }
  };

  /** Something else is asked of the canvas whose island moves. */
  const update = (moving: Motion, request: IslandRequest): void => {
    if (request.seed === moving.request.seed) {
      moving.request = request;
      wake(moving);

      return;
    }

    redirectSwap(moving, request);

    if (moving.swap) {
      moving.loop?.restart();

      // A swap in the middle of a turn begins with the work of putting an island together.
      if (moving.isHeld || moving.turn.angle !== 0) {
        moving.intervals = [];
      }
    }

    goOn(moving);
  };

  const paint = (
    target: HTMLCanvasElement,
    { isMoving, ...request }: IslandPaintRequest,
    onError: OnError,
    { isAfresh }: PaintNote = {},
  ): void => {
    asked.set(target, { request, onError });
    const canMove = isMoving && !document.hidden && pace.getQuality();

    if (motion?.target === target) {
      const { width, height } = motion.request;

      if (canMove && width === request.width && height === request.height) {
        update(motion, request);
      } else {
        motion.request = request;
        finish();
      }

      return;
    }

    const previous = isAfresh ? undefined : shown.get(target);

    if (canMove && previous && previous.seed !== request.seed) {
      wake(start(target, request, onError, { previous, look: 1 }));
    } else {
      showStill(target, request, onError);
    }
  };

  /** Whether the island can be turned at all, by what draws it. */
  const canTurn = (): boolean => {
    if (document.hidden || !pace.getQuality()) {
      return false;
    }

    const isSoftware = pictures.draw((_gl, _canvas, resources) => {
      return resources.isSoftware;
    });

    if (isSoftware) {
      pace.giveUp();
    }

    return isSoftware === false;
  };

  // Frames are not drawn to a page nobody sees, nor buffers held for it.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finish();
    }
  });

  return {
    paint,
    canTurn,
    /** Whether a block of the island is seen at this point of the canvas, in CSS pixels. */
    isOn: (target: HTMLCanvasElement, x: number, y: number): boolean => {
      const request = asked.get(target)?.request;

      if (!request) {
        return false;
      }

      const moving = motion?.target === target ? motion : undefined;
      const view = getIslandView(request);
      const ratio = view.width / request.width;

      return isOnIsland(
        moving?.frame ?? compose(request),
        view,
        moving?.turn.angle ?? 0,
        x * ratio,
        y * ratio,
      );
    },
    /** Holds the island at this angle; `false` when it cannot be turned. */
    turn: (
      target: HTMLCanvasElement,
      angle: number,
      onHalt: () => void,
    ): boolean => {
      if (!canTurn()) {
        return false;
      }

      let moving = motion?.target === target ? motion : undefined;

      if (!moving) {
        const latest = asked.get(target);

        if (!latest || !shown.has(target)) {
          return false;
        }

        moving = start(target, latest.request, latest.onError);
      }

      moving.turn = { ...moving.turn, target: angle };
      moving.isHeld = true;
      moving.onHalt = onHalt;

      if (!isTurnSettled(moving.turn)) {
        wake(moving);
      }

      return true;
    },
    /** Lets go of the island: it returns to the way it stands. */
    release: (target: HTMLCanvasElement): void => {
      if (motion?.target === target && motion.isHeld) {
        motion.isHeld = false;
        motion.turn = { ...motion.turn, target: 0 };
        goOn(motion);
      }
    },
    /** Puts a turned island back at once, when it may not be turned any more. */
    holdTurn: (target: HTMLCanvasElement): void => {
      const moving = motion?.target === target ? motion : undefined;

      if (moving && (moving.isHeld || moving.turn !== STANDING)) {
        const halt = moving.isHeld ? moving.onHalt : undefined;
        moving.isHeld = false;
        moving.turn = STANDING;
        halt?.();
        goOn(moving);
      }
    },
    cancel: (target: HTMLCanvasElement): void => {
      pictures.cancel(target);

      if (motion?.target === target) {
        // The canvas is leaving, and whatever held its island with it.
        motion.isHeld = false;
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
