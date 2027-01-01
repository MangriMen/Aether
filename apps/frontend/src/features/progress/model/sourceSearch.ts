import type { ProgressEvent } from './progressEvent';
import type { ProgressIndex } from './progressTree';

/** A search for the source of an instance's files, as its bar tells of it. */
export type SourceSearch = {
  barId: ProgressEvent['progressBarId'];
  checked: number;
  total: number;
  /** The files are read: the source is asked now, or what it told is being written down. */
  isAsking: boolean;
  cancel: ProgressEvent['cancel'];
};

/** The one going on. Bars of the finished ones stay in the store and are passed over. */
export const findSourceSearch = (
  index: ProgressIndex,
  instanceId: string,
): SourceSearch | undefined => {
  for (const { event, status, ...bar } of index.roots) {
    if (
      event.type !== 'content_identification' ||
      event.instanceId !== instanceId ||
      status.type !== 'running'
    ) {
      continue;
    }

    const total = event.fileCount;

    return {
      barId: bar.progressBarId,
      // The bar has one step more than there are files, and no fraction when it is full.
      checked: Math.min(total, Math.round((bar.fraction ?? 1) * (total + 1))),
      total,
      isAsking: bar.stage === 'identifying',
      cancel: bar.cancel,
    };
  }

  return undefined;
};
