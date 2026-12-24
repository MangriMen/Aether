import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';

let isShown = false;

export const showWindow = async () => {
  await getCurrentWebviewWindow().show();
  isShown = true;
};

/** Whether this page load has shown the window: the backend may have hidden it since. */
export const wasWindowShown = () => isShown;
