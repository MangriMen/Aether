import type { EventCallback, UnlistenFn } from '@tauri-apps/api/event';

import { onCleanup, onSettled } from 'solid-js';

import { logDebug, logError } from '@/shared/log';

export type ListenableEvent<T> = {
  listen: (callback: EventCallback<T>) => Promise<UnlistenFn>;
};

// Listens to a backend event while the owner is mounted. `listen` resolves
// asynchronously, so a cleanup that comes first still removes the listener.
//
// The backend numbers its events in the order it sends them. The webview can hand over an
// event it has delivered already, long after, so one that does not follow the last this
// listener saw is dropped.
//
// Returns a promise that settles once the listener is registered, so that a caller that reads
// state a missed event would change can read it after, not before. It resolves with whether the
// listener is registered: false when listening failed or the owner was disposed first.
export const useReadyEventListener = <T extends { seq: number }>(
  event: ListenableEvent<T>,
  callback: EventCallback<T>,
): Promise<boolean> => {
  let markReady: (registered: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => {
    markReady = resolve;
  });
  let unlisten: UnlistenFn | undefined;
  let disposed = false;
  let lastSeq = 0;

  const onEvent: EventCallback<T> = (e) => {
    // Events still come until the backend has taken the listener off.
    if (disposed) {
      return;
    }

    if (e.payload.seq <= lastSeq) {
      // The logged text stays the same for every repeat, so a flood of them is one record
      // and does not use up the log's limit. The payload may carry what the user's game wrote.
      logError(
        '[EVENT] dropped an event heard already or out of order',
        e.event,
      );
      logDebug('[EVENT] dropped', { lastSeq, payload: e.payload });
      return;
    }

    lastSeq = e.payload.seq;
    callback(e);
  };

  onSettled(() => {
    event
      .listen(onEvent)
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }

        markReady(!disposed);
      })
      .catch((error: unknown) => {
        logError('[EVENT] failed to start listening', error);
        markReady(false);
      });
  });

  onCleanup(() => {
    disposed = true;
    unlisten?.();
    markReady(false);
  });

  return ready;
};

export const useEventListener = <T extends { seq: number }>(
  event: ListenableEvent<T>,
  callback: EventCallback<T>,
): void => {
  void useReadyEventListener(event, callback);
};
