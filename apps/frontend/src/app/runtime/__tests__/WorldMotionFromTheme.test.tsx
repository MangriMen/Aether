import { useContext } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as World from '@/features/world';

import {
  ColorModeProvider,
  ThemeProvider,
  type IslandMotion,
} from '@/features/appearance';
import { WorldInstallContext, WorldMotionContext } from '@/features/world';
import { renderWithLanguage } from '@/test/renderWithLanguage';

import { WorldMotionFromTheme } from '../WorldMotionFromTheme';

const gpu = vi.hoisted(() => ({ isMissing: false }));

vi.mock('@/features/world', async (importOriginal) => ({
  ...(await importOriginal<typeof World>()),
  isGpuMissing: () => gpu.isMissing,
}));

vi.mock('@/platform/window', () => ({
  useMinimizeObserver: () => () => false,
}));

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTheme: () => Promise.resolve() }),
}));

/** What the app tells the worlds, started with this theme in its storage. */
const startWith = (stored: {
  islandMotion?: IslandMotion;
  isIslandMotionChosen?: boolean;
}) => {
  localStorage.setItem('theme-state', JSON.stringify(stored));
  let isMoving!: () => boolean;
  let install!: () => { isAnimated: boolean };

  // Takes the accessors only: read in the body of a component, their values would not follow.
  const Probe = () => {
    isMoving = useContext(WorldMotionContext);
    install = useContext(WorldInstallContext);

    return null;
  };

  renderWithLanguage(() => (
    <ColorModeProvider>
      <ThemeProvider>
        <WorldMotionFromTheme>
          <Probe />
        </WorldMotionFromTheme>
      </ThemeProvider>
    </ColorModeProvider>
  ));

  return { isMoving: isMoving(), isAnimated: install().isAnimated };
};

describe('WorldMotionFromTheme', () => {
  beforeEach(() => {
    gpu.isMissing = false;
  });

  it('should_build_cubes_and_islands_in_motion_only_with_all_of_the_motion', () => {
    expect(startWith({})).toEqual({ isMoving: true, isAnimated: true });
    expect(startWith({ islandMotion: 'swap' })).toEqual({
      isMoving: true,
      isAnimated: false,
    });
    expect(startWith({ islandMotion: 'off' })).toEqual({
      isMoving: false,
      isAnimated: false,
    });
  });

  it('should_hold_the_worlds_still_without_a_gpu_until_a_motion_is_chosen', () => {
    gpu.isMissing = true;

    expect(startWith({ islandMotion: 'full' })).toEqual({
      isMoving: false,
      isAnimated: false,
    });
  });

  it('should_move_without_a_gpu_by_a_choice_read_back_from_the_storage', () => {
    gpu.isMissing = true;

    expect(
      startWith({ islandMotion: 'full', isIslandMotionChosen: true }),
    ).toEqual({ isMoving: true, isAnimated: true });
  });
});
