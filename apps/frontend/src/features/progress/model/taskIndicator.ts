import type { ProgressEvent } from './progressEvent';
import type { TaskSummary } from './progressTask';

/**
 * The task the button names: the first at work. When all have ended, the one named before keeps
 * the line, unless it was cancelled. Of the failed ones only a single one is named.
 */
export const getNamedTask = (
  summary: TaskSummary,
  previousId: string | undefined,
): ProgressEvent | undefined => {
  if (summary.type === 'running') {
    return summary.atWork[0];
  }

  if (summary.type === 'failed') {
    return summary.failed.length === 1 ? summary.failed[0] : undefined;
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
    case 'failed':
      return summary.failed.length;
    default:
      return 0;
  }
};

const getFailedTasks = (summary: TaskSummary): ProgressEvent[] =>
  'failed' in summary ? summary.failed : [];

export const getFailedCount = (summary: TaskSummary): number =>
  getFailedTasks(summary).length;

export type Failures = { ids: string[]; round: number };

/** A new round begins when a task turns up among the failed that was not there before. */
export const trackFailures = (
  summary: TaskSummary,
  previous: Failures | undefined,
): Failures => {
  const ids = getFailedTasks(summary).map((task) => task.progressBarId);
  const isNew = ids.some((id) => !previous?.ids.includes(id));

  return { ids, round: (previous?.round ?? 0) + (isNew ? 1 : 0) };
};
