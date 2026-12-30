/** When the island of an instance moves. The values are stored: do not rename them. */
export const ISLAND_MOTIONS = {
  Swap: 'swap',
  Off: 'off',
} as const;

export type IslandMotion = (typeof ISLAND_MOTIONS)[keyof typeof ISLAND_MOTIONS];

export const isIslandMotion = (value: unknown): value is IslandMotion =>
  Object.values<unknown>(ISLAND_MOTIONS).includes(value);

/** Whether an island may move now: the app and the system can forbid what was chosen. */
export const isIslandMotionAllowed = (theme: {
  islandMotion: IslandMotion;
  disableAnimations: boolean;
  prefersReducedMotion: boolean;
}): boolean =>
  theme.islandMotion === ISLAND_MOTIONS.Swap &&
  !theme.disableAnimations &&
  !theme.prefersReducedMotion;
