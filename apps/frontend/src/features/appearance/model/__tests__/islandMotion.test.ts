import { describe, expect, it } from 'vitest';

import { isFullMotionAllowed, isIslandMotionAllowed } from '../islandMotion';

const chosen = {
  islandMotion: 'swap',
  isIslandMotionChosen: true,
  disableAnimations: false,
  prefersReducedMotion: false,
} as const;

describe('isIslandMotionAllowed', () => {
  it('lets the island move as the setting says', () => {
    expect(isIslandMotionAllowed(chosen, false)).toBe(true);
    expect(
      isIslandMotionAllowed({ ...chosen, islandMotion: 'off' }, false),
    ).toBe(false);
  });

  it('holds it still when the app or the system has no animations', () => {
    expect(
      isIslandMotionAllowed({ ...chosen, disableAnimations: true }, false),
    ).toBe(false);
    expect(
      isIslandMotionAllowed({ ...chosen, prefersReducedMotion: true }, true),
    ).toBe(false);
  });
});

describe('isFullMotionAllowed', () => {
  const full = { ...chosen, islandMotion: 'full' } as const;

  it('lets the mouse turn the island with the full motion only', () => {
    expect(isFullMotionAllowed(full, false)).toBe(true);
    expect(isIslandMotionAllowed(full, false)).toBe(true);
    expect(isFullMotionAllowed(chosen, false)).toBe(false);
    expect(isFullMotionAllowed({ ...chosen, islandMotion: 'off' }, false)).toBe(
      false,
    );
  });

  it('forbids it when the app or the system has no animations', () => {
    expect(
      isFullMotionAllowed({ ...full, disableAnimations: true }, false),
    ).toBe(false);
    expect(
      isFullMotionAllowed({ ...full, prefersReducedMotion: true }, false),
    ).toBe(false);
  });
});
