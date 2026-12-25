import { useQueryClient } from '@tanstack/solid-query';

import { pluginsEvents, useEventListener } from '@/platform/ipc';

import { contentCache } from './contentCache';

/** Providers are registered by running plugins, so the list changes with a plugin's state. */
export const useContentProvidersListener = () => {
  const queryClient = useQueryClient();

  useEventListener(pluginsEvents.pluginEventDto, (e) => {
    if (e.payload.type === 'edit' || e.payload.type === 'sync') {
      void contentCache.invalidate.providers(queryClient);
    }
  });
};
