import type { MotionQuality } from './motionPace';

import { getMovingScene, type MovingIsland } from './islandMoving';
import { getIslandView, type IslandRequest } from './islandPicture';
import {
  createIslandBuffers,
  deleteIslandBuffers,
  paintIsland,
  type IslandBuffers,
  type IslandResources,
  type IslandView,
} from './islandProgram';
import { type IslandScene } from './islandScene';
import { type Turn } from './islandTurn';

/** What the frames of one motion are drawn from, and what they keep between them. */
export interface MotionFrames extends MovingIsland {
  turn: Turn;
  frames: number;
  intervals: number[];
  buffers?: { quality: MotionQuality; held: IslandBuffers };
}

/** Buffers of the size of the view and of the quality the pace allows now. */
const fitBuffers = (
  gl: WebGL2RenderingContext,
  motion: MotionFrames,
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

/** Draws the frame this many milliseconds into the motion onto the canvas of the context. */
export const paintMotionFrame = (
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  resources: IslandResources,
  motion: MotionFrames,
  compose: (request: IslandRequest) => IslandScene,
  quality: MotionQuality,
  elapsed: number,
  /** The shadow on the page may be left as it was drawn last. */
  isFloorDrawn?: boolean,
): void => {
  const view = getIslandView(motion.request, quality.scale);
  const buffers = fitBuffers(gl, motion, view, quality);
  motion.frame = getMovingScene(motion, compose, elapsed);
  paintIsland(
    gl,
    canvas,
    resources,
    buffers,
    motion.frame,
    { ...view, yaw: motion.turn.angle },
    isFloorDrawn ?? (!motion.swap || motion.frames % quality.floorEvery === 0),
  );
  motion.frames += 1;
};
