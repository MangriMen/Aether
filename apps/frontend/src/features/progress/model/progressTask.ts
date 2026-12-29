import type { ProgressEvent } from './progressEvent';

import { hasProgressPercent, isProgressError } from './progressCard';
import { isAtWork, type ProgressIndex } from './progressTree';

/**
 * The part of an install of the game that the files of its version take, as the backend counts it
 * (`GAME_FILES_SPAN_WITH_PROCESSORS`); without processors the bar then jumps further on.
 */
const GAME_FILES_SHARE = 0.64;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The backend sends no fraction for a full bar. */
const getOwnFraction = ({ fraction }: ProgressEvent) => clamp(fraction ?? 1);

/**
 * How far a bar is, 0 to 1. An install of the game stands still while the files of its version
 * come, so their mirror under it is added until the install moves on by itself.
 */
export const getShownFraction = (
  index: ProgressIndex,
  payload: ProgressEvent,
): number => {
  const own = getOwnFraction(payload);

  if (payload.event.type !== 'minecraft_download' || own >= GAME_FILES_SHARE) {
    return own;
  }

  // A retried download leaves the mirror of the failed one behind it.
  const mirrors = index
    .childrenOf(payload.progressBarId)
    .filter((child) => child.event.type === 'minecraft_version_download');
  const files =
    mirrors.find((mirror) => mirror.status.type === 'running') ??
    mirrors.find((mirror) => mirror.status.type === 'done');

  return files ? clamp(own + GAME_FILES_SHARE * getOwnFraction(files)) : own;
};

/**
 * The bars the user thinks of as tasks. A shared download (Java, the files of a version) is a
 * part of the installs that wait on it, and a task only when none does.
 */
const getTasks = (index: ProgressIndex) =>
  index.roots.filter((root) => !index.isMirrored(root.progressBarId));

export type TaskSummary =
  | { type: 'none' }
  | { type: 'running'; atWork: ProgressEvent[]; hasError: boolean }
  | { type: 'failed'; count: number }
  | { type: 'cancelled' }
  | { type: 'done' };

export const summarizeTasks = (index: ProgressIndex): TaskSummary => {
  const tasks = getTasks(index);
  const failed = tasks.filter(isProgressError);
  const atWork = tasks.filter(
    (task) => !isProgressError(task) && isAtWork(index, task),
  );

  if (atWork.length > 0) {
    return { type: 'running', atWork, hasError: failed.length > 0 };
  }

  if (failed.length > 0) {
    return { type: 'failed', count: failed.length };
  }

  if (tasks.length === 0) {
    return { type: 'none' };
  }

  return tasks.some((task) => task.status.type === 'done')
    ? { type: 'done' }
    : { type: 'cancelled' };
};

/**
 * The mean of the tasks that count their progress; `null` when none does. Apart from the
 * summary, which stands still while the bars move on.
 */
export const getTasksFraction = (
  index: ProgressIndex,
  tasks: ProgressEvent[],
): number | null => {
  const fractions = tasks
    .filter(hasProgressPercent)
    .map((task) => getShownFraction(index, task));

  return fractions.length
    ? fractions.reduce((sum, value) => sum + value, 0) / fractions.length
    : null;
};

/** The instance a bar names; a new pack names none, its install of the game does. */
const getInstanceId = ({ event }: ProgressEvent): string => {
  switch (event.type) {
    case 'minecraft_download':
      return event.instanceId;
    case 'pack_download':
      return event.instancePath;
    default:
      return '';
  }
};

/**
 * The bar at work of every instance being installed. An install of the game on its own says more
 * about it than a pack or a mod going into it, so it wins.
 */
export const getInstanceBars = (
  index: ProgressIndex,
): Map<string, ProgressEvent> => {
  const bars = new Map<string, ProgressEvent>();

  for (const root of index.roots) {
    if (!isAtWork(index, root)) {
      continue;
    }

    const isGameInstall = root.event.type === 'minecraft_download';

    for (const bar of [root, ...index.descendantsOf(root.progressBarId)]) {
      const id = getInstanceId(bar);

      if (id && (isGameInstall || !bars.has(id))) {
        bars.set(id, root);
      }
    }
  }

  return bars;
};
