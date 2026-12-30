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

type MotionState = AnimationState & { islandMotion: IslandMotion };

/** Whether an island may move now. */
export const isIslandMotionAllowed = (theme: MotionState): boolean =>
  theme.islandMotion !== ISLAND_MOTIONS.Off && !isMotionForbidden(theme);

/** Whether all the motion was asked for: turning by the mouse and building during an install. */
export const isFullMotionAllowed = (theme: MotionState): boolean =>
  theme.islandMotion === ISLAND_MOTIONS.Full && !isMotionForbidden(theme);
