export const FRAME_MS = 1000 / 60;
// A frame of a 60 Hz screen comes a little early now and then, and is not to be skipped.
const EARLY_MS = 4;
// A stall does not carry a motion past what was never seen.
const MAX_STEP_MS = 100;

export interface FrameTime {
  /** How far the motion is: the time of the drawn frames, stalls cut short. */
  elapsed: number;
  /** Since the frame drawn before this one; none for the first. */
  interval: number | undefined;
  /** Since the first frame, stalls and all. */
  age: number;
}

/**
 * Frames for as long as `draw` asks for them, never more than 60 a second, or as few as
 * `getFrameMs` says. The first one comes after the page has been painted once more.
 */
export const createFrameLoop = (
  draw: (time: FrameTime) => boolean,
  getFrameMs: () => number = () => FRAME_MS,
) => {
  let handle = 0;
  let first: number | undefined;
  let last: number | undefined;
  let due = 0;
  let elapsed = 0;

  const step = (now: number) => {
    if (last !== undefined && now < due - EARLY_MS) {
      handle = requestAnimationFrame(step);

      return;
    }

    const interval = last === undefined ? undefined : now - last;
    const frameMs = getFrameMs();
    due = last === undefined || now - due > frameMs ? now : due;
    due += frameMs;
    first ??= now;
    last = now;
    elapsed += Math.min(interval ?? 0, MAX_STEP_MS);

    // Asked first: `draw` may stop the loop.
    handle = requestAnimationFrame(step);

    if (!draw({ elapsed, interval, age: now - first })) {
      cancelAnimationFrame(handle);
    }
  };

  handle = requestAnimationFrame(() => {
    handle = requestAnimationFrame(step);
  });

  return {
    /** The motion begins anew, from the next frame. */
    restart: (): void => {
      first = undefined;
      elapsed = 0;
    },
    stop: (): void => {
      cancelAnimationFrame(handle);
    },
  };
};
