import { reconcile } from 'solid-js';

import { logDebug, logError } from '@/shared/log';
import { isNil } from '@/shared/utils';

import type { ProgressBar } from './progressBar';
import type { ProgressEvent } from './progressEvent';
import type { useProgressStore } from './progressStore';

import { forgetHeldByGame, getRetryTarget, isSameTarget } from './taskRetry';

type SetProgressStore = ReturnType<typeof useProgressStore>[1];

/** A bar of the snapshot as the event that would have shown it. */
export const toProgressEvent = (bar: ProgressBar): ProgressEvent => ({
  event: bar.progressType,
  progressBarId: bar.id,
  message: bar.message,
  fraction:
    bar.current === null || bar.total === null ? 0 : bar.current / bar.total,
  stage: bar.stage,
  status: bar.status,
  parentId: bar.parentId,
  mirrorOf: bar.mirrorOf,
  bytesDone: bar.bytesDone,
  bytesTotal: bar.bytesTotal,
  speed: bar.speed,
  cancel: bar.cancel,
});

/**
 * A new run of the same content into the same instance takes the place of the failed one. What
 * was under the old bar goes out of the tree with it. Tells whether there was one.
 */
const dropFailedRuns = (
  payloads: Record<string, ProgressEvent>,
  run: ProgressEvent,
): boolean => {
  const target = getRetryTarget(run);

  if (!target) {
    return false;
  }

  let dropped = false;

  for (const [id, bar] of Object.entries(payloads)) {
    const failed =
      bar.status.type === 'failed' ? getRetryTarget(bar) : undefined;

    if (failed && isSameTarget(failed, target)) {
      delete payloads[id];
      dropped = true;
    }
  }

  return dropped;
};

/** Writes events into the store, one at a time and in the order they came. */
export const createProgressWriter = (setProgressStore: SetProgressStore) => {
  // Bars that have ended, kept after the user clears them: a running event must not bring one
  // back. Repeats from the webview are dropped by the listener, so one here means the backend
  // sent its events out of order.
  const endedBarIds = new Set<string>();

  // Bars are never removed on their own: the user clears finished ones.
  return (payload: ProgressEvent) => {
    const id = payload.progressBarId;

    if (payload.status.type !== 'running') {
      endedBarIds.add(id);
    } else if (endedBarIds.has(id)) {
      logError(
        '[EVENT] running event after the end of its bar',
        payload.event.type,
      );
      logDebug('[EVENT] running event after the end of its bar', payload);
      return;
    }

    // A mirror is cancelled with the call-off of the download it shows, or of its own install.
    // The install of a waiting bar goes on and takes the download up itself, under a new mirror,
    // so a cancelled one is no part of what the user sees.
    if (!isNil(payload.mirrorOf) && payload.status.type === 'cancelled') {
      setProgressStore((store) => {
        delete store.payloads[id];
      });
      return;
    }

    // A known bar is written into, never replaced. It keeps its status and event objects, so what
    // reads the status of the bars (the failure of a subtree, say) is not woken by every step of
    // every download, and only the changed fields of them are written.
    // Decided on the draft: a burst applies several events of one bar in the same tick, and
    // the store reads as it was before all of them.
    setProgressStore((store) => {
      const current = store.payloads[id];

      if (!current) {
        // What was told of a failed run goes with its bar. Without one to drop, the mark may be of
        // this very run: the answer of the command can come before its first events are applied.
        if (dropFailedRuns(store.payloads, payload)) {
          forgetHeldByGame(store.heldByGame, payload);
        }

        store.payloads[id] = payload;
        return;
      }

      const { status, event, ...step } = payload;
      Object.assign(current, step);
      reconcile(event)(current.event);
      reconcile(status)(current.status);
    });
  };
};
