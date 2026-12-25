import { onCleanup } from 'solid-js';

import {
  eventsCommands,
  eventsEvents,
  useSnapshotListener,
} from '@/platform/ipc';
import { logDebug } from '@/shared/log';

import type { ProgressEvent } from '../model/progressEvent';

import { useProgressStore } from '../model/progressStore';
import {
  createProgressWriter,
  toProgressEvent,
} from '../model/progressUpdates';

const FLUSH_DELAY_MS = 16;

export const useProgressEventsListener = () => {
  // A failed bar is shown by the panel; the toast of the failure is the initiator's
  // (`showError`), so none comes from here.
  const [, setProgressStore] = useProgressStore();

  const addEvent = createProgressWriter(setProgressStore);

  // Events come in bursts, one message each; they are applied together a frame later, in the
  // order they came, so the tree is drawn once per frame and not once per event.
  let pending: ProgressEvent[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    flushTimer = undefined;
    const events = pending;
    pending = [];
    events.forEach(addEvent);
  };

  onCleanup(() => clearTimeout(flushTimer));

  const enqueueEvent = (payload: ProgressEvent) => {
    pending.push(payload);
    flushTimer ??= setTimeout(flush, FLUSH_DELAY_MS);
  };

  useSnapshotListener(eventsEvents.progressEventDto, {
    onEvent: (e) => {
      logDebug('[EVENT][DEBUG]', e);
      enqueueEvent(e.payload);

      // Told of as it arrives, not once flushed: the snapshot must not overtake a queued end.
      return e.payload.progressBarId;
    },
    load: () => eventsCommands.listProgressBars(),
    keyOf: (bar) => bar.id,
    apply: (bar) => addEvent(toProgressEvent(bar)),
    errorMessage: 'Failed to list progress bars:',
  });
};
