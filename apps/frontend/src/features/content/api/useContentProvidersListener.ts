import { useQueryClient } from '@tanstack/solid-query';

import { pluginsEvents, useReadyEventListener } from '@/platform/ipc';

import { contentCache } from './contentCache';

/** Providers are registered by running plugins, so the list changes with a plugin's state. */
export const useContentProvidersListener = () => {
  const queryClient = useQueryClient();

  const reload = () => {
    void contentCache.invalidate.providers(queryClient);
  };

  // A plugin may have changed before the listener was there, so the list is read once more then.
  void useReadyEventListener(pluginsEvents.pluginEventDto, (e) => {
    if (e.payload.type === 'edit' || e.payload.type === 'sync') {
      reload();
    }
  }).then((isReady) => {
    if (isReady) {
      reload();
    }
  });
};
