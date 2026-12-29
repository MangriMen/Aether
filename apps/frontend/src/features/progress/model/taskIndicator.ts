import type { ProgressEvent } from './progressEvent';
import type { TaskSummary } from './progressTask';

/**
 * The task the button names: the first at work. When all have ended, the one named before keeps
 * the line, unless it was cancelled.
 */
export const getNamedTask = (
  summary: TaskSummary,
  previousId: string | undefined,
): ProgressEvent | undefined => {
  if (summary.type === 'running') {
    return summary.atWork[0];
  }

  if (summary.type !== 'done') {
    return undefined;
  }

  const done = summary.tasks.filter((task) => task.status.type === 'done');

  return done.find((task) => task.progressBarId === previousId) ?? done.at(-1);
};

/** The tasks at work while something runs, everything in the list once it has ended. */
export const getTaskCount = (summary: TaskSummary): number => {
  switch (summary.type) {
    case 'running':
      return summary.atWork.length;
    case 'done':
    case 'cancelled':
      return summary.tasks.length;
    default:
      return 0;
  }
};

export const hasTaskError = (summary: TaskSummary): boolean =>
  summary.type === 'failed' || (summary.type === 'running' && summary.hasError);
