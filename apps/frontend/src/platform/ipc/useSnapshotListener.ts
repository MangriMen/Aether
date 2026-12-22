import type { Event } from '@tauri-apps/api/event';

import { onCleanup } from 'solid-js';

import { logError } from '@/shared/log';

import {
  type ListenableEvent,
  useReadyEventListener,
} from './useEventListener';

type SnapshotListenerOptions<T, S> = {
  /** Returns the key of what the event made newer, or nothing for one the snapshot has no part in. */
  onEvent: (event: Event<T>) => string | undefined;
  load: () => Promise<readonly S[]>;
  keyOf: (item: S) => string;
  apply: (item: S) => void;
  errorMessage: string;
};

/**
 * State the backend holds: what it is on mount (the webview may have been reloaded while the
 * backend went on), then live events.
 *
 * The listener is registered before the snapshot is taken: a change that comes between the two
 * would otherwise be lost, and what ended then would stay. An item that a live event has told of
 * in the meantime is left out, as the snapshot may be older than the event.
 */
export const useSnapshotListener = <T extends { seq: number }, S>(
  event: ListenableEvent<T>,
  { onEvent, load, keyOf, apply, errorMessage }: SnapshotListenerOptions<T, S>,
): void => {
  // Not needed once the snapshot is applied.
  let liveKeys: Set<string> | undefined = new Set<string>();
  let disposed = false;

  onCleanup(() => {
    disposed = true;
  });

  const listening = useReadyEventListener(event, (e) => {
    const key = onEvent(e);

    if (key !== undefined) {
      liveKeys?.add(key);
    }
  });

  const applySnapshot = async () => {
    try {
      // Listening may have failed; the snapshot is still better than nothing then.
      await listening;

      if (disposed) {
        return;
      }

      const items = await load();

      if (disposed) {
        return;
      }

      for (const item of items) {
        if (!liveKeys?.has(keyOf(item))) {
          apply(item);
        }
      }
    } catch (error) {
      logError(errorMessage, error);
    } finally {
      liveKeys = undefined;
    }
  };

  void applySnapshot();
};
