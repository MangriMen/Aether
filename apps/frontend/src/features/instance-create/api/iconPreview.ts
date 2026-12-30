import { instanceCommands } from '@/platform/ipc';

/** The address to show a picked picture by; `null` when a later call made this one stale. */
export const previewInstanceIcon = (path: string) =>
  instanceCommands.previewIcon(path);

export const clearInstanceIconPreview = () =>
  instanceCommands.clearIconPreview();
