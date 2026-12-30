import { onFlush } from 'solid-js';

import { closeDialog, showDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import {
  isIncompatibleApiVersionError,
  useEnablePlugin,
  useForceEnablePlugin,
} from '../api/pluginStateQueries';
import { getPluginLabel } from '../model/plugin';
import { ForceEnablePluginDialog } from '../ui/ForceEnablePluginDialog';

const FORCE_ENABLE_DIALOG_ID = 'forceEnablePlugin';

const showForceEnableDialog = (
  pluginName: string,
  onForceEnabled: () => void,
) => {
  showDialog(FORCE_ENABLE_DIALOG_ID, ForceEnablePluginDialog, {
    pluginName,
    onConfirm: () => {
      // `mutate` (in onForceEnabled) holds writes queued before it: without onFlush the dialog
      // would stay until the enabling ends.
      onFlush(() => closeDialog(FORCE_ENABLE_DIALOG_ID));
      onForceEnabled();
    },
  });
};

/** Enables a plugin, offering to force it when its API version is incompatible. */
export const useForceEnablePluginWithDialog = () => {
  // With the toggle gone there is no one to offer the dialog, so the refusal is shown as any other.
  const isLeft = createIsDisposed();
  const enablePlugin = useEnablePlugin({ offersForceEnable: () => !isLeft() });
  const forceEnablePlugin = useForceEnablePlugin();

  const tryEnable = async (plugin: {
    state: string;
    manifest: { metadata: { id: string; name: string } };
  }) => {
    const id = plugin.manifest.metadata.id;

    try {
      await enablePlugin.mutate(id);
    } catch (err: unknown) {
      // Every other refusal is shown by the mutation.
      if (!isLeft() && isIncompatibleApiVersionError(err)) {
        const label = getPluginLabel(id, plugin.manifest.metadata.name);
        showForceEnableDialog(label, () => {
          void forceEnablePlugin.mutate(id);
        });
      }
    }
  };

  return { tryEnable };
};
