import { describe, expect, it } from 'vitest';

import { isIslandMotionAllowed } from '../islandMotion';

const chosen = {
  islandMotion: 'swap',
  disableAnimations: false,
  prefersReducedMotion: false,
} as const;

describe('isIslandMotionAllowed', () => {
  it('lets the island move as the setting says', () => {
    expect(isIslandMotionAllowed(chosen)).toBe(true);
    expect(isIslandMotionAllowed({ ...chosen, islandMotion: 'off' })).toBe(
      false,
    );
  });

  it('holds it still when the app or the system has no animations', () => {
    expect(isIslandMotionAllowed({ ...chosen, disableAnimations: true })).toBe(
      false,
    );
    expect(
      isIslandMotionAllowed({ ...chosen, prefersReducedMotion: true }),
    ).toBe(false);
  });
});
