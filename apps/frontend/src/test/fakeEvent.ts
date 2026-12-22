import type { EventCallback, UnlistenFn } from '@tauri-apps/api/event';

import { deferred } from './deferred';

// A backend event the test registers and fires by hand.
export const createFakeEvent = <P extends object>() => {
  let registered = deferred<UnlistenFn>();
  let handler: EventCallback<P & { seq: number }> | undefined;
  // The backend numbers its events; one that does not follow the last is dropped.
  let seq = 0;

  return {
    event: {
      listen: (callback: EventCallback<P & { seq: number }>) => {
        handler = callback;
        registered = deferred<UnlistenFn>();

        return registered.promise;
      },
    },
    register: () => registered.resolve(() => {}),
    fail: (error: unknown) => registered.reject(error),
    send: (payload: P) => {
      seq += 1;
      handler?.({ event: 'test', id: seq, payload: { ...payload, seq } });
    },
  };
};
