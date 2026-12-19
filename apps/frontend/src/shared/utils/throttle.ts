import { getOwner, onCleanup } from 'solid-js';
import { isServer } from 'solid-js/web';

import type { ScheduleCallback } from './debounce';

/**
 * Trailing-only throttle: the first call starts a timer for `wait`, calls inside
 * the window only replace the arguments, and the callback fires once with the last ones.
 */
export const throttle: ScheduleCallback = (callback, wait) => {
  if (isServer) {
    return Object.assign(() => void 0, {
      clear: () => void 0,
      callAndClear: () => void 0,
    });
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let lastArgs: Parameters<typeof callback> | undefined;

  const clear = () => {
    clearTimeout(timeoutId);
    timeoutId = undefined;
    lastArgs = undefined;
  };

  const callAndClear = () => {
    const args = lastArgs;
    clear();

    if (args) {
      callback(...args);
    }
  };

  if (getOwner()) {
    onCleanup(clear);
  }

  const throttled: typeof callback = (...args) => {
    lastArgs = args;

    if (timeoutId !== undefined) {
      return;
    }

    timeoutId = setTimeout(callAndClear, wait);
  };

  return Object.assign(throttled, { clear, callAndClear });
};
