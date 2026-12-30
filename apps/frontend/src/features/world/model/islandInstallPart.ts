import type { IslandRequest } from './islandPicture';

import {
  getInstallTarget,
  isKnownAtStart,
  isShowDone,
  startShow,
  stepShow,
  type InstallShow,
  type Standing,
} from './installShow';
import { createIslandInstall, type IslandInstall } from './islandInstall';
import { getBuildLevel } from './world';

/** An install seen on the island of one canvas. */
export interface InstallPart {
  key: string;
  seed: number;
  island: IslandInstall;
  show: InstallShow;
  /** What is asked for, without a frame. */
  base: IslandRequest;
  /** Whether what it shows rests on something known of the install. */
  isKnown: boolean;
}

// Tells frames apart wherever their scenes are kept.
let version = 0;

const getKey = ({ seed, secondsPlayed, style }: IslandRequest): string =>
  `${seed}|${getBuildLevel(secondsPlayed)}|${style}`;

const getTarget = ({ base }: InstallPart) =>
  getInstallTarget(base.state, base.progress);

const createInstallPart = (
  request: IslandRequest,
  standing: Standing | undefined,
): InstallPart => {
  const show = startShow(standing, request.seed, request.progress);
  const island = createIslandInstall({
    seed: request.seed,
    secondsPlayed: request.secondsPlayed,
    style: request.style ?? 'fall',
  });
  island.place(show.shown);

  return {
    key: getKey(request),
    seed: request.seed,
    island,
    show,
    base: request,
    isKnown: isKnownAtStart(request, standing),
  };
};

/** The part for this request: the one there is, or a new one where the island is another. */
export const followInstall = (
  part: InstallPart | undefined,
  request: IslandRequest,
  standing: Standing | undefined,
): InstallPart => {
  if (part?.key !== getKey(request)) {
    return createInstallPart(request, standing);
  }

  part.base = request;

  // A canvas that came before the first report shows it at once, as one that came after.
  if (!part.isKnown && request.isKnown) {
    part.isKnown = true;
    part.show = { ...part.show, shown: getTarget(part).shown };
    part.island.place(part.show.shown);
  }

  return part;
};

/** Moves the install on; true when the island looks different. */
export const stepInstallPart = (
  part: InstallPart,
  seconds: number,
): boolean => {
  part.show = stepShow(part.show, getTarget(part), seconds);

  return part.island.step(part.show.shown, seconds);
};

/** Whether nothing moves until the next report. */
export const isInstallResting = (part: InstallPart): boolean =>
  isShowDone(part.show, getTarget(part)) && !part.island.isFalling();

/** Whether the install has been seen to its end. */
export const isInstallOver = (part: InstallPart): boolean =>
  part.base.state !== 'installing' && isInstallResting(part);

/** The request that draws the island as it is now. */
export const getInstallRequest = (part: InstallPart): IslandRequest => ({
  ...part.base,
  frame: {
    version: ++version,
    scene: part.island.scene(
      part.base.isNight,
      part.show.shown,
      part.base.isPlaying,
    ),
  },
});
