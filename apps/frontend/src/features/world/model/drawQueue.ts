// What one frame may spend on drawing before the rest waits for the next one.
const FRAME_BUDGET_MS = 6;

/**
 * Draws spread over frames, so that a page of pictures does not stall it. A new job for a
 * target takes the place of the one still waiting.
 */
export const createDrawQueue = <T>() => {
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
      requestAnimationFrame(run);
    }
  };

  return {
    add: (target: T, job: () => void): void => {
      jobs.set(target, job);

      if (!isScheduled) {
        isScheduled = true;
        requestAnimationFrame(run);
      }
    },
    remove: (target: T): void => {
      jobs.delete(target);
    },
  };
};
