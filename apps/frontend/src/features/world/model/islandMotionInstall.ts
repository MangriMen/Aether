import type { IslandRequest } from './islandPicture';

import { getInstallSeconds } from './installPace';
import {
  getInstallRequest,
  isInstallOver,
  stepInstallPart,
  type InstallPart,
} from './islandInstallPart';
import { isTurnSettled, type Turn } from './islandTurn';
import { toProgressStep } from './world';

/** What of a motion an install changes. */
export interface InstallMotion {
  request: IslandRequest;
  /** Set while the island is seen being installed. */
  install?: InstallPart | undefined;
  /** The island has changed since the frame drawn last. */
  isDirty: boolean;
  /** Set while the island swaps with another. */
  swap?: object | undefined;
  turn: Turn;
}

/** Whether nothing but an install moves the island. */
export const isInstallOnly = ({
  install,
  swap,
  turn,
}: InstallMotion): boolean => Boolean(install) && !swap && isTurnSettled(turn);

/** A still picture of an install is drawn in steps. */
export const toStillRequest = ({
  frame: _frame,
  ...request
}: IslandRequest): IslandRequest => ({
  ...request,
  progress: toProgressStep(request.progress),
  isAnimated: false,
});

/** The install is no longer seen being built: what is asked for stands. */
export const dropInstall = (moving: InstallMotion): void => {
  if (moving.install) {
    moving.request = toStillRequest(moving.install.base);
    moving.install = undefined;
    moving.isDirty = true;
  }
};

/** Moves the install on by the time since the frame before. */
export const stepInstall = (
  moving: InstallMotion,
  interval: number | undefined,
): void => {
  const part = moving.install;

  if (!part) {
    return;
  }

  if (stepInstallPart(part, getInstallSeconds(interval))) {
    moving.request = getInstallRequest(part);
    moving.isDirty = true;
  }

  // The last blocks are drawn by the island that stands.
  if (isInstallOver(part)) {
    dropInstall(moving);
  }
};
