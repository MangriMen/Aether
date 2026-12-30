/** `absent` is an instance that is not installed yet. */
export type WorldState = 'ready' | 'absent' | 'installing' | 'broken';

/** What the cube or the island of a world is drawn from. */
export type WorldLook = {
  seed: number;
  state: WorldState;
  secondsPlayed: number;
  /** From 0 to 1, while installing; `null` when nothing has counted the install yet. */
  progress: number | null;
  /** While its game runs the lights of an island are on by day too; a cube has none. */
  isPlaying?: boolean | undefined;
};

// An install is drawn in steps: a picture for every percent would be too many.
const PROGRESS_STEPS = 50;

/** A share of an install, in the steps it is drawn in. */
export const toProgressStep = (progress: number): number =>
  Math.round(progress * PROGRESS_STEPS) / PROGRESS_STEPS;

/** How the blocks of an install arrive: they fall from above, or appear in place. */
export type InstallStyle = 'fall' | 'set';

const HOUR = 3600;
// Hours played from which each next level of building starts.
const LEVEL_HOURS = [1, 10, 50, 200] as const;

/** From 0 (never really played) to 4: the longer played, the more is built. */
export type BuildLevel = 0 | 1 | 2 | 3 | 4;

export const getBuildLevel = (secondsPlayed: number): BuildLevel =>
  LEVEL_HOURS.filter((hours) => secondsPlayed >= hours * HOUR)
    .length as BuildLevel;
