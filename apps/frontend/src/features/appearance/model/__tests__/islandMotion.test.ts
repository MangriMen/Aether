import { describe, expect, it } from 'vitest';

import { isFullMotionAllowed, isIslandMotionAllowed } from '../islandMotion';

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

describe('isFullMotionAllowed', () => {
  const full = { ...chosen, islandMotion: 'full' } as const;

  it('lets the mouse turn the island with the full motion only', () => {
    expect(isFullMotionAllowed(full)).toBe(true);
    expect(isIslandMotionAllowed(full)).toBe(true);
    expect(isFullMotionAllowed(chosen)).toBe(false);
    expect(isFullMotionAllowed({ ...chosen, islandMotion: 'off' })).toBe(false);
  });

  it('forbids it when the app or the system has no animations', () => {
    expect(isFullMotionAllowed({ ...full, disableAnimations: true })).toBe(
      false,
    );
    expect(isFullMotionAllowed({ ...full, prefersReducedMotion: true })).toBe(
      false,
    );
  });
});
