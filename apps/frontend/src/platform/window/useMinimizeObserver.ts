import type { Accessor } from 'solid-js';

import { useWindowFlag } from './useWindowFlag';

// Shorter than for maximizing: what stops for a minimized window should stop at once.
const RESIZE_MINIMIZE_THROTTLE_TIMEOUT = 100;

/**
 * Observes whether the window is minimized. The page is not told: WebView2 keeps calling a
 * minimized one visible and keeps giving it frames.
 */
export const useMinimizeObserver = (): Accessor<boolean> =>
  useWindowFlag(
    'minimize',
    (appWindow) => appWindow.isMinimized(),
    RESIZE_MINIMIZE_THROTTLE_TIMEOUT,
  );
