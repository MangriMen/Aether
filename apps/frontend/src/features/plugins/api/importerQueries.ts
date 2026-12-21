import { type QueryClient } from '@tanstack/solid-query';

import { instanceCommands } from '@/platform/ipc';
import { useSuspendingQuery } from '@/shared/query';

import { pluginKeys } from './pluginKeys';

/**
 * Importers are capabilities of running plugins; the command lives in the instance backend.
 * Suspends: read its data under a `QueryBoundary`.
 */
export const useImporters = () =>
  useSuspendingQuery(() => ({
    queryKey: pluginKeys.importerList(),
    queryFn: instanceCommands.listImporters,
  }));

export const invalidateImporters = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({
    queryKey: pluginKeys.importers(),
  });
