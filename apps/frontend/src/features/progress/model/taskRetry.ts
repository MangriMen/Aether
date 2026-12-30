import type { ProgressEvent } from './progressEvent';

import { useProgressStore } from './progressStore';

/** An install of content into an instance, the one kind of work the interface can run again. */
export interface RetryTarget {
  instanceId: string;
  contentId: string;
}

const keyOf = ({ instanceId, contentId }: RetryTarget) =>
  `${instanceId}\n${contentId}`;

/** A failed install offers to run again; the failed task of it gets the button. */
export const offerTaskRetry = (target: RetryTarget, run: () => void) => {
  const [, setStore] = useProgressStore();

  setStore((store) => {
    store.retries[keyOf(target)] = run;
  });
};

/** The install runs again. */
export const withdrawTaskRetry = (target: RetryTarget) => {
  const [, setStore] = useProgressStore();

  setStore((store) => {
    delete store.retries[keyOf(target)];
  });
};

/** How to run a failed task again, if anything can. */
export const findTaskRetry = ({
  event,
  status,
}: ProgressEvent): (() => void) | undefined => {
  if (
    status.type !== 'failed' ||
    event.type !== 'pack_download' ||
    !event.packId
  ) {
    return undefined;
  }

  const [store] = useProgressStore();

  return store.retries[
    keyOf({ instanceId: event.instancePath, contentId: event.packId })
  ];
};
