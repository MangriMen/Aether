import type { IslandView } from './islandProgram';
import type { IslandScene, IslandSceneInput } from './islandScene';

import { getBuildLevel } from './world';

/** Everything a picture of an island depends on. */
export interface IslandRequest extends IslandSceneInput {
  /** The room of the picture in CSS pixels. */
  width: number;
  height: number;
  pixelRatio: number;
  /** An install is seen being built rather than drawn now and then. */
  isAnimated?: boolean;
  /** `false` when nothing has counted the install yet. */
  isKnown?: boolean;
  /** A moment of an install in motion: the scene to draw instead of a still one. */
  frame?: { version: number; scene: IslandScene } | undefined;
}

// Edges stay smooth on a plain screen, and a large block stays cheap.
const MIN_SCALE = 1.5;
const MAX_PIXELS = 1_500_000;

// The share of the room left to the shadow at the right and under the island.
const SHADE_RIGHT = 0.2;
const SHADE_BOTTOM = 0.06;

/** Kept clear at the edges, in CSS pixels: more in a larger picture. */
const getEdge = (height: number): number => {
  if (height >= 250) {
    return 10;
  }

  return height >= 100 ? 5 : 2;
};

/**
 * The size of the picture and the room around the island, in its own pixels. A frame of a
 * motion may be drawn smaller (`shrink`).
 */
export const getIslandView = (
  request: IslandRequest,
  shrink = 1,
): IslandView => {
  const { width, height, pixelRatio, isNight } = request;
  const scale =
    shrink *
    Math.min(
      Math.max(MIN_SCALE, pixelRatio),
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
  const edge = getEdge(height) * scale;

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    pad: {
      top: edge,
      right: ((width * SHADE_RIGHT) / (1 + SHADE_RIGHT)) * scale,
      bottom: ((height * SHADE_BOTTOM) / (1 + SHADE_BOTTOM)) * scale,
      left: edge,
    },
    isNight,
  };
};

/**
 * The size of the picture put on the page: the pixels of the screen. It is drawn wider on a
 * plain screen and scaled down once, here.
 */
export const getIslandOutput = (request: IslandRequest) => {
  const view = getIslandView(request);
  const ratio = Math.max(1, request.pixelRatio);

  return {
    width: Math.min(view.width, Math.round(request.width * ratio)),
    height: Math.min(view.height, Math.round(request.height * ratio)),
  };
};

/** Tells pictures apart: two requests with one key look the same. */
export const getIslandKey = (request: IslandRequest): string =>
  [
    request.seed,
    request.state,
    getBuildLevel(request.secondsPlayed),
    request.state === 'installing'
      ? `${request.progress}|${request.isKnown}|${request.style}`
      : 0,
    request.isAnimated,
    request.frame?.version,
    request.isNight,
    request.isPlaying,
    request.width,
    request.height,
    request.pixelRatio,
  ].join('|');
