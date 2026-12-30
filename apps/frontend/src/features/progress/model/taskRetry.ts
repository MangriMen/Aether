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
export const offerTaskRetry = (target: RetryTarget, run: () => void) => {
  const [, setStore] = useProgressStore();

  setStore((store) => {
    store.retries[keyOf(target)] = run;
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
