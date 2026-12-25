import { throttle } from '@solid-primitives/scheduled';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { createSignal, onCleanup, onSettled, type Accessor } from 'solid-js';

import { logError } from '@/shared/log';

const RESIZE_MAXIMIZE_THROTTLE_TIMEOUT = 400;

/**
 * Observes whether the window is maximized.
 *
 * @param throttleTimeout - Throttle timeout of resize events, in ms.
 * @returns Whether the window is maximized; `false` until the first read.
 */
export const useMaximizeObserver = (
  throttleTimeout = RESIZE_MAXIMIZE_THROTTLE_TIMEOUT,
): Accessor<boolean> => {
  const appWindow = getCurrentWebviewWindow();
  const [isMaximized, setIsMaximized] = createSignal(false);
  let unlistenResize: VoidFunction | undefined;
  // `onResized` resolves later; a cleanup that comes first must still remove the listener.
  let disposed = false;

  const handleResize = async () => {
    const maximized = await appWindow.isMaximized();

    if (!disposed) {
      setIsMaximized(maximized);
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
      logError('Failed to read the maximize state:', error);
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

  return isMaximized;
};
