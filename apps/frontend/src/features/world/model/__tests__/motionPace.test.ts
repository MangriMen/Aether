import { describe, expect, it } from 'vitest';

import { createMotionPace } from '../motionPace';

const motion = (interval: number, frames = 20): number[] =>
  Array.from({ length: frames }, () => interval);

describe('createMotionPace', () => {
  it('should_go_down_a_step_at_a_time_while_the_frames_are_slow', () => {
    const pace = createMotionPace();
    const seen = [pace.getQuality()];

    for (let step = 0; step < 3; step++) {
      pace.addMotion(motion(50));
      pace.addMotion(motion(50));
      seen.push(pace.getQuality());
    }

    // No smoothing first, then coarser, then nothing moves.
    expect(seen.map((quality) => quality?.samples)).toEqual([
      4,
      0,
      0,
      undefined,
    ]);
    expect(seen.map((quality) => quality?.scale)).toEqual([
      1,
      1,
      0.6,
      undefined,
    ]);
  });

  it('should_not_go_down_for_a_single_stall', () => {
    const pace = createMotionPace();
    const full = pace.getQuality();

    // One slow frame in a motion, then one slow motion among good ones.
    pace.addMotion([...motion(16), 400]);
    pace.addMotion(motion(80));
    pace.addMotion(motion(16));
    pace.addMotion(motion(16));

    expect(pace.getQuality()).toBe(full);
  });

  it('should_stop_at_once_where_every_frame_takes_far_too_long', () => {
    const pace = createMotionPace();

    pace.addMotion(motion(300, 3));
    pace.addMotion(motion(300, 3));

    expect(pace.getQuality()).toBeUndefined();
  });
});
