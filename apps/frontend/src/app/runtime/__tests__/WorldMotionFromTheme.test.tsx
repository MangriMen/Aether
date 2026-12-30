import { useContext } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Appearance from '@/features/appearance';
import type { IslandMotion } from '@/features/appearance';

import { WorldInstallContext } from '@/features/world';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { WorldMotionFromTheme } from '../WorldMotionFromTheme';

const theme = vi.hoisted(() => ({
  islandMotion: 'full' as IslandMotion,
  installStyle: 'fall',
  disableAnimations: false,
  prefersReducedMotion: false,
}));

vi.mock('@/features/appearance', async (importOriginal) => ({
  ...(await importOriginal<typeof Appearance>()),
  useThemeContext: () => [theme],
}));

vi.mock('@/platform/window', () => ({
  useMinimizeObserver: () => () => false,
}));

const isAnimated = (islandMotion: IslandMotion) => {
  theme.islandMotion = islandMotion;
  let read: boolean | undefined;

  const Probe = () => {
    const install = useContext(WorldInstallContext);
    read = install().isAnimated;

    return null;
  };

  renderWithLanguage(() => (
    <WorldMotionFromTheme>
      <Probe />
    </WorldMotionFromTheme>
  ));

  return read;
};

describe('WorldMotionFromTheme', () => {
  it('should_build_cubes_and_islands_in_motion_only_with_all_of_the_motion', () => {
    expect(isAnimated('full')).toBe(true);
    expect(isAnimated('swap')).toBe(false);
    expect(isAnimated('off')).toBe(false);
  });
});
