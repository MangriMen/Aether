import type { Accessor } from 'solid-js';

import type { Plugin } from '../model/plugin';

import { useDisablePlugin, useIsPluginBusy } from '../api/pluginStateQueries';
import { useForceEnablePluginWithDialog } from './useForceEnablePluginWithDialog';
import { usePluginStates } from './usePluginStates';

/** Enables or disables the plugin, unless it is loading or another action on it is under way. */
export const useTogglePlugin = (plugin: Accessor<Plugin>) => {
  const { isLoading, isEnabled } = usePluginStates(() => plugin().state);
  const isBusy = useIsPluginBusy(() => plugin().manifest.metadata.id);

  const { tryEnable } = useForceEnablePluginWithDialog();
  const disablePlugin = useDisablePlugin();

  const toggle = () => {
    if (isLoading() || isBusy()) {
      return;
    }

    if (isEnabled()) {
      void disablePlugin.mutate(plugin().manifest.metadata.id);
    } else {
      void tryEnable(plugin());
    }
  };

  return { toggle, isBusy };
};
