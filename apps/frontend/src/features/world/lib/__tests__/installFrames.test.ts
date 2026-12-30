import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CubeRequest } from '../../model/cubePicture';

import { createCubeShows } from '../createCubeShows';

const request = (patch: Partial<CubeRequest> = {}): CubeRequest => ({
  seed: 1,
  state: 'installing',
  secondsPlayed: 0,
  progress: 0.5,
  isKnown: true,
  isNight: false,
  size: 100,
  pixelRatio: 1,
  style: 'fall',
  isAnimated: true,
  ...patch,
});

describe('the frames of an install', () => {
  const canvas = document.createElement('canvas');
  const draw = vi.fn();
  const showStill = vi.fn();
  const frames = vi.fn();

  const run = (milliseconds: number) => vi.advanceTimersByTime(milliseconds);
  const shows = () => createCubeShows({ draw, showStill });

  const countFrames = () => {
    frames.mockClear();
    run(1000);

    return frames.mock.calls.length;
  };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    const ask = window.requestAnimationFrame;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
      frames();

      return ask(frame);
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should_ask_for_no_frames_while_the_count_stands_still', () => {
    const installs = shows();

    expect(installs.paint(canvas, request(), vi.fn())).toBe(true);
    run(500);

    expect(draw).toHaveBeenCalledTimes(1);
    expect(countFrames()).toBe(0);
  });

  it('should_ask_for_no_frames_once_the_canvas_is_out_of_sight', () => {
    const installs = shows();
    installs.paint(canvas, request(), vi.fn());
    run(100);
    installs.paint(canvas, request({ progress: 0.9 }), vi.fn());

    expect(installs.drop(canvas)).toBe(true);
    run(100);
    draw.mockClear();

    expect(countFrames()).toBe(0);
    expect(draw).not.toHaveBeenCalled();
  });

  it.each(['ready', 'absent'] as const)(
    'should_leave_a_still_picture_of_the_%s_world_when_the_install_is_over',
    (state) => {
      const installs = shows();
      installs.paint(canvas, request(), vi.fn());
      run(100);
      installs.paint(canvas, request({ state }), vi.fn());
      run(5000);

      expect(showStill).toHaveBeenCalledExactlyOnceWith(
        canvas,
        expect.objectContaining({ state }),
        expect.any(Function),
      );
      expect(countFrames()).toBe(0);
    },
  );

  it('should_leave_the_canvas_to_a_still_picture_when_motion_is_switched_off', () => {
    expect(shows().paint(canvas, request({ isAnimated: false }), vi.fn())).toBe(
      false,
    );
    expect(countFrames()).toBe(0);
  });
});
