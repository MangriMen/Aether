import { onFlush } from 'solid-js';

import { closeDialog, showDialog } from '@/shared/dialogs';

import {
  isIncompatibleApiVersionError,
  useEnablePlugin,
  useForceEnablePlugin,
} from '../api/pluginQueries';
import { ForceEnablePluginDialog } from '../ui/ForceEnablePluginDialog';

const FORCE_ENABLE_DIALOG_ID = 'forceEnablePlugin';

const showForceEnableDialog = (
  pluginName: string,
  onForceEnabled: () => void,
  onDismissed: () => void,
) => {
  let confirmed = false;

  showDialog(FORCE_ENABLE_DIALOG_ID, ForceEnablePluginDialog, {
    pluginName,
    onConfirm: () => {
      confirmed = true;
      // `mutate` (in onForceEnabled) holds writes queued before it: without onFlush the dialog
      // would stay until the enabling ends.
      onFlush(() => closeDialog(FORCE_ENABLE_DIALOG_ID));
      onForceEnabled();
    },
    onOpenChange: (open) => {
      if (!open && !confirmed) {
        onDismissed();
      }
    },
  });
};

const forceEnableAndResolve = (
  forceEnablePlugin: ReturnType<typeof useForceEnablePlugin>,
  pluginId: string,
  resolve: (value: void) => void,
  reject: (err: unknown) => void,
) => {
  forceEnablePlugin
    .mutate(pluginId)
    .then(() => resolve())
    .catch(reject);
};

export const useForceEnablePluginWithDialog = () => {
  const enablePlugin = useEnablePlugin({ offersForceEnable: true });
  const forceEnablePlugin = useForceEnablePlugin();

  const tryEnable = async (plugin: {
    state: string;
    manifest: { metadata: { id: string; name: string } };
  }) => {
    const id = plugin.manifest.metadata.id;

    try {
      await enablePlugin.mutate(id);
    } catch (err: unknown) {
      if (isIncompatibleApiVersionError(err)) {
        return new Promise<void>((resolve, reject) => {
          showForceEnableDialog(
            plugin.manifest.metadata.name,
            () => {
              forceEnableAndResolve(forceEnablePlugin, id, resolve, reject);
            },
            // Declining leaves the plugin disabled, which is not an error.
            () => resolve(),
          );
        });
      }

      throw err;
    }
  };

  return {
    tryEnable,
    get isPending() {
      return enablePlugin.isPending || forceEnablePlugin.isPending;
    },
  };
};
