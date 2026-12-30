/** When the island of an instance moves. The values are stored: do not rename them. */
export const ISLAND_MOTIONS = {
  /** It swaps and the mouse turns it. */
  Full: 'full',
  Swap: 'swap',
  Off: 'off',
} as const;

export type IslandMotion = (typeof ISLAND_MOTIONS)[keyof typeof ISLAND_MOTIONS];

export const isIslandMotion = (value: unknown): value is IslandMotion =>
  Object.values<unknown>(ISLAND_MOTIONS).includes(value);

type AnimationState = {
  disableAnimations: boolean;
  prefersReducedMotion: boolean;
};

/** Either of the app or the system holds the island still, whatever was chosen. */
export const isMotionForbidden = (theme: AnimationState): boolean =>
  theme.disableAnimations || theme.prefersReducedMotion;

type ChosenMotion = {
  islandMotion: IslandMotion;
  /** Set once the user has picked a value: the GPU has no say from then on. */
  isIslandMotionChosen: boolean;
};

type MotionState = AnimationState & ChosenMotion;

/** The motion in effect: without a GPU it is off until the user chooses one. */
export const getIslandMotion = (
  theme: ChosenMotion,
  isGpuMissing: boolean,
): IslandMotion =>
  isGpuMissing && !theme.isIslandMotionChosen
    ? ISLAND_MOTIONS.Off
    : theme.islandMotion;

/** The line under the setting where there is no GPU; `undefined` where it has nothing to add. */
export const getNoGpuNoteKey = (theme: MotionState, isGpuMissing: boolean) => {
  if (!isGpuMissing || isMotionForbidden(theme)) {
    return undefined;
  }

  return theme.isIslandMotionChosen
    ? ('settings.islandMotionNoGpu' as const)
    : ('settings.islandMotionNoGpuDefault' as const);
};

/** Whether an island may move now. */
export const isIslandMotionAllowed = (
  theme: MotionState,
  isGpuMissing: boolean,
): boolean =>
  getIslandMotion(theme, isGpuMissing) !== ISLAND_MOTIONS.Off &&
  !isMotionForbidden(theme);

/** Whether all the motion is in effect: turning by the mouse and building during an install. */
export const isFullMotionAllowed = (
  theme: MotionState,
  isGpuMissing: boolean,
): boolean =>
  getIslandMotion(theme, isGpuMissing) === ISLAND_MOTIONS.Full &&
  !isMotionForbidden(theme);
