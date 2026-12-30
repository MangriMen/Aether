import { throttle } from '@solid-primitives/scheduled';
import {
  getCurrentWebviewWindow,
  type WebviewWindow,
} from '@tauri-apps/api/webviewWindow';
import { createSignal, onCleanup, onSettled, type Accessor } from 'solid-js';

import { logError } from '@/shared/log';

/**
 * A state of the window that changes with its size, read anew after every resize: `false`
 * until the first read.
 */
export const useWindowFlag = (
  name: string,
  read: (appWindow: WebviewWindow) => Promise<boolean>,
  throttleTimeout: number,
): Accessor<boolean> => {
  const appWindow = getCurrentWebviewWindow();
  const [flag, setFlag] = createSignal(false);
  let unlistenResize: VoidFunction | undefined;
  // `onResized` resolves later; a cleanup that comes first must still remove the listener.
  let disposed = false;

  const handleResize = async () => {
    const value = await read(appWindow);

    if (!disposed) {
      setFlag(value);
    }
  };

  // Made in the body, where the owner is: the throttle drops a pending call when it is disposed.
  const handleResizeThrottle = throttle(handleResize, throttleTimeout);

  const initializeResizeObserver = async () => {
    const unlistenResizeEvent = await appWindow.onResized(handleResizeThrottle);

    if (disposed) {
      unlistenResizeEvent();
      return;
    }

    handleResize().catch((error: unknown) => {
      logError(`Failed to read the ${name} state:`, error);
    });

    unlistenResize = unlistenResizeEvent;
  };

  onSettled(() => {
    initializeResizeObserver().catch((error: unknown) => {
      logError('Failed to observe window resize:', error);
    });
  });

  onCleanup(() => {
    disposed = true;
    unlistenResize?.();
  });

  return flag;
};
