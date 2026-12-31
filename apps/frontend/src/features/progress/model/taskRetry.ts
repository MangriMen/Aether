import type { ProgressEvent } from './progressEvent';

import { useProgressStore } from './progressStore';

/** An install of content into an instance, the one kind of work the interface can run again. */
export interface RetryTarget {
  instanceId: string;
  contentId: string;
}

const keyOf = ({ instanceId, contentId }: RetryTarget) =>
  `${instanceId}\n${contentId}`;

/** What a bar installs where; nothing for work other than content into an instance. */
export const getRetryTarget = ({
  event,
}: ProgressEvent): RetryTarget | undefined =>
  event.type === 'pack_download' && event.instancePath && event.packId
    ? { instanceId: event.instancePath, contentId: event.packId }
    : undefined;

export const isSameTarget = (a: RetryTarget, b: RetryTarget) =>
  keyOf(a) === keyOf(b);

/** A failed install offers to run again; the failed task of it gets the button. */
export const offerTaskRetry = (
  target: RetryTarget,
  run: () => void,
  /** The running game was in the way: the task says so, not what the error says. */
  heldByGame = false,
) => {
  const [, setStore] = useProgressStore();

  setStore((store) => {
    store.retries[keyOf(target)] = run;

    // Only ever set here, and kept when the retry is withdrawn: a run that fails before it has
    // a bar of its own must not change the words of the old task.
    if (heldByGame) {
      store.heldByGame[keyOf(target)] = true;
    }
  });
};

/** While the install runs again, the old failure must not offer a second run. */
export const withdrawTaskRetry = (target: RetryTarget) => {
  const [, setStore] = useProgressStore();

  setStore((store) => {
    delete store.retries[keyOf(target)];
  });
};

/** How to run a failed task again, if anything can. */
export const findTaskRetry = (bar: ProgressEvent): (() => void) | undefined => {
  const target = bar.status.type === 'failed' ? getRetryTarget(bar) : undefined;

  if (!target) {
    return undefined;
  }

  const [store] = useProgressStore();

  return store.retries[keyOf(target)];
};

/** Whether a failed task failed over a file the running game held, as it was told then. */
export const isTaskHeldByGame = (bar: ProgressEvent): boolean => {
  const target = bar.status.type === 'failed' ? getRetryTarget(bar) : undefined;

  if (!target) {
    return false;
  }

  const [store] = useProgressStore();

  return store.heldByGame[keyOf(target)] === true;
};

/** A new run of the install: what was told of the failed one is not of this one. */
export const forgetHeldByGame = (
  heldByGame: Record<string, boolean | undefined>,
  run: ProgressEvent,
) => {
  const target = getRetryTarget(run);

  if (target) {
    delete heldByGame[keyOf(target)];
  }
};
