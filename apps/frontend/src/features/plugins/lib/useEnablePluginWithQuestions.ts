import { onFlush } from 'solid-js';

import { closeDialog, showDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import type { PluginId } from '../model/pluginManifest';

import {
  isIncompatibleApiVersionError,
  isUnconfirmedPermissionsError,
  useEnablePlugin,
  useForceEnablePlugin,
} from '../api/pluginStateQueries';
import { getPluginLabel } from '../model/plugin';
import { ForceEnablePluginDialog } from '../ui/ForceEnablePluginDialog';
import { PluginPermissionsDialog } from '../ui/PluginPermissionsDialog';

const FORCE_ENABLE_DIALOG_ID = 'forceEnablePlugin';
const PERMISSIONS_DIALOG_ID = 'pluginPermissions';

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

const showPermissionsDialog = (
  pluginId: PluginId,
  pluginLabel: string,
  onConfirmed: () => void,
) => {
  // One per plugin: a question must not turn into one about another plugin.
  const dialogId = `${PERMISSIONS_DIALOG_ID}:${pluginId}`;

  showDialog(dialogId, PluginPermissionsDialog, {
    pluginId,
    pluginLabel,
    onConfirmed: () => {
      // As above: the enabling that follows would hold the close.
      onFlush(() => closeDialog(dialogId));
      onConfirmed();
    },
  });
};

/**
 * Enables a plugin. The refusals the user can lift are asked about: permissions they have not
 * agreed to, then an incompatible API version.
 */
export const useEnablePluginWithQuestions = () => {
  // With the toggle gone there is no one to ask, so the refusal is shown as any other.
  const isLeft = createIsDisposed();
  const enablePlugin = useEnablePlugin({ asksAboutRefusal: () => !isLeft() });
  const forceEnablePlugin = useForceEnablePlugin();

  const tryEnable = async (plugin: {
    state: string;
    manifest: { metadata: { id: string; name: string } };
  }) => {
    const { id, name } = plugin.manifest.metadata;

    try {
      await enablePlugin.mutate(id);
    } catch (err: unknown) {
      // Every other refusal is shown by the mutation.
      if (isLeft()) {
        return;
      }

      const label = getPluginLabel(id, name);

      if (isUnconfirmedPermissionsError(err)) {
        showPermissionsDialog(id, label, () => void tryEnable(plugin));
      } else if (isIncompatibleApiVersionError(err)) {
        showForceEnableDialog(label, () => {
          void forceEnablePlugin.mutate(id);
        });
      }
    }
  };

  return { tryEnable };
};
