import { useQuery } from '@tanstack/solid-query';

import { pluginsCommands } from '@/platform/ipc';

import { pluginKeys } from './pluginKeys';

/**
 * Whether the core finds an `allowedHosts` entry wide. The rule lives in the core; until it
 * answers, nothing is warned about.
 */
export const useIsWideAllowedHost = (entry: () => string) =>
  useQuery(() => {
    const current = entry();

    return {
      queryKey: pluginKeys.wideHost(current),
      queryFn: () => pluginsCommands.isWideAllowedHost(current),
      enabled: current.trim() !== '',
      staleTime: Infinity,
    };
  });
