import type { Accessor } from 'solid-js';

import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { createContext, useContext } from 'solid-js';

/**
 * Toggles the maximized state of the current webview window.
 * If the window is maximized, it will be unmaximized, and vice versa.
 */
export const toggleMaximize = async () => {
  const appWindow = getCurrentWebviewWindow();

  const isMaximized = await appWindow.isMaximized();

  if (isMaximized) {
    await appWindow.unmaximize();
  } else {
    await appWindow.maximize();
  }
};

// A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
export const WindowMaximizedContext = createContext<Accessor<boolean> | null>(
  null,
);

/** Whether the window is maximized, as `WindowStateProvider` observes it. */
export const useIsWindowMaximized = () => {
  const value = useContext(WindowMaximizedContext);

  if (!value) {
    throw new Error('Missing WindowStateProvider');
  }

  return value;
};
