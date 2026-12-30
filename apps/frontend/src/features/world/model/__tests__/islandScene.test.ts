import { describe, expect, it } from 'vitest';

import { composeIsland } from '../islandScene';

const scene = (isPlaying: boolean) =>
  composeIsland({
    seed: 7,
    secondsPlayed: 100 * 3600,
    state: 'ready',
    progress: 0,
    isNight: false,
    isPlaying,
  });

describe('composeIsland', () => {
  it('should_light_the_windows_by_day_only_while_the_game_runs', () => {
    expect(scene(false).glow[0]).toBe(0);
    expect(scene(false).lampCount).toBe(0);
    expect(scene(true).glow[0]).toBe(1);
    expect(scene(true).lampCount).toBeGreaterThan(0);
  });
});
