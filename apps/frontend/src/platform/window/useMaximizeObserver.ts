import type { Accessor } from 'solid-js';

import { useWindowFlag } from './useWindowFlag';

const RESIZE_MAXIMIZE_THROTTLE_TIMEOUT = 400;

/**
 * Observes whether the window is maximized.
 *
 * @param throttleTimeout - Throttle timeout of resize events, in ms.
 * @returns Whether the window is maximized; `false` until the first read.
 */
export const useMaximizeObserver = (
  throttleTimeout = RESIZE_MAXIMIZE_THROTTLE_TIMEOUT,
): Accessor<boolean> =>
  useWindowFlag(
    'maximize',
    (appWindow) => appWindow.isMaximized(),
    throttleTimeout,
  );
