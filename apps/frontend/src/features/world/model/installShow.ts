import type { WorldState } from './world';

/** What a picture of an install shows now, on its way to what is known. */
export interface InstallShow {
  /** How much is built, from 0 to 1. */
  shown: number;
  /** From 1 to 0: how much of the grey frame of a cube is not yet taken apart. */
  frame: number;
}

export type InstallTarget = InstallShow;

/**
 * Whether a world is to be drawn as an install: being installed, or seen at it on this
 * canvas and not over yet. A broken one stands at once.
 */
export const isSeenAsInstall = (
  state: WorldState,
  isSameWorldShown: boolean,
): boolean =>
  state === 'installing' || (isSameWorldShown && state !== 'broken');

/** Whether the first frame of an install rests on something known of it. */
export const isKnownAtStart = (
  { seed, isKnown }: { seed: number; isKnown?: boolean | undefined },
  standing: Standing | undefined,
): boolean => Boolean(isKnown) || standing?.seed === seed;

// Shares a second: an install that jumps ahead is still seen being built, and one that is
// called off comes apart quickly.
const MOST_UP = 0.5;
const MOST_DOWN = 2.5;
const EASE = 7;
const CLOSE_ENOUGH = 0.0008;
const FRAME_SECONDS = 0.35;

// The goal moves in steps, so that the frames can rest between two reports.
const GOAL_STEPS = 200;

/** Where an install is heading: its goal, or how it ended. */
export const getInstallTarget = (
  state: WorldState,
  goal: number,
): InstallTarget => {
  if (state === 'installing') {
    return { shown: Math.round(goal * GOAL_STEPS) / GOAL_STEPS, frame: 0 };
  }

  return state === 'ready' ? { shown: 1, frame: 0 } : { shown: 0, frame: 1 };
};

/** What a canvas showed of a world before its install came to be seen on it. */
export interface Standing {
  seed: number;
  state: WorldState;
}

/**
 * The first frame of an install on a canvas: what is known of it at once, without replaying
 * what was not seen. Only a world seen standing is built, or taken apart, from there.
 */
export const startShow = (
  standing: Standing | undefined,
  seed: number,
  goal: number,
): InstallShow => {
  if (standing?.seed === seed && standing.state === 'absent') {
    return { shown: 0, frame: 1 };
  }

  if (standing?.seed === seed && standing.state === 'ready') {
    return { shown: 1, frame: 0 };
  }

  return { shown: getInstallTarget('installing', goal).shown, frame: 0 };
};

export const isShowDone = (show: InstallShow, target: InstallTarget): boolean =>
  show.shown === target.shown && show.frame === target.frame;

const towards = (value: number, goal: number, most: number): number =>
  goal > value ? Math.min(goal, value + most) : Math.max(goal, value - most);

/** The show this many seconds later. */
export const stepShow = (
  { shown, frame }: InstallShow,
  target: InstallTarget,
  seconds: number,
): InstallShow => {
  const eased = (target.shown - shown) * Math.min(1, seconds * EASE);
  const next =
    shown + Math.max(-MOST_DOWN * seconds, Math.min(MOST_UP * seconds, eased));

  return {
    shown: Math.abs(target.shown - next) < CLOSE_ENOUGH ? target.shown : next,
    frame: towards(frame, target.frame, seconds / FRAME_SECONDS),
  };
};
