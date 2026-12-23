import type { InvalidateOptions, QueryClient } from '@tanstack/solid-query';

import { javaKeys } from './javaQueryKeys';

export const javaCache = {
  invalidate: {
    list: (queryClient: QueryClient) =>
      queryClient.invalidateQueries({
        queryKey: javaKeys.list(),
      }),
    activeInstallations: (
      queryClient: QueryClient,
      options?: InvalidateOptions,
    ) =>
      queryClient.invalidateQueries(
        { queryKey: javaKeys.activeInstallations() },
        options,
      ),
  },
};
