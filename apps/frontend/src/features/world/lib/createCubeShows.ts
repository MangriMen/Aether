import type { CubeRequest } from '../model/cubePicture';
import type { MotionQuality } from '../model/motionPace';

import {
  createCubeView,
  getCubeMoment,
  isCubeViewOver,
  isCubeViewResting,
  stepCubeView,
  updateCubeView,
  type CubeView,
} from '../model/cubeView';
import { createFrameLoop, type FrameTime } from '../model/frameLoop';
import {
  getInstallSeconds,
  INSTALL_FRAME_MS,
  installPace,
  type InstallPace,
} from '../model/installPace';
import { isSeenAsInstall, type Standing } from '../model/installShow';

// The most cubes drawn in one frame: with more installing, each of them is drawn less often.
const MOST_DRAWS = 4;

type OnError = (err: unknown) => void;

export interface CubeShowsOptions {
  draw: (
    target: HTMLCanvasElement,
    request: CubeRequest,
    moment: ReturnType<typeof getCubeMoment>,
    quality: MotionQuality,
  ) => void;
  /** Puts the still picture of the request on the canvas. */
  showStill: (
    target: HTMLCanvasElement,
    request: CubeRequest,
    onError: OnError,
  ) => void;
  pace?: InstallPace;
}

type Shown = CubeView & { onError: OnError };

/**
 * The installs being seen on canvases, all moved by one loop of frames. Frames are asked for
 * only while something moves, and a canvas that leaves takes its view with it.
 */
export const createCubeShows = ({
  draw,
  showStill,
  pace = installPace,
}: CubeShowsOptions) => {
  const views = new Map<HTMLCanvasElement, Shown>();
  // In the order they wait: the one drawn goes to the back.
  const dirty = new Set<HTMLCanvasElement>();
  const standing = new WeakMap<HTMLCanvasElement, Standing>();
  let loop: ReturnType<typeof createFrameLoop> | undefined;

  const drop = (target: HTMLCanvasElement): boolean => {
    dirty.delete(target);

    return views.delete(target);
  };

  const end = (target: HTMLCanvasElement, view: Shown): void => {
    drop(target);
    standing.set(target, view.request);
    showStill(target, view.request, view.onError);
  };

  const drawDirty = (quality: MotionQuality): void => {
    let drawn = 0;

    for (const target of dirty) {
      if (drawn >= MOST_DRAWS) {
        return;
      }

      dirty.delete(target);
      const view = views.get(target);

      if (!view) {
        continue;
      }

      try {
        draw(target, view.request, getCubeMoment(view), quality);
      } catch (err: unknown) {
        drop(target);
        view.onError(err);
      }

      drawn++;
    }
  };

  /** Moves every view on; true while one of them still has where to go. */
  const stepViews = (seconds: number): boolean => {
    let isBusy = false;

    for (const [target, view] of views) {
      if (stepCubeView(view, seconds)) {
        dirty.add(target);
      }

      if (isCubeViewOver(view)) {
        // The last blocks are drawn by the still picture.
        end(target, view);
      } else {
        isBusy ||= !isCubeViewResting(view);
      }
    }

    return isBusy;
  };

  const tick = ({ interval }: FrameTime): boolean => {
    if (interval !== undefined) {
      pace.count(interval);
    }

    const quality = pace.getQuality();

    if (!quality) {
      for (const [target, view] of views) {
        end(target, view);
      }

      loop = undefined;

      return false;
    }

    const isBusy = stepViews(getInstallSeconds(interval));
    drawDirty(quality);

    if (isBusy || dirty.size) {
      return true;
    }

    loop = undefined;

    return false;
  };

  return {
    /** Takes the canvas over when the install on it is to be seen; `false` if not. */
    paint: (
      target: HTMLCanvasElement,
      request: CubeRequest,
      onError: OnError,
      /** The canvas was out of sight: what it showed then is past. */
      isAfresh = false,
    ): boolean => {
      if (isAfresh) {
        standing.delete(target);
      }

      const view = views.get(target);
      const isSameWorld = view?.request.seed === request.seed;
      const isInstall = isSeenAsInstall(request.state, isSameWorld);

      if (!request.isAnimated || !isInstall || !pace.getQuality()) {
        drop(target);
        standing.set(target, request);

        return false;
      }

      if (view && isSameWorld) {
        updateCubeView(view, request);
        view.onError = onError;
      } else {
        views.set(target, {
          ...createCubeView(request, standing.get(target)),
          onError,
        });
      }

      dirty.add(target);
      loop ??= createFrameLoop(tick, () => INSTALL_FRAME_MS);

      return true;
    },
    /** The canvas is out of sight or gone; true when an install was seen on it. */
    drop: (target: HTMLCanvasElement): boolean => {
      const isDropped = drop(target);

      // A still cube stays on its canvas, and an install that comes later starts from it.
      // What an install was seen from is past: coming back shows where it is by then.
      if (isDropped) {
        standing.delete(target);
      }

      return isDropped;
    },
  };
};
