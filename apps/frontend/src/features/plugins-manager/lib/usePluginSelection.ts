import type { Accessor } from 'solid-js';

import { createMemo, createSignal } from 'solid-js';

import type { Plugin, PluginMetadata } from '@/features/plugins';

export const usePluginSelection = (
  plugins: Accessor<Plugin[] | undefined>,
  withAnimation: Accessor<boolean>,
) => {
  // A plugin that left the list is not selected any more, and is not picked again on return.
  const [selectedPluginId, setSelectedPluginId] = createSignal<
    PluginMetadata['id'] | undefined
  >((previous) => {
    // Read whole and first: a write does not run this again, so what it reads now is all it
    // follows until the list changes.
    const ids = plugins()?.map((plugin) => plugin.manifest.metadata.id);

    return previous !== undefined && ids?.includes(previous)
      ? previous
      : undefined;
  });

  const selectedPlugin = createMemo(() =>
    plugins()?.find(
      (plugin) => plugin.manifest.metadata.id === selectedPluginId(),
    ),
  );

  const selectPlugin = (pluginId: PluginMetadata['id']) =>
    setSelectedPluginId(pluginId);

  const unselectPlugin = () => setSelectedPluginId(undefined);

  const [hasSelectedPlugin, setHasSelectedPlugin] = createSignal<boolean>(
    (previous) => (selectedPlugin() ? (previous ?? false) : false),
  );

  const selectPluginAnimated = (pluginId: PluginMetadata['id']) => {
    if (pluginId === selectedPluginId()) {
      setHasSelectedPlugin(false);

      if (!withAnimation()) {
        setSelectedPluginId(undefined);
      }

      return;
    }

    setHasSelectedPlugin(true);
    setSelectedPluginId(pluginId);
  };

  const unselectPluginAnimated = () => {
    if (withAnimation() && hasSelectedPlugin() === false) {
      setSelectedPluginId(undefined);
    }
  };

  return {
    selectedPluginId,
    selectedPlugin,
    selectPlugin,
    unselectPlugin,
    hasSelectedPlugin,
    selectPluginAnimated,
    unselectPluginAnimated,
  };
};
