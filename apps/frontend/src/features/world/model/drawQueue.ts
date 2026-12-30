// What one frame may spend on drawing before the rest waits for the next one.
const FRAME_BUDGET_MS = 6;

/**
 * Draws spread over frames, so that a page of pictures does not stall it. A new job for a
 * target takes the place of the one still waiting. `schedule` says when a portion runs.
 */
export const createDrawQueue = <T>(
  schedule: (run: () => void) => void = (run) => {
    requestAnimationFrame(run);
  },
) => {
  const jobs = new Map<T, () => void>();
  let isScheduled = false;

  const run = () => {
    const end = performance.now() + FRAME_BUDGET_MS;

    for (const [target, job] of jobs) {
      jobs.delete(target);
      job();

      if (performance.now() >= end) {
        break;
      }
    }

    isScheduled = jobs.size > 0;

    if (isScheduled) {
      schedule(run);
    }
  };

  return {
    add: (target: T, job: () => void): void => {
      jobs.set(target, job);

      if (!isScheduled) {
        isScheduled = true;
        schedule(run);
      }
    },
    remove: (target: T): void => {
      jobs.delete(target);
    },
  };
};
