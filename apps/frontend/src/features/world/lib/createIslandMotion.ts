import type { createPictureRenderer, PaintNote } from './createPictureRenderer';

import { createFrameLoop, type FrameTime } from '../model/frameLoop';
import { INSTALL_FRAME_MS, installPace } from '../model/installPace';
import { isBlockSeenAt } from '../model/islandHit';
import {
  followInstall,
  getInstallRequest,
  isInstallOver,
  isInstallResting,
  stepInstallPart,
  type InstallPart,
} from '../model/islandInstallPart';
import {
  paintMotionFrame,
  type MotionFrames,
} from '../model/islandMotionFrame';
import { createSceneCache, redirectSwap } from '../model/islandMoving';
import { getIslandOutput, type IslandRequest } from '../model/islandPicture';
import {
  deleteIslandBuffers,
  type IslandResources,
} from '../model/islandProgram';
import { SWAP_MS } from '../model/islandSwap';
import { isTurnSettled, STANDING, stepTurn } from '../model/islandTurn';
import { createMotionPace } from '../model/motionPace';
import { toProgressStep } from '../model/world';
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
const MOTION_FRAME_MS = 1000 / 60;
// A stall does not carry an install past what was never seen.
const MOST_INSTALL_MS = 100;
// The shadow on the page is soft and dear: an install draws it now and then.
const INSTALL_FLOOR_EVERY = 6;
// The buffers of an install that waits this long for its next report are given back.
const FREE_AFTER_MS = 2000;

type OnError = (err: unknown) => void;

interface Motion extends MotionFrames {
  target: HTMLCanvasElement;
  onError: OnError;
  /**
   * Set while the pointer holds the island: it stays where it is turned. Called when the
   * motion is over all the same.
   */
  onHalt?: (() => void) | undefined;
  /** Whether the pace has counted a part of this motion already. */
  isSampled: boolean;
  /** None while nothing changes, as when a turned island is held still. */
  loop?: ReturnType<typeof createFrameLoop> | undefined;
  /** Set while the island is seen being installed. */
  install?: InstallPart | undefined;
  /** The island has changed since the frame drawn last. */
  isDirty: boolean;
  /** Frees the buffers of an install that rests. */
  idle?: ReturnType<typeof setTimeout> | undefined;
}

/** Whether nothing but an install moves the island. */
const isInstallOnly = ({ install, swap, turn }: Motion): boolean =>
  Boolean(install) && !swap && isTurnSettled(turn);

/** A still picture of an install is drawn in steps. */
const toStillRequest = ({
  frame: _frame,
  ...request
}: IslandRequest): IslandRequest => ({
  ...request,
  progress: toProgressStep(request.progress),
  isAnimated: false,
});

/**
 * Puts islands on canvases. When a canvas that shows the island of one world is asked for
 * that of another, the island swaps in a short motion; the pointer can turn it; an install
 * builds it; otherwise the picture just changes.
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

  const getMotion = (target: HTMLCanvasElement): Motion | undefined =>
    motion?.target === target ? motion : undefined;

  const showStill = (
    target: HTMLCanvasElement,
    request: IslandRequest,
    onError: OnError,
  ) => {
    const still =
      request.state === 'installing' || request.frame
        ? toStillRequest(request)
        : request;

    pictures.paint(target, still, onError, {
      onShown: () => shown.set(target, still),
    });
  };

  const freeBuffers = (moving: Motion): void => {
    pictures.draw((gl, canvas) => {
      if (moving.buffers) {
        deleteIslandBuffers(gl, moving.buffers.held);
        moving.buffers = undefined;
      }

      canvas.width = 1;
      canvas.height = 1;
    });
  };

  /** Stops the frames and gives the buffers back. */
  const stop = (): Motion | undefined => {
    const stopped = motion;
    motion = undefined;

    if (stopped) {
      stopped.loop?.stop();
      clearTimeout(stopped.idle);
      freeBuffers(stopped);
      stopped.onHalt?.();
    }

    return stopped;
  };

  /** Ends the motion with the still picture it was on the way to. */
  const finish = (): void => {
    const finished = stop();

    if (!finished) {
      return;
    }

    if (!finished.isSampled && !finished.install) {
      pace.addMotion(finished.intervals);
    }

    // The last frame is all but that picture: a swap asked for meanwhile starts from it.
    shown.set(finished.target, finished.request);
    showStill(finished.target, finished.request, finished.onError);
  };

  /** The install is no longer seen being built: what is asked for stands. */
  const dropInstall = (moving: Motion): void => {
    if (moving.install) {
      moving.request = toStillRequest(moving.install.base);
      moving.install = undefined;
      moving.isDirty = true;
    }
  };

  /** Moves the install on by the time since the frame before. */
  const stepInstall = (moving: Motion, interval: number | undefined): void => {
    const part = moving.install;

    if (!part) {
      return;
    }

    const seconds =
      Math.min(MOST_INSTALL_MS, interval ?? INSTALL_FRAME_MS) / 1000;

    if (stepInstallPart(part, seconds)) {
      moving.request = getInstallRequest(part);
      moving.isDirty = true;
    }

    // The last blocks are drawn by the island that stands.
    if (isInstallOver(part)) {
      dropInstall(moving);
    }
  };

  const countInterval = (moving: Motion, interval: number): void => {
    if (isInstallOnly(moving)) {
      installPace.count(interval);

      return;
    }

    moving.intervals.push(interval);

    if (pace.addFrames(moving.intervals)) {
      moving.intervals = [];
      moving.isSampled = true;
    }
  };

  /** Draws the frame; `false` when the motion cannot go on. */
  const render = (moving: Motion, elapsed: number): boolean => {
    const isAlone = isInstallOnly(moving);
    const quality = isAlone ? installPace.getQuality() : pace.getQuality();

    if (!quality) {
      return false;
    }

    // Drawn for the last time before a rest, the shadow on the page is made to agree.
    const isFloorDrawn = isAlone
      ? isInstallResting(moving.install!) ||
        moving.frames % INSTALL_FLOOR_EVERY === 0
      : undefined;

    const isDrawn = pictures.draw((gl, canvas, resources) => {
      if (resources.isSoftware) {
        pace.giveUp();
        installPace.giveUp();

        return false;
      }

      paintMotionFrame(
        gl,
        canvas,
        resources,
        moving,
        compose,
        quality,
        elapsed,
        isFloorDrawn,
      );

      const output = getIslandOutput(moving.request);
      replacePicture(moving.target, canvas, output.width, output.height);

      return true;
    });

    // The context is gone: nothing to end with, and the motion is not taken up again.
    if (isDrawn === undefined) {
      stop();
    } else {
      shown.set(moving.target, moving.request);
      moving.isDirty = false;
    }

    return isDrawn ?? false;
  };

  /** Stops asking for frames while keeping what the island is. */
  const sleep = (moving: Motion): void => {
    moving.loop = undefined;

    if (moving.install && !moving.onHalt) {
      moving.idle = setTimeout(() => freeBuffers(moving), FREE_AFTER_MS);
    }
  };

  /** Draws one frame; `false` when nothing is left to move for now. */
  const drawFrame = ({ elapsed, interval, age }: FrameTime): boolean => {
    const moving = motion;

    if (!moving) {
      return false;
    }

    if (interval !== undefined) {
      countInterval(moving, interval);
    }

    if (moving.install && !installPace.getQuality()) {
      dropInstall(moving);
    }

    stepInstall(moving, interval);
    const isTurning = !isTurnSettled(moving.turn);
    moving.turn = stepTurn(moving.turn, interval ?? FIRST_STEP_MS);

    // An install on its own is drawn only when a block has moved.
    if (moving.isDirty || moving.swap || isTurning || !moving.install) {
      try {
        if (!render(moving, elapsed)) {
          finish();

          return false;
        }
      } catch (err: unknown) {
        stop();
        moving.onError(err);

        return false;
      }
    }

    if (moving.swap && (elapsed >= SWAP_MS || age >= MAX_AGE_MS)) {
      moving.swap = undefined;

      // Cut short, the frame drawn is still a mix: the next one shows the island that came.
      if (elapsed < SWAP_MS) {
        moving.isDirty = true;

        return true;
      }
    }

    return carryOn(moving);
  };

  /** After a frame: `false` when the next one is not needed, yet or at all. */
  const carryOn = (moving: Motion): boolean => {
    const isBuilding =
      moving.install !== undefined && !isInstallResting(moving.install);

    if (moving.swap || !isTurnSettled(moving.turn) || isBuilding) {
      return true;
    }

    if (moving.onHalt || moving.install) {
      sleep(moving);
    } else {
      finish();
    }

    return false;
  };

  const wake = (moving: Motion): void => {
    clearTimeout(moving.idle);
    moving.loop ??= createFrameLoop(drawFrame, () =>
      isInstallOnly(moving) ? INSTALL_FRAME_MS : MOTION_FRAME_MS,
    );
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
      frames: 0,
      intervals: [],
      isSampled: false,
      isDirty: true,
    };

    return motion;
  };

  /** Ends a motion with nothing left to swap, turn back, hold or build; else draws on. */
  const goOn = (moving: Motion): void => {
    const isStanding =
      isTurnSettled(moving.turn) && moving.turn.angle === 0 && !moving.onHalt;

    if (isStanding && !moving.swap && !moving.install) {
      finish();
    } else {
      moving.isDirty = true;
      wake(moving);
    }
  };

  /** Another world is asked of the canvas whose island moves. */
  const swapTo = (moving: Motion, request: IslandRequest): void => {
    redirectSwap(moving, request);

    if (moving.swap) {
      moving.loop?.restart();

      // A swap in the middle of a turn begins with the work of putting an island together.
      if (moving.onHalt || moving.turn.angle !== 0) {
        moving.intervals = [];
      }
    }
  };

  /** Something else is asked of the canvas whose island moves. */
  const update = (moving: Motion, request: IslandRequest): void => {
    if (request.seed === moving.request.seed) {
      moving.request = request;
      moving.isDirty = true;
      wake(moving);

      return;
    }

    swapTo(moving, request);
    goOn(moving);
  };

  /** Whether the island can be drawn in motion at all, by what draws it. */
  const canTurn = (): boolean => {
    if (document.hidden || !pace.getQuality()) {
      return false;
    }

    const isSoftware = pictures.draw((_gl, _canvas, resources) => {
      return resources.isSoftware;
    });

    if (isSoftware) {
      pace.giveUp();
      installPace.giveUp();
    }

    return isSoftware === false;
  };

  /** Takes the canvas over when the install on it is to be seen; `false` if not. */
  const paintInstall = (
    target: HTMLCanvasElement,
    request: IslandRequest,
    onError: OnError,
    isMoving: boolean,
    isAfresh: boolean,
  ): boolean => {
    let moving = getMotion(target);
    // An install that has ended is seen to its end where it was being seen.
    const isInstall =
      request.state === 'installing' ||
      (moving?.install?.seed === request.seed && request.state !== 'broken');

    if (
      !request.isAnimated ||
      !isInstall ||
      !installPace.getQuality() ||
      !canTurn()
    ) {
      return false;
    }

    const standing = isAfresh ? undefined : shown.get(target);

    if (!moving) {
      const isSwap = isMoving && standing && standing.seed !== request.seed;
      moving = start(
        target,
        request,
        onError,
        isSwap ? { previous: standing, look: 1 } : undefined,
      );
    }

    const part = followInstall(moving.install, request, standing);
    const next = getInstallRequest(part);
    moving.install = part;
    moving.onError = onError;

    if (next.seed !== moving.request.seed && isMoving) {
      swapTo(moving, next);
    } else {
      // A swap on its way goes on towards the island as it is now.
      moving.swap = isMoving ? moving.swap : undefined;
      moving.request = next;
    }

    moving.isDirty = true;
    wake(moving);

    return true;
  };

  const paint = (
    target: HTMLCanvasElement,
    { isMoving, ...request }: IslandPaintRequest,
    onError: OnError,
    { isAfresh }: PaintNote = {},
  ): void => {
    asked.set(target, { request, onError });

    if (paintInstall(target, request, onError, isMoving, Boolean(isAfresh))) {
      return;
    }

    const canMove = isMoving && !document.hidden && pace.getQuality();
    const moving = getMotion(target);

    if (moving) {
      moving.install = undefined;
      const { width, height } = moving.request;

      if (canMove && width === request.width && height === request.height) {
        update(
          moving,
          request.state === 'installing' ? toStillRequest(request) : request,
        );
      } else {
        moving.request = request;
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

  // Frames are not drawn to a page nobody sees, nor buffers held for it.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finish();
    }
  });

  const cancel = (target: HTMLCanvasElement): void => {
    pictures.cancel(target);
    const moving = getMotion(target);

    if (moving) {
      // The canvas is leaving, and whatever held its island with it.
      moving.onHalt = undefined;
      stop();
    }
  };

  return {
    paint,
    canTurn,
    cancel,
    /** The canvas is out of sight; true when it has to be painted anew. */
    rest: (target: HTMLCanvasElement): boolean => {
      const isInstalling = Boolean(getMotion(target)?.install);

      if (isInstalling) {
        cancel(target);
      }

      return isInstalling;
    },
    /** Whether a block of the island is seen at this point of the canvas, in CSS pixels. */
    isOn: (target: HTMLCanvasElement, x: number, y: number): boolean => {
      const request = asked.get(target)?.request;

      if (!request) {
        return false;
      }

      const moving = getMotion(target);

      return isBlockSeenAt(
        moving?.frame ?? compose(request),
        request,
        moving?.turn.angle ?? 0,
        x,
        y,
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

      let moving = getMotion(target);

      if (!moving) {
        const latest = asked.get(target);

        if (!latest || !shown.has(target)) {
          return false;
        }

        moving = start(target, latest.request, latest.onError);
      }

      moving.turn = { ...moving.turn, target: angle };
      moving.onHalt = onHalt;

      if (!isTurnSettled(moving.turn)) {
        wake(moving);
      }

      return true;
    },
    /** Lets go of the island: it returns to the way it stands. */
    release: (target: HTMLCanvasElement): void => {
      const moving = getMotion(target);

      if (moving?.onHalt) {
        moving.onHalt = undefined;
        moving.turn = { ...moving.turn, target: 0 };
        goOn(moving);
      }
    },
    /** Puts a turned island back at once, when it may not be turned any more. */
    resetTurn: (target: HTMLCanvasElement): void => {
      const moving = getMotion(target);

      if (moving) {
        moving.onHalt = undefined;
        moving.turn = STANDING;
        goOn(moving);
      }
    },
    /** Ends the motion on this canvas, when it may not move any more. */
    hold: (target: HTMLCanvasElement): void => {
      if (getMotion(target)) {
        finish();
      }
    },
  };
};
