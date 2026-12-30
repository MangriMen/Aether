import { getIslandKey, type IslandRequest } from './islandPicture';
import { composeIsland, type IslandScene } from './islandScene';
import { findFreeLook, mixIslands } from './islandSwap';

/** A moving island: what it is on the way to and what is on the screen. */
export interface MovingIsland {
  /** What the island moves to; replaced while it moves. */
  request: IslandRequest;
  /** Set while another world takes the place of the one that was there. */
  swap?: {
    /** What was on the canvas; the island is put together from it at the first frame. */
    previous: IslandRequest;
    /** The island it moves from, or the frame it was at when redirected. */
    from?: IslandScene;
    /** The number the colors of the coming island have in the frames. */
    look: number;
  };
  /** The scene of the frame drawn last. */
  frame?: IslandScene;
}

/**
 * Puts a scene together once for as long as the same picture is asked for, so what was
 * uploaded to the GPU for it stays good.
 */
export const createSceneCache = () => {
  let last: { key: string; scene: IslandScene } | undefined;

  return (request: IslandRequest): IslandScene => {
    const key = getIslandKey(request);

    if (last?.key !== key) {
      last = { key, scene: request.frame?.scene ?? composeIsland(request) };
    }

    return last.scene;
  };
};

/**
 * Another world is asked for while the island moves: it swaps on from where it is, or not
 * at all, where there is nothing to swap or no room for one more island in a frame.
 */
export const redirectSwap = (
  moving: MovingIsland,
  request: IslandRequest,
): void => {
  const { frame, swap } = moving;
  const left = moving.request;
  moving.request = request;

  // Nothing drawn yet: the island that goes stays the same.
  if (!frame) {
    const previous = swap?.previous ?? left;
    moving.swap =
      request.seed === previous.seed ? undefined : { previous, look: 1 };

    return;
  }

  const look = findFreeLook(frame);
  moving.swap =
    look === undefined ? undefined : { previous: left, from: frame, look };
};

/** The scene to draw, this many milliseconds into the swap if there is one. */
export const getMovingScene = (
  moving: MovingIsland,
  compose: (request: IslandRequest) => IslandScene,
  elapsed: number,
): IslandScene => {
  const { swap } = moving;

  if (!swap) {
    return compose(moving.request);
  }

  // Put together first: the cache is left with the island that comes.
  swap.from ??= compose(swap.previous);

  return mixIslands(swap.from, compose(moving.request), swap.look, elapsed);
};
