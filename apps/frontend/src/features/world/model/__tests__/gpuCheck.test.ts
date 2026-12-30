import { describe, expect, it } from 'vitest';

import { createGpuCheck } from '../gpuCheck';

/** The verdicts after each of these frames, with a quiet machine unless `controlMs` says. */
const verdicts = (frames: number[], controlMs = 1) => {
  const check = createGpuCheck();

  return frames.map((frameMs) => check.add({ frameMs, controlMs }));
};

describe('createGpuCheck', () => {
  it('should_let_the_island_move_at_the_first_fast_frame', () => {
    // The first one meets the allocation of the buffers and does not count.
    expect(verdicts([200, 4])).toEqual(['more', 'moves']);
  });

  it('should_stand_the_island_after_slow_frames_only', () => {
    expect(verdicts([60, 60, 60, 60, 60, 60])).toEqual([
      'more',
      'more',
      'more',
      'more',
      'more',
      'stands',
    ]);
  });

  it('should_leave_a_weak_gpu_room_over_its_slowest_deciding_frame', () => {
    // An HD 620 on battery: counted frames as slow as 59 ms, then a deciding one of 30 ms at
    // the slowest. Here it comes 10 ms later still.
    expect(verdicts([59, 59, 59, 59, 59, 40]).at(-1)).toBe('moves');
  });

  it('should_stand_the_island_at_the_frames_of_llvmpipe', () => {
    expect(verdicts([78, 52, 52, 52, 52, 52]).at(-1)).toBe('stands');
  });

  it('should_not_ask_for_more_of_frames_too_slow_to_doubt', () => {
    expect(verdicts([750, 750, 750, 750]).at(-1)).toBe('stands');
  });

  it('should_let_the_island_move_when_unsure', () => {
    // Too few frames yet, then one fast among the slow.
    expect(verdicts([60, 60, 60]).at(-1)).toBe('more');
    expect(verdicts([60, 60, 60, 4]).at(-1)).toBe('moves');
    // A machine too busy to tell anything.
    expect(verdicts(Array(12).fill(60), 30).at(-1)).toBe('moves');
  });

  it('should_not_probe_while_the_setting_forbids_motion', () => {
    const check = createGpuCheck();

    expect(check.claim(false)).toBe(false);
    expect(check.claim(true)).toBe(true);
  });

  it('should_probe_only_once', () => {
    const check = createGpuCheck();
    check.claim(true);

    expect(check.claim(true)).toBe(false);
  });
});
