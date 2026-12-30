import { useQueryClient } from '@tanstack/solid-query';

import { pluginsCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import { pluginKeys } from './pluginQueryKeys';

const wideHostQuery = (entry: string) => ({
  queryKey: pluginKeys.wideHost(entry),
  queryFn: () => pluginsCommands.isWideAllowedHost(entry),
  staleTime: Infinity,
});

/**
 * Whether the core finds an `allowedHosts` entry wide. The rule lives in the core; until it
 * answers, nothing is warned about.
 */
export const useIsWideAllowedHost = (entry: () => string) =>
  useAnsweredQuery(() => {
    const current = entry();

    return {
      ...wideHostQuery(current),
      enabled: current.trim() !== '',
    };
  });

/** Asks the core the same before an entry is saved; rejects when it does not answer. */
export const useCheckWideAllowedHost = () => {
  const queryClient = useQueryClient();

  return (entry: string) => queryClient.fetchQuery(wideHostQuery(entry));
};
