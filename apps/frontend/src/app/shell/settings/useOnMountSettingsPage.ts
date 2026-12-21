import { useQueryClient } from '@tanstack/solid-query';
import { onSettled } from 'solid-js';

import { settingsCache } from '@/features/settings';

export const useOnMountSettingsPage = () => {
  const queryClient = useQueryClient();

  onSettled(() => {
    void settingsCache.prefetch.maxRam(queryClient);
  });
};
