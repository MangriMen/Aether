import type { Accessor } from 'solid-js';

import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

import { createRequiredContext } from '@/shared/utils';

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

export const minimizeWindow = () => getCurrentWebviewWindow().minimize();

export const closeWindow = () => getCurrentWebviewWindow().close();

/** `useIsWindowMaximized`: whether the window is maximized, as `WindowStateProvider` observes it. */
export const [WindowMaximizedContext, useIsWindowMaximized] =
  createRequiredContext<Accessor<boolean>>('Missing WindowStateProvider');
