import { describe, expect, it } from 'vitest';

import type { InstallStyle } from '../world';

import {
  createCubeFlight,
  getCubeBlockCount,
  stepCubeFlight,
  type CubeFlight,
} from '../cubeFlight';
import { CUBE_BLOCK_COUNT } from '../cubeInstallOrder';
import {
  getInstallTarget,
  startShow,
  stepShow,
  type InstallShow,
} from '../installShow';
import { createIslandInstall } from '../islandInstall';
import { getSeedFromId } from '../seed';

const SEED = getSeedFromId('install');
const STYLES: InstallStyle[] = ['fall', 'set'];
const FRAME = 1 / 30;

const island = (style: InstallStyle) =>
  createIslandInstall({ seed: SEED, secondsPlayed: 36_000, style });

const follow = (show: InstallShow, goal: number, seconds: number) => {
  let next = show;

  for (let time = 0; time < seconds; time += FRAME) {
    next = stepShow(next, getInstallTarget('installing', goal), FRAME);
  }

  return next;
};

describe('the blocks of an install', () => {
  it.each(STYLES)(
    'should_stand_the_same_for_one_world_and_share_when_blocks_%s',
    (style) => {
      const [first, second] = [island(style), island(style)];
      const counts = [0, 0.5, 1].map((share) => {
        first.place(share);
        second.place(share);
        expect(second.scene(false, share)).toEqual(first.scene(false, share));

        return first.countStanding();
      });

      expect(counts[0]).toBeLessThan(counts[1]!);
      expect(counts[1]).toBeLessThan(counts[2]!);
    },
  );

  it('should_count_the_blocks_of_a_cube_by_the_share', () => {
    expect([0, 0.5, 1].map(getCubeBlockCount)).toEqual([
      0,
      CUBE_BLOCK_COUNT / 2,
      CUBE_BLOCK_COUNT,
    ]);
  });

  it.each(STYLES)(
    'should_end_with_every_block_standing_when_blocks_%s',
    (style) => {
      const built = island(style);
      built.place(1);
      const all = built.countStanding();
      built.place(0);

      for (let i = 0; i < 600; i++) {
        built.step(1, FRAME);
      }

      let flight: CubeFlight = createCubeFlight(0);

      for (let i = 0; i < 600; i++) {
        flight = stepCubeFlight(flight, CUBE_BLOCK_COUNT, style, FRAME);
      }

      expect(built.countStanding()).toBe(all);
      expect(built.isFalling()).toBe(false);
      expect(flight).toMatchObject({ landed: CUBE_BLOCK_COUNT, air: [] });
    },
  );
});

describe('the show of an install', () => {
  it('should_start_from_what_is_known_when_opened_in_the_middle', () => {
    expect(startShow(undefined, SEED, 0.6)).toEqual({ shown: 0.6, frame: 0 });
    expect(createCubeFlight(0.6).landed).toBe(getCubeBlockCount(0.6));
  });

  it('should_catch_up_gradually_when_the_count_jumps_ahead_or_back', () => {
    const start = { shown: 0.2, frame: 0 };
    const soon = stepShow(start, getInstallTarget('installing', 0.9), FRAME);

    expect(soon.shown).toBeGreaterThan(0.2);
    expect(soon.shown).toBeLessThan(0.25);
    expect(follow(start, 0.9, 4).shown).toBeCloseTo(0.9);
    expect(follow(start, 0.1, 2).shown).toBeCloseTo(0.1);
  });

  it('should_end_whole_or_as_the_frame_when_finished_cancelled_or_failed', () => {
    // A cancel and an error both leave the instance not installed.
    expect(getInstallTarget('ready', 0.4)).toEqual({ shown: 1, frame: 0 });
    expect(getInstallTarget('absent', 0.4)).toEqual({ shown: 0, frame: 1 });
  });
});
