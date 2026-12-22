import { pluginsCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import { pluginKeys } from './pluginQueryKeys';

/**
 * Whether the core finds an `allowedHosts` entry wide. The rule lives in the core; until it
 * answers, nothing is warned about.
 */
export const useIsWideAllowedHost = (entry: () => string) =>
  useAnsweredQuery(() => {
    const current = entry();

    return {
      queryKey: pluginKeys.wideHost(current),
      queryFn: () => pluginsCommands.isWideAllowedHost(current),
      enabled: current.trim() !== '',
      staleTime: Infinity,
    };
  });
