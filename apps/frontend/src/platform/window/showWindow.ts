import { getCurrentWindow } from '@tauri-apps/api/window';

let isShown = false;

export const showWindow = async () => {
  await getCurrentWindow().show();
  isShown = true;
};

/** Whether this page load has shown the window: the backend may have hidden it since. */
export const wasWindowShown = () => isShown;
